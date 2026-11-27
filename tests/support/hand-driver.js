import { XRControls } from '../../client/xr-controls.js';

// Synthetic WebXR joint spaces in metres. The production input path reads
// these landmarks; neither the controls nor the vehicle state are overridden.
function handSource(side) {
  const hand = new Map();
  for (const joint of ['wrist', 'thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'middle-finger-phalanx-proximal'])
    hand.set(joint, { jointName: joint, handedness: side });
  return { hand, handedness: side, targetRayMode: 'tracked-pointer', profiles: ['generic-hand-select'] };
}

const fingerSpan = 0.085;
const indexGap = pressure => pressure <= 0 ? 0.066 : fingerSpan * (.48 - .32 * pressure);
const radians = degrees => degrees * Math.PI / 180;

export function handDriver() {
  const controls = new XRControls();
  const space = {};
  const sources = [handSource('left'), handSource('right')];
  const positions = new Map();
  const frame = { getJointPose: joint => positions.get(joint) ?? null };

  function pose(time, command = {}, missing) {
    const { steer = 0, gas = 0, brake = 0 } = command;
    // Lift the left wrist and lower the right to turn clockwise, like someone
    // holding a 38 cm wheel. Leave up to a couple of mm of tracking noise.
    const angle = radians(steer ? Math.sign(steer) * (3 + 45 * Math.abs(steer)) : 0);
    positions.clear();
    for (const source of sources) {
      const left = source.handedness === 'left';
      const side = left ? -1 : 1;
      const x = side * .19 * Math.cos(angle) + .001 * Math.sin(time * .027 + side);
      const y = 1.13 - side * .19 * Math.sin(angle) + .002 * Math.sin(time * .045 + side);
      const z = -.38 + .001 * Math.cos(time * .023 + side);
      const gap = indexGap(left ? brake : gas);
      for (const [name, joint] of source.hand) {
        if (missing?.(source.handedness, name)) continue;
        let position;
        switch (name) {
          case 'wrist': position = { x, y, z }; break;
          case 'middle-finger-phalanx-proximal': position = { x, y, z: z - fingerSpan }; break;
          case 'thumb-tip': position = { x: x - side * .038, y, z: z - .115 }; break;
          case 'index-finger-tip': position = { x: x - side * .038, y: y + gap, z: z - .115 }; break;
          case 'middle-finger-tip': position = { x, y: y + .038, z: z - .164 }; break;
        }
        positions.set(joint, { transform: { position }, radius: .008, emulatedPosition: false });
      }
    }
    return controls.update(sources, { tracked: true, frame, space, time });
  }

  return { controls, pose };
}
