import * as T from 'three';
import { airUniforms } from './atmosphere.js';

// Lens centres in chassis space. The front of the car points along +Z.
export const LAMP_MOUNTS = {
  sport:  { x: 0.61, front: 2.053, frontY: 0.545, rear: -2.11, rearY: 0.68 },
  rally:  { x: 0.63, front: 1.800, frontY: 0.765, rear: -1.86, rearY: 0.81 },
  muscle: { x: 0.67, front: 2.163, frontY: 0.77, rear: -2.17, rearY: 0.75 },
  buggy:  { x: 0.46, front: 1.56, frontY: 0.63, rear: -1.53, rearY: 0.68 },
  kart:   { x: 0.55, front: 1.56, frontY: 0.45, rear: -1.48, rearY: 0.48 },
};
const tailColor = '#aa2232';
const stopColor = '#ff6055';

export function addCarLights(rig, batch, model, ghost) {
  const { x, front, frontY, rear, rearY } = LAMP_MOUNTS[model];
  const palette = batch.p;
  const tailTransforms = [];
  for (const side of [-1, 1]) {
    const sx = side * x;
    if (model === 'muscle' || model === 'buggy') {
      // The muscle car has twin sealed beams in chrome bezels. The buggy
      // carries a single, larger projector in a protective black bucket.
      const diameter = model === 'muscle' ? 0.20 : 0.26;
      for (const offset of model === 'muscle' ? [-0.112, 0.112] : [0]) {
        batch.add('disc', model === 'muscle' ? '#c3c6c1' : '#232a32', sx + offset,
          frontY, front + 0.024, diameter, 0.11, diameter, Math.PI / 2, 0, 0, 'metal');
        batch.add('disc', '#fff1cf', sx + offset, frontY, front + 0.085,
          diameter * 0.80, 0.025, diameter * 0.80, Math.PI / 2, 0, 0, 'unlit');
      }
    } else {
      const width = model === 'kart' ? 0.20 : 0.46;
      const tilt = model === 'sport' ? side * 0.12 : 0;
      batch.add('box', '#26333a', sx, frontY, front + 0.022,
        width + 0.04, 0.118, 0.10, 0, 0, tilt, 'glass');
      batch.add('box', '#d8f5ff', sx, frontY + 0.022, front + 0.078,
        width, 0.028, 0.019, 0, 0, tilt, 'unlit');
      batch.add('box', '#fff3d9', sx + side * width * 0.20, frontY - 0.018, front + 0.077,
        width * 0.50, 0.033, 0.018, 0, 0, tilt, 'unlit');
    }

    const width = model === 'kart' || model === 'buggy' ? 0.22 : 0.45;
    batch.add('box', '#521c27', sx, rearY, rear - 0.023, width + 0.04, 0.13, 0.095, 0, 0, 0, 'glass');
    function strip(x, y, w, h, tilt = 0) {
      tailTransforms.push(palette.transform(x, y, rear - 0.078, w, h, 0.02, 0, 0, tilt));
    }
    if (model === 'muscle') {
      for (const offset of [-0.14, 0, 0.14])
        strip(sx + offset, rearY, 0.082, 0.105, side * 0.12);
    } else if (model === 'sport') {
      strip(sx, rearY + 0.024, width, 0.036);
      strip(sx + side * (width / 2 - 0.018), rearY - 0.009, 0.036, 0.087);
    } else {
      for (const offset of [-0.028, 0.028])
        strip(sx, rearY + offset, width, 0.032);
    }
  }
  const tail = new T.InstancedMesh(palette.geometry('box'),
    palette.mat(tailColor, 'unlit'), tailTransforms.length);
  tailTransforms.forEach((matrix, index) => tail.setMatrixAt(index, matrix));
  rig.userData.chassis.add(tail);
  if (!ghost) {
    rig.userData.tailLenses = tail;
    rig.userData.runningLightMaterial = tail.material;
    rig.userData.stopLightMaterial = palette.mat(stopColor, 'unlit');
    rig.userData.headlightMounts = [-x, x].map(sx => new T.Vector3(sx, frontY, front + 0.13));
  }
}

export function brakeLightsOn(spec) {
  // Older servers send only the tyre-mark braking flags.
  return Boolean(spec.brakeLights || spec.hardBraking || spec.handbraking);
}

export function updateCarLights(rig, spec) {
  const parts = rig.userData;
  if (parts.tailLenses)
    parts.tailLenses.material = brakeLightsOn(spec) ? parts.stopLightMaterial : parts.runningLightMaterial;
}

// Only the viewed car projects light. Split its intensity between the two lenses.
export function makeViewerHeadlight() {
  const light = new T.SpotLight('#ffefd3', 575, 42, 0.38, 0.72, 2);
  light.target.position.set(0, -1.3, 14);
  light.add(light.target);
  return light;
}

// Soft lens halos without adding a point light (and another lighting term)
// per lamp. Depth-testing the centres occludes them behind solid objects.
export function makeLampHalos(p, model) {
  const { x, rear, rearY, front, frontY } = LAMP_MOUNTS[model];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    -x, rearY, rear - .11, x, rearY, rear - .11,
    -x, frontY, front + .12, x, frontY, front + .12,
  ], 3));
  p.lensLight ??= { height: { value: 1 }, glare: { value: 0 } };
  const material = new T.ShaderMaterial({
    depthWrite: false, transparent: true, blending: T.AdditiveBlending,
    uniforms: { ...airUniforms(), ...p.lensLight, braking: { value: false } },
    vertexShader: `
      uniform float height, glare;
      uniform bool braking;
      varying vec3 tint;
      varying float strength;
      void main() {
        vec4 source = modelViewMatrix * vec4(position, 1.);
        vec3 axis = normalize(modelViewMatrix[2].xyz) * sign(position.z);
        float angle = dot(normalize(-source.xyz), axis);
        bool tail = position.z < 0.;
        tint = tail ? vec3(1., .055, .018) : vec3(1., .92, .79);
        strength = smoothstep(.08, .7, angle) * (1. - smoothstep(45., 90., -source.z));
        strength *= (tail && braking ? 1.3 : .51) * (.55 + glare);
        gl_Position = projectionMatrix * source;
        gl_PointSize = clamp(height * projectionMatrix[1][1] * .55 / max(1., -source.z), 1., 180.);
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 tint;
      varying float strength;
      void main() {
        vec2 d = 2. * gl_PointCoord - 1.;
        float bloom = pow(max(0., 1. - length(d)), 3.);
        float strip = exp(-dot(d * d, vec2(5., 240.)));
        gl_FragColor = vec4(tint, strength * (.62 * bloom + .5 * strip));
        #include <colorspace_fragment>
      }`,
  });
  const halo = new T.Points(geometry, material);
  halo.renderOrder = 3;
  halo.userData.ownsMat = halo.userData.ownsGeo = true;
  return halo;
}
