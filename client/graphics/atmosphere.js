import * as T from 'three';

// One set of light, haze and output values for every shader in the game. The
// typed arrays are shared by reference: Three copies the uniform objects of its
// built-in materials, but not the arrays in them. Writing a value here reaches
// all materials with the next draw, without touching or recompiling any.
const floats = n => new Float32Array(n);
export const air = {
  sunRay: floats(4),       // direction to the key light, 1 while it is the sun
  haze: floats(4),         // colour away from the sun, extinction per metre
  hazeGlow: floats(4),     // extra colour towards the sun, cloud cover
  hazeShape: floats(4),    // falloff per metre, base height, even share, ceiling
  skyLight: floats(18),    // irradiance from +x -x +y -y +z -z
  skyMix: floats(4),       // blend between both cubes, sharpest and last level, strength
  sunMatrix: floats(32),   // world to shadow map, near and far cascade
  sunShadow: floats(4),    // enabled, texel in metres near and far, softness
  shelter: floats(16),     // up to two tunnels: centre + open axis (0 x, 1 z), half size + strength
  tunnelLight: floats(4),  // colour of the wall strips, 1 for the long metro strips
  glowArea: floats(4),     // corner, inverse size and strength of the lamp map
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
export const darkMap = new T.DataTexture(new Uint8Array(4), 1, 1);
darkMap.needsUpdate = true;
export const glowMaps = { 0: darkMap, length: 1 };
function emptyDepth() {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType);
  depth.compareFunction = T.LessEqualCompare;
  depth.minFilter = depth.magFilter = T.LinearFilter;
  depth.needsUpdate = true; // Without a version Three.js binds a colour texture.
  return depth;
}
let noDepth;
export function resetShared() {
  skyCubes[0] = skyCubes[1] = null;
  sunDepth[0] = sunDepth[1] = null;
  glowMaps[0] = darkMap;
  // A shared texture remembers every renderer that used it. Without this each
  // closed view would keep its canvas and context alive.
  for (const texture of [blackCube, darkMap, noDepth]) texture?.dispose();
}

export const airUniforms = () => ({
  ...Object.fromEntries(Object.entries(air).map(([name, value]) => [name, { value }])),
  skyCube: { value: skyCubes },
  sunDepth: { value: sunDepth },
  glowMap: { value: glowMaps },
});

const declarations = `
  #ifndef AIR_VALUES
  #define AIR_VALUES
  uniform vec4 sunRay, haze, hazeGlow, hazeShape, skyMix, sunShadow, climate, present;
  uniform vec3 skyLight[6], gradeLow, gradeHigh;
  uniform vec4 shelter[4], tunnelLight, glowArea;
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
    float towards = max(0., dot(ray, sunRay.xyz) / max(far, .001)), wide = towards * towards, tight = wide * wide;
    vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * wide + .78 * tight * tight * towards);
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
    #ifdef LEAN
      // Three roots instead of a power, within one step of eight bits.
      vec3 a = sqrt(c), b = sqrt(a);
      return max(.662002687 * a + .68412206 * b - .323583601 * sqrt(b) - .022541147 * c, 0.);
    #endif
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
  uniform sampler2D glowMap[1];
  vec3 skyIrradiance(vec3 n) {
    vec3 square = n * n;
    return square.x * (n.x > 0. ? skyLight[0] : skyLight[1]) +
      square.y * (n.y > 0. ? skyLight[2] : skyLight[3]) + square.z * (n.z > 0. ? skyLight[4] : skyLight[5]);
  }
  vec3 skyReflection(vec3 ray, float rough) {
    float level = max(skyMix.y, rough * skyMix.z);
    #ifdef LEAN
      // Dull surfaces mirror nothing a phone screen would show.
      if (rough > .55) return skyIrradiance(ray) * .32;
      if (skyMix.x > .5) return textureLod(skyCube[1], ray, level).rgb * skyMix.w;
      return textureLod(skyCube[0], ray, level).rgb * skyMix.w;
    #endif
    return mix(textureLod(skyCube[0], ray, level).rgb, textureLod(skyCube[1], ray, level).rgb, skyMix.x) * skyMix.w;
  }
  // 0 in the open, 1 deep inside a tunnel. Both ends let the daylight in.
  float shelterAt(vec3 p) {
    float inside = 0.;
    if (shelter[1].w + shelter[3].w <= 0.) return inside;
    for (int i = 0; i < 4; i += 2) {
      vec3 q = shelter[i + 1].xyz - abs(p - shelter[i].xyz);
      float along = mix(q.x, q.z, shelter[i].w), across = mix(q.z, q.x, shelter[i].w);
      inside = max(inside, step(0., q.y) * step(-.4, across) * smoothstep(-1., 9., along) * shelter[i + 1].w);
    }
    return inside;
  }
  // Lamps, signs and lava near this point. Walls read the light in front of
  // them. Bridges above and streets below a lamp get little of it.
  vec3 lamplight(vec3 p, vec3 n, float inside) {
    vec3 sum = vec3(0.);
    if (inside > 0.) sum = tunnelLight.rgb * inside * (.66 + .34 * n.y) * (.86 + .14 * cos(.5236 * (p.x + p.z)));
    #ifdef LEAN
      float power = glowArea.w * (1. - climate.w);
    #else
      float power = glowArea.w * (1. - .85 * climate.w);
    #endif
    if (power > .001) {
      vec4 g = textureLod(glowMap[0], (p.xz + n.xz * 2.2 - glowArea.xy) * glowArea.z, 0.);
      float all = g.r + g.g + g.b, rise = p.y - g.a / max(all, 1e-5);
      rise *= rise > 0. ? .085 : .16;
      sum += g.rgb * exp(-rise * rise) * (.72 + .28 * n.y) * power * (1. - inside);
    }
    return sum;
  }
  // The strips mirrored in paint, glass and asphalt slide past with the car.
  vec3 tunnelShine(vec3 p, vec3 ray, float rough) {
    for (int i = 0; i < 4; i += 2) {
      vec3 q = p - shelter[i].xyz, box = shelter[i + 1].xyz;
      if (shelter[i + 1].w < .5 || any(greaterThan(abs(q), box))) continue;
      bool z = shelter[i].w > .5;
      vec2 at = z ? q.xz : q.zx, way = z ? ray.xz : ray.zx;
      float t = max(0., (5.05 - at.x * sign(way.x)) / max(abs(way.x), .02));
      float y = q.y + 2.4 + ray.y * t, along = fract((at.y + way.y * t) / 12. - (z ? shelter[i].z : shelter[i].x) / 12. + .5) - .5;
      float wide = .10 + rough * rough * t * .9, soft = .02 + wide / 12.;
      vec3 far = (y - vec3(3.56, 2.65, .53)) / wide, shine = exp(-far * far) * vec3(.18, .13, .09) / wide;
      vec3 lit = mix(vec3(.33, .075, .17), vec3(.33, .365, .5), tunnelLight.w);
      shine *= smoothstep(lit + soft, lit - soft, vec3(abs(along)));
      return tunnelLight.rgb * dot(shine, vec3(2.6)) * exp(-t * .02) * step(abs(at.y + way.y * t), z ? box.z : box.x);
    }
    return vec3(0.);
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
    float beyond = smoothstep(.70, .97, max(edge.x, edge.y));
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
function patchShaders() {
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
  // The road takes the beams at a grazing angle. Cars, walls and leaves face
  // them and would burn out at the same strength.
  const beam = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
  const lamps = begin.slice(0, from).replace(beam,
    beam + `
    #ifndef BEAM_SHARE
      #define BEAM_SHARE mix(.22, 1., smoothstep(.3, .8, dot(geometryNormal, viewMatrix[1].xyz)))
    #endif
    directLight.color *= BEAM_SHARE;`);
  chunk.lights_fragment_begin = lamps + `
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
      #if defined(STANDARD) && !defined(LEAN_LIGHT)
        vec3 lampShine = reflectedLight.directSpecular;
      #endif
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      #if defined(STANDARD) && !defined(LEAN_LIGHT)
        // Behind closed clouds the sun is no disc, so wet stone mirrors no spark.
        reflectedLight.directSpecular = mix(reflectedLight.directSpecular, lampShine, .85 * hazeGlow.w);
      #endif
    }
    #endif\n` + begin.slice(to);
  chunk.lights_fragment_begin = chunk.lights_fragment_begin.replace(
    /irradiance \+= getHemisphereLightIrradiance\([^;]*;/, `
    #ifndef STANDARD
      irradiance += skyIrradiance(airNormal) * mix(1., .16, indoors) + lamplight(airPosition, airNormal, indoors);
    #endif`);
  chunk.lights_fragment_begin = chunk.lights_fragment_begin.replace(/material\.dfg = texture2D\([^;]*;/, `
    #ifdef LEAN_LIGHT
      material.dfg = vec2(1., 0.);
    #else
      $&
    #endif`);
  chunk.lights_fragment_maps = `
    #if defined(RE_IndirectDiffuse) && defined(STANDARD)
      #ifndef SKY_OCCLUSION
        #define SKY_OCCLUSION 1.
      #endif
      float skyShare = mix(1., .16, indoors) * SKY_OCCLUSION;
      vec3 lampShare = lamplight(airPosition, airNormal, indoors) * mix(1., SKY_OCCLUSION, .6);
      iblIrradiance += skyIrradiance(airNormal) * skyShare + lampShare;
    #endif
    #if defined(RE_IndirectSpecular)
      vec3 airView = normalize(vAirRay);
      #ifdef LEAN_LIGHT
      if (material.roughness >= .6) radiance += iblIrradiance * RECIPROCAL_PI;
      else
      #endif
      {
        vec3 mirrored = reflect(airView, airNormal);
        // Reflections below the horizon see the darker ground under the object.
        vec3 shine = skyReflection(normalize(mix(mirrored, airNormal, material.roughness * material.roughness)),
          material.roughness) * skyShare + lampShare * RECIPROCAL_PI * (.3 + .5 * material.roughness);
        #ifdef LEAN_LIGHT
          shine = mix(shine, iblIrradiance * RECIPROCAL_PI, smoothstep(.45, .6, material.roughness));
        #endif
        radiance += shine;
        if (indoors > .02) radiance += tunnelShine(airPosition, mirrored, material.roughness) * indoors;
      }
      #ifdef USE_CLEARCOAT
        vec3 coatNormal = inverseTransformDirection(geometryClearcoatNormal, viewMatrix);
        clearcoatRadiance += skyReflection(reflect(airView, coatNormal), material.clearcoatRoughness) * skyShare + lampShare * .1;
        if (indoors > .02) clearcoatRadiance += tunnelShine(airPosition, reflect(airView, coatNormal), material.clearcoatRoughness) * indoors;
      #endif
    #endif`;
  // Phones and headsets: a dull surface shows no highlight worth its price, and
  // the energy between the layers is a constant.
  chunk.lights_physical_pars_fragment += `
    #if defined(LEAN) && !defined(USE_CLEARCOAT)
      #define LEAN_LIGHT
      void RE_Direct_Lean(const in IncidentLight light, const in vec3 at, const in vec3 n, const in vec3 eye, const in vec3 coat,
          const in PhysicalMaterial material, inout ReflectedLight result) {
        vec3 arriving = saturate(dot(n, light.direction)) * light.color;
        result.directDiffuse += arriving * RECIPROCAL_PI * .96 * material.diffuseContribution;
        if (material.roughness < .6) result.directSpecular += arriving * (1. - .85 * hazeGlow.w) *
          (1. - smoothstep(.45, .6, material.roughness)) * BRDF_GGX(light.direction, eye, n, material);
      }
      void RE_IndirectDiffuse_Lean(const in vec3 irradiance, const in vec3 at, const in vec3 n, const in vec3 eye, const in vec3 coat,
          const in PhysicalMaterial material, inout ReflectedLight result) {}
      void RE_IndirectSpecular_Lean(const in vec3 radiance, const in vec3 irradiance, const in vec3 coatRadiance, const in vec3 at,
          const in vec3 n, const in vec3 eye, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight result) {
        result.indirectDiffuse += irradiance * RECIPROCAL_PI * .96 * material.diffuseContribution;
        float edge = 1. - saturate(dot(n, eye)), rim = edge * edge;
        vec3 f0 = material.specularColorBlended;
        result.indirectSpecular += radiance * (f0 + max(vec3(1. - material.roughness) - f0, 0.) * rim * rim * edge);
      }
      #undef RE_Direct
      #undef RE_IndirectDiffuse
      #undef RE_IndirectSpecular
      #define RE_Direct RE_Direct_Lean
      #define RE_IndirectDiffuse RE_IndirectDiffuse_Lean
      #define RE_IndirectSpecular RE_IndirectSpecular_Lean
    #endif`;
  // The only spot lights are the headlights of the viewed car. Dipped beams end
  // just above the horizon, so walls and trees stay dark above the bonnet line.
  chunk.lights_pars_begin = chunk.lights_pars_begin.replace(
    'light.color = spotLight.color * spotAttenuation;', `
    float rise = dot(spotLight.direction - light.direction, viewMatrix[1].xyz);
    // The lens leaves the road before the bumper dim, and a car far ahead is
    // not washed out.
    light.color = spotLight.color * spotAttenuation * mix(1., .07, smoothstep(.04, .13, rise)) * min(1., .012 + pow(lightDistance / 11., 1.7))
      * mix(1., .22, smoothstep(22., 62., lightDistance));`) + lighting;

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
    sunDepth[0] = sunDepth[1] = noDepth ??= emptyDepth();
  }
}
