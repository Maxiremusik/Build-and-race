import * as T from 'three';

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
    rig.userData.headlightMount = new T.Vector3(0, frontY, front + 0.13);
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

// One unshadowed cone represents the overlapping dipped beams of the viewed
// car. Other cars need only their lenses, even with eight drivers in stereo.
export function makeViewerHeadlight() {
  const light = new T.SpotLight('#ffefd3', 1150, 42, 0.38, 0.72, 2);
  light.target.position.set(0, -1.3, 14);
  light.add(light.target);
  return light;
}
