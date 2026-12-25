import * as T from 'three';
import { weatherNoise } from '../weather.js';

// One transparent draw. Wind moves noise through a bounded volume, never a
// particle across a nearby lane. The cards stay upright in both XR eyes.
export function plumes(b, sources, kind) {
  if (!sources.length) return;
  const dust = kind === 'dust';
  const material = new T.MeshBasicMaterial({
    color: dust ? '#edb177' : '#dfe9ed',
    transparent: true, depthWrite: false, side: T.DoubleSide,
  });
  material.forceSinglePass = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { grain: { value: weatherNoise(b.p) }, rise: { value: dust ? 0 : 1 } });
    shader.vertexShader = 'varying vec3 cloud;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `
        cloud = vec3(uv, float(gl_InstanceID));
        vec3 right = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]);
        vec3 offset = right * instanceMatrix[0].x * position.x;
        offset.y = instanceMatrix[1].y * uv.y;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz + offset, 1.);
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = `
      varying vec3 cloud;
      uniform sampler2D grain;
      uniform float rise;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = cloud.xy;
      vec2 wind = mix(vec2(-.21, .013), vec2(-.04, -.23), rise);
      vec2 drift = wind * climate.z + cloud.z * .173;
      vec3 curl = texture2D(grain, p * .24 + drift * .36).rgb;
      float billows = texture2D(grain, p * .6 + .15 * curl.rg + drift).r;
      float centre = .5 + rise * (.17 * p.y - .1) + .17 * (curl.r - .5);
      float radius = mix(.4, .13 + .33 * p.y, rise);
      float edge = 1. - smoothstep(.04, radius, abs(p.x - centre));
      float gradient = (1. - smoothstep(.14, 1., p.y)) * smoothstep(.0, .08, p.y);
      float density = smoothstep(.24, .72, .64 * curl.r + .36 * billows);
      diffuseColor.a *= edge * gradient * density * mix(.76 * (1. - climate.x), .87, rise);
      // Lit from all sides, a little more towards the sun.
      outgoingLight = diffuseColor.rgb * (skyLight[2] * .30 + skyLight[3] * .08);
      #include <opaque_fragment>`);
  };
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, sources.length);
  mesh.name = kind;
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  mesh.frustumCulled = false;
  const pose = new T.Matrix4();
  b.effects.push((eye, detail) => {
    const distance = detail === 'high' ? 340 : detail === 'medium' ? 185 : 90;
    mesh.count = 0;
    for (const [x, y, z, width, height] of sources) {
      if ((eye.x - x) ** 2 + (eye.z - z) ** 2 > distance ** 2) continue;
      mesh.setMatrixAt(mesh.count++, pose.makeScale(width, height, width).setPosition(x, y, z));
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  });
  b.group.add(mesh);
}
