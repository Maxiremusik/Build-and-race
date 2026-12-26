import * as T from 'three';
import { weatherNoise } from '../weather.js';
import { stride } from './batch.js';

const kinds = {
  dust: { color: '#edb177', rise: 0, dense: .76 },
  steam: { color: '#dfe9ed', rise: 1, dense: .87, pale: 1 },
  mist: { color: '#dfe9ed', rise: 1, dense: .87 },
  // Ash over an open crater, lit red from below. It can be seen from everywhere.
  smoke: { color: '#5b5458', rise: 1, dense: 1.5, pale: 1, glow: 1, last: 2600 },
};

// One transparent draw. Wind moves noise through a bounded volume, never a
// particle across a nearby lane. The cards stay upright in both XR eyes.
export function plumes(b, sources, kind) {
  if (!sources.length) return;
  const { color, rise, dense, pale = 0, glow = 0, last = 340 } = kinds[kind], dust = kind === 'dust';
  const material = new T.MeshBasicMaterial({
    color,
    transparent: true, depthWrite: false, side: T.DoubleSide,
  });
  material.forceSinglePass = true;
  const reach = { value: last };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { grain: { value: weatherNoise(b.p) }, rise: { value: rise }, last: reach });
    shader.defines = { ...shader.defines, ...(glow && { GLOWING: 1 }) };
    shader.vertexShader = 'varying vec3 cloud; varying float thin; uniform float last;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `
        cloud = vec3(uv, float(gl_InstanceID));
        thin = 1. - smoothstep(.75 * last, last, distance(cameraPosition.xz, instanceMatrix[3].xz));
        vec3 right = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]);
        vec3 offset = right * instanceMatrix[0].x * position.x;
        offset.y = instanceMatrix[1].y * uv.y;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz + offset, 1.);
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = `
      varying vec3 cloud;
      varying float thin;
      uniform sampler2D grain;
      uniform float rise;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = cloud.xy;
      vec2 wind = mix(vec2(-.21, .013), vec2(-.04, -.23), rise);
      vec2 drift = wind * ${glow ? '.10 * ' : ''}climate.z + cloud.z * .173;
      vec3 curl = texture2D(grain, p * .24 + drift * .36).rgb;
      float billows = texture2D(grain, p * .6 + .15 * curl.rg + drift).r;
      float centre = .5 + rise * (.17 * p.y - .1) + .17 * (curl.r - .5);
      float radius = mix(.4, .13 + .33 * p.y, rise);
      float edge = 1. - smoothstep(.04, radius, abs(p.x - centre));
      ${glow ? `// Heavy ash leans with the wind and rolls at its borders.
      centre = .34 + .30 * p.y * p.y + .10 * (curl.r - .5);
      radius = .045 + .30 * sqrt(p.y) * (.5 + .5 * p.y);
      billows = texture2D(grain, p * vec2(1.1, 1.7) + .22 * curl.rg + drift * 2.6).r;
      edge = smoothstep(.0, .55, 1. - abs(p.x - centre) / radius + 1.5 * (billows - .56));` : ''}
      float gradient = (1. - smoothstep(${glow ? .45 : .14}, 1., p.y)) * smoothstep(.0, .08, p.y);
      float density = smoothstep(${glow ? .12 : .24}, .72, .64 * curl.r + .36 * billows);
      diffuseColor.a = min(.96, diffuseColor.a * thin * edge * gradient * density * ${dust ? '(1. - climate.x) * ' : ''}${dense.toFixed(2)});
      // Lit from all sides, a little more towards the sun.
      outgoingLight = diffuseColor.rgb * (skyLight[2] * ${pale ? '.44' : '.30'} + skyLight[3] * ${pale ? '.14' : '.08'});
      // Dense clouds scatter every colour alike and never turn as blue as the sky.
      ${pale ? 'outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(.3, .6, .1))), .7);' : ''}
      #ifdef GLOWING
        // Kilometre-high columns turn slowly and thin out where the wind bends them.
        outgoingLight = outgoingLight * (.55 + .75 * billows) + vec3(1., .13, .015) * pow(1. - p.y, 9.) * (.4 + curl.g) * mix(.05, .07, climate.w);
      #endif
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'plume-' + kind;
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, sources.length);
  mesh.name = kind;
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  mesh.frustumCulled = false;
  const pose = new T.Matrix4();
  b.effects.push((eye, detail) => {
    const distance = reach.value = last > 340 ? last : detail === 'high' ? 340 : detail === 'medium' ? 240 : 130;
    mesh.count = 0;
    for (const [x, y, z, width, height] of sources) {
      if (Math.hypot(eye.x - x, eye.z - z) > distance + stride) continue;
      mesh.setMatrixAt(mesh.count++, pose.makeScale(width, height, width).setPosition(x, y, z));
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  });
  b.group.add(mesh);
}
