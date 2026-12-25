import * as T from 'three';

// One set of light, haze and output values for every shader in the game. The
// typed arrays are shared by reference: Three copies the uniform objects of its
// built-in materials, but not the arrays in them. Writing a value here reaches
// all materials with the next draw, without touching or recompiling any.
const floats = n => new Float32Array(n);
export const air = {
  sunRay: floats(4),       // direction to the key light, 1 while it is the sun
  haze: floats(4),         // colour away from the sun, extinction per metre
  hazeGlow: floats(4),     // extra colour towards the sun, how tightly it gathers
  hazeShape: floats(4),    // falloff per metre, base height, even share, ceiling
  skyLight: floats(18),    // irradiance from +x -x +y -y +z -z
  skyMix: floats(4),       // blend between both cubes, sharpest and last level, strength
  sunMatrix: floats(32),   // world to shadow map, near and far cascade
  sunShadow: floats(4),    // enabled, texel in metres near and far, softness
  shelter: floats(16),     // up to two tunnels: centre + open axis (0 x, 1 z), half size + strength
  climate: floats(4),      // wetness, rainfall, presentation clock, daylight
  present: floats(4),      // 0 linear 1 compressed 2 final image, exposure, saturation, contrast
  gradeLow: floats(3), gradeHigh: floats(3),
};
air.present.set([2, 1, 1, 1]);
air.gradeLow.fill(1);
air.gradeHigh.fill(1);
air.haze[3] = 1e-4;
air.hazeShape.set([.01, 0, 0, 1]);

// A plain list instead of an array, for the same reason: arrays get copied.
const blackCube = new T.CubeTexture(Array.from({ length: 6 }, () =>
  ({ data: new Uint8Array(4), width: 1, height: 1 })));
blackCube.isDataTexture = true;
for (const face of blackCube.images) face.isDataTexture = true;
export const skyCubes = { 0: null, 1: null, length: 2 };
export const sunDepth = { 0: null, 1: null, length: 2 };
function emptyDepth() {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType);
  depth.compareFunction = T.LessEqualCompare;
  depth.minFilter = depth.magFilter = T.LinearFilter;
  depth.needsUpdate = true; // Without a version Three.js binds a colour texture.
  return depth;
}
export function resetShared() {
  skyCubes[0] = skyCubes[1] = null;
  sunDepth[0] = sunDepth[1] = null;
}

export const airUniforms = () => ({
  ...Object.fromEntries(Object.entries(air).map(([name, value]) => [name, { value }])),
  skyCube: { value: skyCubes },
  sunDepth: { value: sunDepth },
});

const declarations = `
  #ifndef AIR_VALUES
  #define AIR_VALUES
  uniform vec4 sunRay, haze, hazeGlow, hazeShape, skyMix, sunShadow, climate, present;
  uniform vec3 skyLight[6], gradeLow, gradeHigh;
  uniform vec4 shelter[4];
  uniform mat4 sunMatrix[2];
  #endif
`;

// Colour handling shared by all fragments, including the custom shaders.
const output = `
  // Aerial perspective with an exponential height profile, integrated along the
  // ray. Blue light scatters first, so ridges turn blue before they turn pale.
  vec3 throughAir(vec3 colour, vec3 ray) {
    float far = length(ray);
    float drop = hazeShape.x * ray.y;
    float profile = abs(drop) > .001 ? (1. - exp(-drop)) / drop : 1. - .5 * drop;
    float height = exp(-hazeShape.x * max(cameraPosition.y - hazeShape.y, -30.));
    float depth = haze.w * far * mix(height * profile, 1., hazeShape.z);
    vec3 fade = exp(-depth * vec3(.80, 1., 1.24));
    float towards = max(0., dot(ray, sunRay.xyz) / max(far, .001));
    vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * towards * towards + .78 * pow(towards, hazeGlow.w));
    return mix(veil, colour, max(fade, vec3(1. - hazeShape.w)));
  }
  // Filmic response fitted to the ACES reference curve (Stephen Hill).
  vec3 film(vec3 c) {
    c *= present.y;
    float grey = dot(c, vec3(.2126, .7152, .0722));
    c *= mix(gradeLow, gradeHigh, smoothstep(.02, .55, grey));
    grey = dot(c, vec3(.2126, .7152, .0722));
    c = max(mix(vec3(grey), c, present.z), 0.);
    c = .18 * pow(c / .18, vec3(present.w));
    c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
    c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
    c = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c;
    return clamp(c, 0., 1.);
  }
  vec3 encodeSRGB(vec3 c) {
    return mix(1.055 * pow(max(c, .0001), vec3(.41667)) - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308))));
  }
  // Direct views finish here. The HDR frame stores c / (1 + peak), which keeps
  // antialiased edges against the sky and lamps clean when samples resolve.
  vec3 presentColour(vec3 c) {
    #ifdef PLAIN_COLOUR
      return present.x > 1.5 ? encodeSRGB(clamp(c, 0., 1.)) : c / (1. + max(c.r, max(c.g, c.b)));
    #else
      if (present.x > 1.5) return encodeSRGB(film(c));
      if (present.x < .5) return c;
      c = max(c, 0.);
      return c / (1. + max(c.r, max(c.g, c.b)));
    #endif
  }`;

const lighting = `
  uniform samplerCube skyCube[2];
  uniform highp sampler2DShadow sunDepth[2];
  vec3 skyIrradiance(vec3 n) {
    vec3 square = n * n;
    return square.x * (n.x > 0. ? skyLight[0] : skyLight[1]) +
      square.y * (n.y > 0. ? skyLight[2] : skyLight[3]) + square.z * (n.z > 0. ? skyLight[4] : skyLight[5]);
  }
  vec3 skyReflection(vec3 ray, float rough) {
    float level = max(skyMix.y, rough * skyMix.z);
    return mix(textureLod(skyCube[0], ray, level).rgb, textureLod(skyCube[1], ray, level).rgb, skyMix.x) * skyMix.w;
  }
  // 0 in the open, 1 deep inside a tunnel. Both ends let the daylight in.
  float shelterAt(vec3 p) {
    float inside = 0.;
    for (int i = 0; i < 4; i += 2) {
      vec3 q = shelter[i + 1].xyz - abs(p - shelter[i].xyz);
      float along = mix(q.x, q.z, shelter[i].w), across = mix(q.z, q.x, shelter[i].w);
      inside = max(inside, step(0., q.y) * step(-.4, across) * smoothstep(-1., 9., along) * shelter[i + 1].w);
    }
    return inside;
  }
  // Castano's 5x5 tent in nine bilinear depth comparisons.
  float shadowTent(highp sampler2DShadow map, vec3 p, float size) {
    vec2 uv = p.xy * size, base = floor(uv + .5), st = uv + .5 - base;
    base = (base - .5) / size;
    vec3 wu = vec3(4. - 3. * st.x, 7., 1. + 3. * st.x), wv = vec3(4. - 3. * st.y, 7., 1. + 3. * st.y);
    vec3 u = vec3((3. - 2. * st.x) / wu.x - 2., (3. + st.x) / wu.y, st.x / wu.z + 2.) / size;
    vec3 v = vec3((3. - 2. * st.y) / wv.x - 2., (3. + st.y) / wv.y, st.y / wv.z + 2.) / size;
    float sum = 0.;
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++)
      sum += wu[i] * wv[j] * texture(map, vec3(base + vec2(u[i], v[j]), p.z));
    return sum / 144.;
  }
  float shadowQuad(highp sampler2DShadow map, vec3 p, float size) {
    vec2 o = vec2(.75, .75) / size;
    return .25 * (texture(map, p + vec3(o, 0.)) + texture(map, p + vec3(-o, 0.)) +
      texture(map, p + vec3(o.x, -o.y, 0.)) + texture(map, p + vec3(-o.x, o.y, 0.)));
  }
  float sunVisibility(vec3 p, vec3 n) {
    if (sunShadow.x < .5) return 1.;
    float slope = 1. - max(0., dot(n, sunRay.xyz));
    vec3 a = (sunMatrix[0] * vec4(p + n * sunShadow.y * (1.2 + 2.6 * slope), 1.)).xyz;
    vec3 edge = abs(a - .5) * 2.;
    float beyond = smoothstep(.86, .97, max(edge.x, edge.y));
    float lit = beyond < 1. ? shadowTent(sunDepth[0], a, float(textureSize(sunDepth[0], 0).x)) : 1.;
    if (beyond > 0.) {
      vec3 b = (sunMatrix[1] * vec4(p + n * sunShadow.z * (1.3 + 2.4 * slope), 1.)).xyz;
      vec3 rim = abs(b - .5) * 2.;
      float open = smoothstep(.88, .98, max(rim.x, rim.y));
      float wide = open < 1. ? mix(shadowQuad(sunDepth[1], b, float(textureSize(sunDepth[1], 0).x)), 1., open) : 1.;
      lit = mix(lit, wide, beyond);
    }
    return lit;
  }`;

let patched = false;
export function patchShaders() {
  if (patched) return;
  patched = true;
  const chunk = T.ShaderChunk;
  chunk.common += declarations;
  chunk.fog_pars_vertex = 'varying vec3 vAirRay;';
  // World-space ray from the eye. Each XR eye has its own view matrix.
  chunk.fog_vertex = 'vAirRay = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;';
  chunk.fog_pars_fragment = `varying vec3 vAirRay;\n${declarations}\n${output}`;
  chunk.fog_fragment = '';
  chunk.tonemapping_fragment = '';
  chunk.colorspace_fragment = 'gl_FragColor.rgb = presentColour(gl_FragColor.rgb);';
  // Haze belongs in front of the tone curve, while colours are still linear.
  chunk.opaque_fragment += `
    #ifdef USE_FOG
      gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vAirRay);
    #endif`;
  chunk.shadowmap_pars_vertex = chunk.shadowmap_vertex = chunk.shadowmap_pars_fragment = '';
  chunk.shadowmask_pars_fragment = 'float getShadowMask() { return 1.; }';
  // Sun and sky replace the generic directional and hemisphere terms. The second
  // directional light only exists to render the far cascade.
  const begin = chunk.lights_fragment_begin;
  const from = begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const to = begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  chunk.lights_fragment_begin = begin.slice(0, from) + `
    vec3 airNormal = inverseTransformDirection(normal, viewMatrix);
    vec3 airPosition = cameraPosition + vAirRay;
    float indoors = shelterAt(airPosition);
    #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
    {
      DirectionalLight directionalLight = directionalLights[0];
      getDirectionalLightInfo(directionalLight, directLight);
      #ifdef SUN_OCCLUSION
        directLight.color *= SUN_OCCLUSION;
      #endif
      directLight.color *= receiveShadow ? sunVisibility(airPosition, airNormal) * (1. - indoors) : 1. - indoors;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    #endif\n` + begin.slice(to);
  chunk.lights_fragment_begin = chunk.lights_fragment_begin.replace(
    /irradiance \+= getHemisphereLightIrradiance\([^;]*;/, `
    #ifndef STANDARD
      irradiance += skyIrradiance(airNormal) * mix(1., .16, indoors);
    #endif`);
  chunk.lights_fragment_maps = `
    #if defined(RE_IndirectDiffuse) && defined(STANDARD)
      #ifndef SKY_OCCLUSION
        #define SKY_OCCLUSION 1.
      #endif
      float skyShare = mix(1., .16, indoors) * SKY_OCCLUSION;
      iblIrradiance += skyIrradiance(airNormal) * skyShare;
    #endif
    #if defined(RE_IndirectSpecular)
      vec3 airView = normalize(vAirRay);
      vec3 mirrored = reflect(airView, airNormal);
      // Reflections below the horizon see the darker ground under the object.
      radiance += skyReflection(normalize(mix(mirrored, airNormal, material.roughness * material.roughness)),
        material.roughness) * skyShare;
      #ifdef USE_CLEARCOAT
        vec3 coatNormal = inverseTransformDirection(geometryClearcoatNormal, viewMatrix);
        clearcoatRadiance += skyReflection(reflect(airView, coatNormal), material.clearcoatRoughness) * skyShare;
      #endif
    #endif`;
  chunk.lights_pars_begin += lighting;

  const shared = airUniforms();
  for (const name of ['basic', 'lambert', 'phong', 'standard', 'toon', 'matcap', 'points', 'dashed', 'sprite', 'physical', 'shadow'])
    Object.assign(T.ShaderLib[name].uniforms, shared);
}
patchShaders();

// For custom shaders: merge the uniforms and paste the declarations into the
// fragment. The vertex stage writes vAirRay, as the built-in materials do.
export const airFragment = `varying vec3 vAirRay;\n${declarations}\n${output}`;
export const airLighting = lighting;

export function ensurePlaceholders() {
  if (!skyCubes[0]) skyCubes[0] = skyCubes[1] = blackCube;
  if (!sunDepth[0]) {
    sunDepth[0] = emptyDepth();
    sunDepth[1] = emptyDepth();
  }
}
