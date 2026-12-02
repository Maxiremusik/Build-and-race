import * as T from 'three';
import { Batch } from './primitives.js';
import { shell } from './car-body.js';

const styles = {
  sport:  { pad: '#29313b', insert: '#354654', accent: '#75e3ed', rim: '#191d24', spoke: '#83929d' },
  rally:  { pad: '#292c30', insert: '#505861', accent: '#ffb93f', rim: '#292a2d', spoke: '#b0bdc3' },
  muscle: { pad: '#332d2a', insert: '#764934', accent: '#ffe1a2', rim: '#79422b', spoke: '#c0bdaf' },
  buggy:  { pad: '#343c3d', insert: '#566451', accent: '#faad58', rim: '#24282a', spoke: '#848f91' },
  kart:   { pad: '#262a31', insert: '#3e4852', accent: '#ff6951', rim: '#242830', spoke: '#8b9aa2' },
};

const vec = (x, y, z) => new T.Vector3(x, y, z);

function steeringWheel(p, model, style) {
  const wheel = new T.Group(), trim = new Batch(p);
  const classic = model === 'muscle', kart = model === 'kart';
  const radius = classic ? 0.190 : 0.182;
  const rimKey = 'cockpit-wheel/' + model;
  if (!p.geometries.has(rimKey)) {
    // A continuous swept grip leaves room for the driver's hands. The GT
    // wheel has a flat lower chord and the kart a compact oval yoke.
    const points = [];
    for (let i = 0; i < 48; i++) {
      const a = i * Math.PI / 24;
      let y = radius * Math.sin(a);
      if (model === 'sport') y = Math.max(-0.146, y);
      if (kart) y = T.MathUtils.clamp(y, -0.146, 0.146);
      points.push(vec(radius * Math.cos(a), y, 0));
    }
    const curve = new T.CatmullRomCurve3(points, true);
    p.geometries.set(rimKey, new T.TubeGeometry(curve, 64, classic ? 0.015 : 0.022, 10, true));
  }
  // Smooth leather, suede and varnished wood catch light around the grip.
  const finish = rimKey + '/finish';
  if (!p.materials.has(finish)) p.materials.set(finish, new T.MeshStandardMaterial({
    color: style.rim, roughness: classic ? 0.36 : 0.78, metalness: 0.04,
  }));
  wheel.add(new T.Mesh(p.geometry(rimKey), p.materials.get(finish)));
  for (const side of [-1, 1]) {
    trim.beam(style.spoke, vec(side * 0.018, -0.012, 0.005),
      vec(side * radius * 0.95, 0.035, 0), classic ? 0.028 : 0.044, 0.019, 'box', 'metal');
    if (model === 'sport') {
      trim.add('box', style.pad, side * 0.105, 0.012, -0.012, 0.054, 0.037, 0.021, 0, 0, side * 0.22);
      trim.add('box', style.accent, side * 0.105, 0.012, -0.024, 0.023, 0.004, 0.002);
      trim.add('box', style.spoke, side * 0.117, 0.059, 0.044, 0.035, 0.104, 0.011, 0, 0, -0.18 * side);
    }
  }
  trim.beam(style.spoke, vec(0, -0.016, 0.005), vec(0, kart || model === 'sport' ? -0.145 : -radius, 0),
    classic ? 0.025 : 0.035, 0.020, 'box', 'metal');
  if (classic) {
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++)
        trim.add('disc', '#333639', side * (0.075 + i * 0.03), 0.005 + i * 0.008,
          -0.007, 0.012, 0.003, 0.012, Math.PI / 2);
  } else {
    // A narrow wrap on the rim marks the centred position.
    trim.add('disc', style.accent, 0, kart ? 0.146 : radius, 0,
      0.045, 0.019, 0.045, 0, 0, Math.PI / 2);
  }
  const hub = classic ? 0.088 : 0.114;
  trim.add('disc', style.spoke, 0, -0.006, -0.009, hub, 0.037, hub, Math.PI / 2, 0, 0, 'metal');
  trim.add('disc', style.pad, 0, -0.006, -0.028, hub * 0.85, 0.015, hub * 0.85, Math.PI / 2);
  trim.add('box', style.accent, 0, -0.006, -0.037, 0.028, 0.005, 0.003, 0, 0, -0.23);
  wheel.add(trim.build());
  return wheel;
}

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

function cutAt(sections, z) {
  const after = sections.findIndex(section => section[0] > z);
  const a = sections[after - 1], b = sections[after];
  const t = (z - a[0]) / (b[0] - a[0]);
  return { after, section: a.map((value, i) => value + (b[i] - value) * t) };
}

function cabin(p, dash, cockpit, parts, style) {
  const { driverEye: eye, model, chassis } = parts;
  const body = chassis.userData.bodyShell;
  // In first person keep the original nose and rear deck. The hollow centre
  // lets the driver physically lean and look back over either shoulder in XR.
  const bonnet = cutAt(body.sections, 0.80), rear = cutAt(body.sections, -1.03);
  shell(cockpit, p, [bonnet.section, ...body.sections.slice(bonnet.after)], body.color);
  shell(cockpit, p, [...body.sections.slice(0, rear.after), rear.section], body.color);
  const level = eye.y - 0.33, front = eye.z + 0.64;
  shell(cockpit, p, [
    [front, 0.80, 0.50, level, 0.76],
    [front + 0.12, 0.83, 0.48, level + 0.04, 0.77],
    [0.99, 0.78, 0.53, level - 0.05, 0.75],
  ], style.pad, 'paint');
  const classic = model === 'muscle', rally = model === 'rally';
  dash.add('box', '#252a2e', 0, 0.41, -0.11, 1.76, 0.11, 1.92);
  for (const side of [-1, 1]) {
    const seat = side * eye.x, back = eye.z - 0.34;
    dash.add('box', body.color, side * 0.90, level - 0.19, -0.13, 0.12, 0.48, 1.86);
    dash.add('box', style.pad, side * 0.835, level - 0.13, -0.16, 0.065, 0.24, 1.71);
    dash.add('box', style.insert, side * 0.79, level - 0.18, -0.13, 0.088, 0.048, 0.54);
    dash.add('box', style.spoke, side * 0.798, level - 0.075, -0.08, 0.034, 0.024, 0.14);
    dash.add('box', style.pad, seat, 0.54, eye.z - 0.04, 0.48, 0.15, 0.60, -0.06);
    dash.add('box', style.insert, seat, eye.y - 0.40, back, 0.41, 0.54, 0.12, -0.15);
    dash.add('box', style.pad, seat, eye.y - 0.12, back - 0.075, 0.23, 0.17, 0.11, -0.15);
    for (const edge of [-1, 1]) {
      dash.add('box', style.pad, seat + edge * 0.19, eye.y - 0.41, back + 0.04,
        0.08, 0.44, 0.13, -0.15, edge * 0.28);
      if (rally)
        dash.beam('#c85134', vec(seat + edge * 0.109, eye.y - 0.18, back + 0.057),
          vec(seat + edge * 0.072, 0.61, back + 0.12), 0.044, 0.012);
    }
    // The passenger vent and the outboard driver's vent share the fascia.
    const ventX = 0.68 * side;
    dash.add('box', '#181e25', ventX, level - 0.054, front - 0.012, 0.17, 0.078, 0.031);
    for (let i = 0; i < 3; i++)
      dash.add('box', style.spoke, ventX, level - 0.079 + i * 0.023, front - 0.030,
        0.14, 0.007, 0.010, 0.16);
  }
  dash.add('box', style.insert, -0.19, level - 0.047, front - 0.004, 0.72, classic ? 0.077 : 0.018, 0.022);
  dash.add('box', style.pad, 0, 0.51, -0.01, 0.15, 0.20, 1.04);
  dash.beam(style.spoke, vec(0, 0.57, 0.13), vec(0, 0.70, 0.09), 0.023, 0.023, 'pole', 'metal');
  dash.add('disc', classic ? '#dbccad' : style.insert, 0, 0.70, 0.09, 0.051, 0.050, 0.051);
  if (rally) {
    // Bolt-on aluminium switch panel and upright sequential shifter.
    dash.add('box', '#788387', -0.20, level - 0.09, front - 0.022, 0.27, 0.134, 0.030);
    for (let i = 0; i < 4; i++) {
      const x = -0.298 + i * 0.064;
      dash.add('disc', '#272e31', x, level - 0.094, front - 0.041, 0.031, 0.014, 0.031, Math.PI / 2);
      dash.add('pole', i === 3 ? '#dc5b44' : '#ced3cf', x, level - 0.084, front - 0.061,
        0.012, 0.034, 0.012, -0.64);
    }
    dash.add('pole', '#4a5055', 0, 0.765, 0.09, 0.037, 0.14, 0.037);
  } else if (classic) {
    // A polished surround and full-width ribbed insert suit the wood rim.
    for (const dy of [-0.041, 0.041])
      dash.add('box', style.spoke, -0.19, level - 0.047 + dy, front - 0.014, 0.72, 0.006, 0.012);
    for (let i = 0; i < 7; i++)
      dash.add('box', '#4b342b', -0.44 + i * 0.056, level - 0.047, front - 0.017, 0.005, 0.061, 0.006);
  } else {
    dash.add('box', style.accent, -0.19, level - 0.040, front - 0.018, 0.70, 0.004, 0.004, 0, 0, 0, 'unlit');
  }
}

export function mountSteeringWheel(parts, palette, parent, batch) {
  const { driverEye: eye, model, chassis } = parts;
  const mount = new T.Group();
  mount.position.set(eye.x, eye.y - 0.345, eye.z + 0.51);
  mount.rotation.x = -0.24;
  parts.steeringWheel = steeringWheel(palette, model, styles[model]);
  mount.add(parts.steeringWheel);
  parent.add(mount);
  const columnEnd = chassis.userData.exteriorGlass
    ? vec(eye.x, eye.y - 0.42, eye.z + 0.83)
    : vec(eye.x, model === 'kart' ? 0.38 : 0.49, eye.z + 1.14);
  batch.beam('#363d43', mount.position, columnEnd, 0.063, 0.063, 'pole');
}

export function showCockpit(rig, palette, enabled) {
  const parts = rig.userData, chassis = parts.chassis;
  if (enabled && !parts.cockpit) {
    const style = styles[parts.model], eye = parts.driverEye;
    const cockpit = new T.Group(), dash = new Batch(palette);
    if (chassis.userData.exteriorGlass) {
      mountSteeringWheel(parts, palette, cockpit, dash);
      cabin(palette, dash, cockpit, parts, style);
    } else {
      // The open rigs expose the column bracket and instrument supports.
      for (const side of [-1, 1])
        dash.beam(style.spoke, vec(side * 0.19, parts.model === 'kart' ? 0.41 : 0.50, eye.z + 0.82),
          vec(side * 0.15, eye.y - 0.25, eye.z + 0.77), 0.022, 0.022, 'pole', 'metal');
    }
    instruments(palette, dash, cockpit, parts, style);
    cockpit.add(dash.build());
    chassis.add(cockpit);
    parts.cockpit = cockpit;
  }
  if (chassis.userData.exteriorGlass) {
    chassis.userData.exteriorGlass.visible = !enabled;
    chassis.userData.bodyShell.mesh.visible = !enabled;
  }
  if (parts.driverHelmet) parts.driverHelmet.visible = !enabled;
  if (parts.cockpit) parts.cockpit.visible = enabled;
}
