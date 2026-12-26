import * as T from 'three';
import { Batch } from './primitives.js';
import { showParts } from './cars.js';

const styles = {
  sport:  { pad: '#29313b', insert: '#354654', accent: '#75e3ed', rim: '#191d24', spoke: '#83929d' },
  rally:  { pad: '#292c30', insert: '#505861', accent: '#ffb93f', rim: '#292a2d', spoke: '#b0bdc3' },
  muscle: { pad: '#332d2a', insert: '#764934', accent: '#ffe1a2', rim: '#79422b', spoke: '#c0bdaf' },
  buggy:  { pad: '#343c3d', insert: '#566451', accent: '#faad58', rim: '#24282a', spoke: '#848f91' },
  kart:   { pad: '#262a31', insert: '#3e4852', accent: '#ff6951', rim: '#242830', spoke: '#8b9aa2' },
};

// Seven-segment digits are geometry so dial markings stay available in
// offline garages and stereo views without loading a texture or a font.
const digitSegments = [
  [0, 1, true], [0.5, 0.5, false], [0.5, -0.5, false], [0, -1, true],
  [-0.5, -0.5, false], [-0.5, 0.5, false], [0, 0, true],
];
const digits = ['012345', '12', '01643', '01623', '5612', '05623', '056432', '012', '0123456', '501623'];
function dialNumber(b, value, x, y, z, scale, ink) {
  const label = String(value);
  for (let i = 0; i < label.length; i++) {
    const centre = x + (label.length / 2 - i - 0.5) * scale * 1.55;
    for (const segment of digits[Number(label[i])]) {
      const [dx, dy, horizontal] = digitSegments[Number(segment)];
      b.add('box', ink, centre - dx * scale, y + dy * scale, z,
        scale * (horizontal ? 0.9 : 0.20), scale * (horizontal ? 0.20 : 0.9), 0.001,
        0, 0, 0, 'unlit');
    }
  }
}

function addBinnacle(p, cockpit, model, style, x, y, z) {
  const key = 'cockpit-binnacle/' + model;
  if (!p.geometries.has(key)) {
    const shape = new T.Shape();
    shape.moveTo(-0.18, -0.086);
    shape.lineTo(0.17, -0.086);
    if (model === 'sport' || model === 'muscle') {
      // A moulded brow follows the larger speedometer, then steps down
      // to the smaller slip gauge on the other side of the binnacle.
      shape.quadraticCurveTo(0.185, -0.084, 0.185, -0.06);
      shape.lineTo(0.178, 0.018);
      shape.quadraticCurveTo(0.163, 0.101, 0.082, 0.103);
      shape.quadraticCurveTo(0.040, 0.106, -0.017, 0.068);
      shape.quadraticCurveTo(-0.041, 0.056, -0.066, 0.072);
      shape.quadraticCurveTo(-0.16, 0.100, -0.177, 0.02);
    } else {
      shape.lineTo(0.185, -0.066);
      shape.lineTo(0.185, 0.058);
      shape.lineTo(0.154, 0.089);
      shape.lineTo(-0.135, 0.089);
      shape.lineTo(-0.18, 0.045);
    }
    shape.closePath();
    p.geometries.set(key, new T.ExtrudeGeometry(shape, {
      depth: 0.095, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005,
      bevelSegments: 2, curveSegments: 12,
    }));
  }
  const housing = new T.Mesh(p.geometry(key), p.mat(style.pad));
  housing.position.set(x, y, z + 0.008);
  cockpit.add(housing);
}

function instruments(p, dash, cockpit, parts, style) {
  const { driverEye: eye, model } = parts;
  const y = eye.y - 0.202, z = eye.z + 0.72;
  const classic = model === 'muscle', face = classic ? '#f1dfb8' : '#17232b';
  const ink = classic ? '#302c28' : '#c9dfdd';
  addBinnacle(p, cockpit, model, style, eye.x, y, z);
  if (model === 'rally' || model === 'buggy' || model === 'kart')
    for (const side of [-1, 1])
      dash.add('disc', style.spoke, eye.x + 0.16 * side, y - 0.061, z, 0.012, 0.009, 0.012, Math.PI / 2);
  const needles = [];
  for (let i = 0; i < 2; i++) {
    const speedometer = i === 0;
    const x = eye.x + (speedometer ? 0.08 : -0.091);
    const r = speedometer ? 0.084 : 0.062;
    dash.add('disc', style.spoke, x, y, z, 2 * r, 0.020, 2 * r, Math.PI / 2, 0, 0, 'metal');
    dash.add('disc', face, x, y, z - 0.011, 1.86 * r, 0.006, 1.86 * r, Math.PI / 2);
    const ticks = speedometer ? 22 : 12;
    for (let j = 0; j <= ticks; j++) {
      const a = -2.04 + j * 4.08 / ticks;
      const length = r * (j % 2 ? 0.08 : 0.15);
      const offset = r * 0.86 - length / 2;
      dash.add('box', j > ticks * 0.82 ? '#de6847' : ink,
        x - offset * Math.sin(a), y + offset * Math.cos(a), z - 0.016,
        0.002, length, 0.002, 0, 0, a, 'unlit');
      if (speedometer && [0, 6, 12, 18, 22].includes(j))
        dialNumber(dash, j * 10, x - r * 0.54 * Math.sin(a),
          y + r * 0.54 * Math.cos(a), z - 0.017, 0.005, ink);
    }
    const needle = new T.Group();
    needle.position.set(x, y, z - 0.020);
    const pointer = new T.Mesh(p.geometry('box'), p.mat('#ff764c', 'unlit'));
    pointer.position.y = r * 0.31;
    pointer.scale.set(0.004, r * 0.92, 0.003);
    needle.add(pointer);
    cockpit.add(needle);
    needles.push(needle);
    dash.add('disc', style.spoke, x, y, z - 0.024, 0.016, 0.006, 0.016, Math.PI / 2, 0, 0, 'metal');
  }
  parts.needles = needles;
}

export function showCockpit(rig, palette, enabled) {
  const parts = rig.userData;
  if (enabled && !parts.cockpit) {
    const cockpit = new T.Group(), dash = new Batch(palette);
    instruments(palette, dash, cockpit, parts, styles[parts.model]);
    cockpit.add(dash.build());
    parts.chassis.add(cockpit);
    parts.cockpit = cockpit;
  }
  if (parts.cockpit) {
    parts.cockpit.visible = enabled;
    // Doors, console and switches are drawn only for the person sitting there.
    if (parts.kit.has('cockpit') && !parts.interior) {
      parts.interior = new T.Mesh(parts.kit.geometry('cockpit'), parts.parts.body.material);
      parts.interior.receiveShadow = parts.interior.userData.keepsShadow = true;
      parts.cockpit.add(parts.interior);
    }
  }
  showParts(rig);
}
