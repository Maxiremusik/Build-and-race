import * as T from 'three';
import { Batch } from './primitives.js';

export const MODELS = ['sport', 'rally', 'buggy', 'muscle', 'kart'];
const chassisBounds = new Map();
const rolloverProfiles = new Map();
const wheelMatrix = new T.Matrix4();
const ink = '#19232c',
  rubber = '#181d25',
  rim = '#a9bac1',
  white = '#fff1cd',
  glass = '#263d49';
const V = (x, y, z) => new T.Vector3(x, y, z);
// The five bodies share one simulation hull, but their roofs, spoilers and
// roll cages have different silhouettes. Cache exterior support vertices in
// vehicle coordinates so a rollover never needs a full mesh query per frame.
function rolloverProfile(group) {
  const columns = new Map();
  const matrix = new T.Matrix4(), vertex = V(0, 0, 0);
  group.updateWorldMatrix(true, true);
  group.traverse(part => {
    if (!part.isMesh) return;
    const positions = part.geometry.getAttribute('position');
    for (let instance = 0; instance < (part.isInstancedMesh ? part.count : 1); instance++) {
      if (part.isInstancedMesh) {
        part.getMatrixAt(instance, matrix);
        matrix.premultiply(part.matrixWorld);
      } else matrix.copy(part.matrixWorld);
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(matrix);
        const key = Math.round(vertex.x * 50) + ',' + Math.round(vertex.z * 50);
        const column = columns.get(key);
        if (!column) columns.set(key, { top: vertex.clone(), bottom: vertex.clone() });
        else if (vertex.y > column.top.y) column.top.copy(vertex);
        else if (vertex.y < column.bottom.y) column.bottom.copy(vertex);
      }
    }
  });
  const points = [];
  for (const { top, bottom } of columns.values()) {
    points.push(top);
    if (top.y - bottom.y > 0.001) points.push(bottom);
  }
  return points;
}
// Metres in vehicle space. The kart driver's visor and the buggy's central seat
// put the eyes in different places from the left-hand-drive enclosed cabins.
const driverEyes = {
  sport: [0.28, 1.20, -0.15],
  rally: [0.29, 1.38, -0.13],
  muscle: [0.32, 1.32, -0.09],
  buggy: [0, 1.32, -0.30],
  kart: [0, 1.035, 0.025],
};

// Cross sections are [distance along chassis, half-width, sill, shoulder, roof half-width].
function shell(group, p, sections, color, kind = 'metal') {
  const vertices = [],
    faces = [];
  const edges = 8;
  sections.forEach(([z, w, low, high, top], i) => {
    const bevel = Math.min(0.108, (high - low) * 0.25);
    // Rolled lower seam and a chamfered shoulder catch the directional light.
    vertices.push(
      -w * 0.89,
      low,
      z,
      w * 0.89,
      low,
      z,
      w,
      low + bevel,
      z,
      w,
      high - bevel,
      z,
      top * 0.94,
      high,
      z,
      -top * 0.94,
      high,
      z,
      -w,
      high - bevel,
      z,
      -w,
      low + bevel,
      z,
    );
    if (i)
      for (let j = 0; j < edges; j++) {
        const a = (i - 1) * edges + j,
          b = (i - 1) * edges + ((j + 1) % edges),
          c = i * edges + ((j + 1) % edges),
          d = i * edges + j;
        faces.push(a, b, c, a, c, d);
      }
  });
  const n = edges * (sections.length - 1);
  for (let j = 1; j < edges - 1; j++)
    faces.push(0, j + 1, j, n, n + j, n + j + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, p.mat(color, kind));
  mesh.userData.ownsGeo = true;
  if (kind === 'glass') group.userData.exteriorGlass = mesh;
  if (kind === 'metal' && !group.userData.bodyShell)
    group.userData.bodyShell = { mesh, sections, color };
  group.add(mesh);
}

function cockpitBodySection(sections, z) {
  const after = sections.findIndex(section => section[0] > z);
  const a = sections[after - 1], b = sections[after];
  const t = (z - a[0]) / (b[0] - a[0]);
  return { after, section: a.map((value, i) => value + (b[i] - value) * t) };
}

export function showCockpit(rig, palette, enabled) {
  const parts = rig.userData, cabin = parts.chassis;
  if (enabled && !parts.cockpit) {
    const eye = parts.driverEye;
    const trim = new Batch(palette);
    const wheelMount = new T.Group();
    wheelMount.position.set(eye.x, eye.y - 0.345, eye.z + 0.51);
    wheelMount.rotation.x = -0.24;
    const wheel = new T.Group();
    const key = 'steering-wheel-rim';
    if (!palette.geometries.has(key))
      palette.geometries.set(key, new T.TorusGeometry(0.182, 0.023, 8, 40));
    wheel.add(new T.Mesh(palette.geometry(key), palette.mat('#242a30')));
    for (const spoke of [-1, 1])
      trim.beam('#4b5156', V(spoke * 0.035, -0.018, 0), V(spoke * 0.17, 0.038, 0), 0.036, 0.032);
    trim.beam('#464c51', V(0, -0.026, 0), V(0, -0.17, 0), 0.039, 0.032);
    trim.add('box', '#252b30', 0, -0.006, -0.012, 0.12, 0.095, 0.051);
    trim.add('box', '#ffae54', 0, 0.182, -0.002, 0.022, 0.043, 0.049);
    wheel.add(trim.build());
    wheelMount.add(wheel);
    const cockpit = new T.Group();
    if (cabin.userData.exteriorGlass) {
      // Keep both ends of the original shell. The open cabin between them
      // allows a driver to lean and see the rear deck over either shoulder.
      const body = cabin.userData.bodyShell;
      const bonnet = cockpitBodySection(body.sections, 0.80);
      const rear = cockpitBodySection(body.sections, -1.03);
      shell(cockpit, palette, [bonnet.section, ...body.sections.slice(bonnet.after)], body.color);
      shell(cockpit, palette, [...body.sections.slice(0, rear.after), rear.section], body.color);
      // A shrouded instrument binnacle opens towards the seat, with the
      // top of the dashboard tapering into the base of the windscreen.
      const level = eye.y - 0.33;
      shell(cockpit, palette, [
        [eye.z + 0.64, 0.80, 0.43, level - 0.017, 0.77],
        [0.67, 0.82, 0.46, level + 0.055, 0.77],
        [1.01, 0.77, 0.54, level - 0.06, 0.75],
      ], '#303a41', 'paint');
      const dash = new Batch(palette);
      dash.add('box', '#252d34', 0, 0.42, -0.15, 1.76, 0.11, 1.90);
      for (const side of [-1, 1]) {
        dash.add('box', body.color, side * 0.90, level - 0.24, -0.15, 0.12, 0.47, 1.80);
        dash.add('box', '#29343a', side * 0.84, level - 0.13, -0.16, 0.055, 0.21, 1.56);
        dash.add('box', '#414d54', side * 0.79, level - 0.20, -0.12, 0.09, 0.055, 0.47);
        dash.add('box', '#292f35', side * eye.x, 0.53, eye.z - 0.11, 0.50, 0.19, 0.59);
        dash.add('box', '#292f35', side * eye.x, eye.y - 0.39, eye.z - 0.38,
          0.48, 0.58, 0.11, -0.15);
        dash.add('box', '#39434b', side * eye.x, eye.y - 0.12, eye.z - 0.43,
          0.26, 0.20, 0.115, -0.15);
      }
      dash.add('box', '#202a32', 0, level - 0.26, 0.16, 1.56, 0.15, 1.08);
      for (const side of [-1, 1])
        dash.add('box', '#29343a', side * 0.77, level - 0.16, 0.22, 0.1, 0.23, 0.85);
      const clusterZ = eye.z + 0.643;
      dash.add('box', '#172029', eye.x, level + 0.056, clusterZ + 0.053, 0.38, 0.128, 0.11);
      dash.add('box', '#38444c', eye.x, level + 0.122, clusterZ + 0.042, 0.40, 0.019, 0.1);
      for (const side of [-1, 1]) {
        const cx = eye.x + side * 0.087, cy = level + 0.06;
        dash.add('disc', '#435661', cx, cy, clusterZ - 0.014, 0.104, 0.016, 0.104, Math.PI / 2);
        dash.add('disc', '#19242c', cx, cy, clusterZ - 0.024, 0.092, 0.007, 0.092, Math.PI / 2);
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.67;
          dash.add('box', i >= 2 ? '#ee995e' : '#c6d2d2', cx + 0.038 * Math.sin(a),
            cy + 0.038 * Math.cos(a), clusterZ - 0.030, 0.004, 0.009, 0.004, 0, 0, -a, 'unlit');
        }
        const needle = new T.Group();
        needle.position.set(cx, cy, clusterZ - 0.033);
        const indicator = new T.Mesh(palette.geometry('box'), palette.mat('#ffbb69', 'unlit'));
        indicator.scale.set(0.004, 0.041, 0.004);
        indicator.position.y = 0.017;
        needle.add(indicator);
        cockpit.add(needle);
        (parts.needles ??= []).push(needle);
      }
      cockpit.add(dash.build());
    }
    cockpit.add(wheelMount);
    cabin.add(cockpit);
    parts.cockpit = cockpit;
    parts.steeringWheel = wheel;
  }
  if (cabin.userData.exteriorGlass) {
    cabin.userData.exteriorGlass.visible = !enabled;
    cabin.userData.bodyShell.mesh.visible = !enabled;
  }
  if (parts.driverHelmet) parts.driverHelmet.visible = !enabled;
  if (parts.cockpit) parts.cockpit.visible = enabled;
}
// A wheel is one shared vertex-colour mesh. Its knuckle steers about local Y;
// the tyre, tread and spokes roll together about the axle's local X.
function wheelGeometry(p, radius, offroad) {
  const key = 'wheel/' + radius + '/' + Boolean(offroad);
  if (p.geometries.has(key)) return p.geometries.get(key);
  const points = [],
    normals = [],
    colors = [];
  const normalMatrix = new T.Matrix3();
  const vec = V(0, 0, 0);
  function part(shape, color, x, y, z, width, height, depth, rx, ry, rz) {
    const geometry = p.geometry(shape);
    const matrix = p.transform(x, y, z, width, height, depth, rx, ry, rz);
    normalMatrix.getNormalMatrix(matrix);
    const tint = new T.Color(color);
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const index = geometry.index;
    for (let i = 0, n = index?.count ?? position.count; i < n; i++) {
      const vertex = index ? index.getX(i) : i;
      vec.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
      points.push(vec.x, vec.y, vec.z);
      vec.fromBufferAttribute(normal, vertex).applyNormalMatrix(normalMatrix);
      normals.push(vec.x, vec.y, vec.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  function ring(color, x, width, diameter) {
    part('disc', color, x, 0, 0, diameter, width, diameter, 0, 0, Math.PI / 2);
  }
  ring(rubber, 0, 0.3, 2 * radius);
  ring('#30383c', 0.135, 0.07, radius * 1.89);
  ring(rim, 0.171, 0.045, radius * 1.5);
  ring('#22292c', 0.196, 0.018, radius * 1.32);
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    for (const spread of [-0.14, 0.14]) {
      const a = angle + spread;
      part(
        'box',
        '#c7cdd0',
        0.21,
        Math.cos(a) * radius * 0.37,
        Math.sin(a) * radius * 0.37,
        0.034,
        radius * 0.51,
        0.041,
        a,
        0,
        0,
      );
    }
  }
  ring('#929b9e', 0.229, 0.061, radius * 0.34);
  if (offroad) {
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      part(
        'box',
        '#303339',
        0,
        Math.cos(a) * radius * 0.945,
        Math.sin(a) * radius * 0.945,
        0.31,
        0.055,
        0.09,
        a,
        i % 2 ? -0.2 : 0.2,
        0,
      );
    }
    // The rolling radius includes the tread blocks. Their corners used to
    // extend through the road by a centimetre even on a level landing.
    let outerRadius = radius;
    for (let i = 0; i < points.length; i += 3)
      outerRadius = Math.max(outerRadius, Math.hypot(points[i + 1], points[i + 2]));
    for (let i = 0; i < points.length; i += 3) {
      points[i + 1] *= radius / outerRadius;
      points[i + 2] *= radius / outerRadius;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  p.geometries.set(key, geometry);
  return geometry;
}

function wheels(rig, b, spacing, track, radius, offroad, fender) {
  const p = b.p;
  const geometry = wheelGeometry(p, radius, offroad);
  if (!p.materials.has('tyre-and-alloy')) {
    p.materials.set(
      'tyre-and-alloy',
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.68,
        metalness: 0.19,
      }),
    );
  }
  const tyres = new T.InstancedMesh(geometry, p.materials.get('tyre-and-alloy'), 4);
  tyres.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Covers full steering lock and all supported suspension travel.
  tyres.boundingSphere = new T.Sphere(V(0, radius, 0), Math.hypot(track, spacing) + radius + 0.5);
  rig.userData.tyres = tyres;
  rig.add(tyres);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = side * track,
        z = end * spacing;
      if (fender) {
        for (let i = 0; i < 7; i++) {
          const a = (i - 3) * 0.38;
          b.add(
            'box',
            fender,
            x - side * 0.07,
            radius + Math.cos(a) * (radius + 0.047),
            z + Math.sin(a) * (radius + 0.047),
            0.3,
            0.082,
            0.2,
            a,
            0,
            0,
            'metal',
          );
        }
      }
      const knuckle = new T.Group(),
        roller = new T.Group();
      if (side < 0) roller.rotation.y = Math.PI;
      knuckle.name =
        (end === 1 ? 'front' : 'rear') + (side < 0 ? '-right' : '-left');
      knuckle.position.set(x, radius, z);
      knuckle.add(roller);
      rig.add(knuckle);
      rig.userData.wheels.push({ knuckle, roller, radius, front: end > 0 });
    }
  }
  rig.userData.wheelbase = 2 * spacing;
  syncWheelInstances(rig);
}

// Four moving wheels share one stereo draw per eye. Each individual matrix
// still carries the knuckle's steering/suspension and the tyre's rolling axle.
export function syncWheelInstances(rig) {
  const { wheels, tyres } = rig.userData;
  for (let i = 0; i < wheels.length; i++) {
    const { knuckle, roller } = wheels[i];
    knuckle.updateMatrix();
    roller.updateMatrix();
    tyres.setMatrixAt(i, wheelMatrix.multiplyMatrices(knuckle.matrix, roller.matrix));
  }
  tyres.instanceMatrix.needsUpdate = true;
}

// Ackermann steering keeps both front tyres tangent to their individual turning circles.
export function animateCar(rig, spec) {
  const { chassis, wheels, wheelbase } = rig.userData;
  chassis.position.y = spec.spring || 0;
  // The vehicle root already carries the physical slope and landing attitude.
  chassis.rotation.x = 0;
  const angle = spec.steerAngle || 0;
  if (rig.userData.steeringWheel) rig.userData.steeringWheel.rotation.z = -angle * 3.2;
  if (rig.userData.needles && rig.userData.cockpit.visible) {
    const kph = Math.abs(spec.speed || 0) * 3.6;
    rig.userData.needles[0].rotation.z = -2.04 + Math.min(kph / 220, 1) * 4.08;
    const yaw = spec.yaw || 0;
    const sideways = (spec.vx || 0) * Math.cos(yaw) - (spec.vz || 0) * Math.sin(yaw);
    const slip = Math.atan2(sideways, Math.max(2, Math.abs(spec.speed || 0)));
    rig.userData.needles[1].rotation.z = Math.max(-2.04, Math.min(2.04, slip * 4));
  }
  const curvature = Math.tan(angle) / wheelbase;
  for (const { knuckle, roller, radius, front } of wheels) {
    if (front) {
      knuckle.rotation.y = Math.atan(
        (wheelbase * curvature) / (1 - knuckle.position.x * curvature),
      );
    }
    roller.rotation.x = ((spec.wheelTravel || 0) / radius) % (Math.PI * 2);
  }
  syncWheelInstances(rig);
}
function wing(b, z, y, width, color) {
  for (const s of [-1, 1]) {
    b.add('box', ink, s * 0.63, y - 0.18, z, 0.065, 0.36, 0.25, 0.24);
    b.add('box', color, s * width * 0.5, y + 0.005, z, 0.055, 0.19, 0.4);
  }
  b.add('box', ink, 0, y, z, width, 0.09, 0.37, 0.06);
}
function lights(b, w, front, rear, y, round = false) {
  for (const s of [-1, 1]) {
    if (round) {
      for (const o of [-0.12, 0.12])
        b.add(
          'disc',
          white,
          s * w + o,
          y,
          front,
          0.18,
          0.06,
          0.18,
          Math.PI / 2,
          0,
          0,
          'unlit',
        );
    } else {
      b.add('box', ink, s * w, y, front, 0.53, 0.15, 0.09);
      b.add(
        'box',
        white,
        s * w,
        y + 0.015,
        front + 0.045,
        0.45,
        0.066,
        0.04,
        0,
        0,
        0.04 * s,
        'unlit',
      );
    }
    b.add('box', '#77181e', s * w, y, rear, 0.52, 0.16, 0.09);
    b.add(
      'box',
      '#ff4436',
      s * w,
      y + 0.02,
      rear - 0.074,
      0.45,
      0.065,
      0.02,
      0,
      0,
      0,
      'unlit',
    );
  }
}
function cage(b, base, top, length, color) {
  for (const s of [-1, 1]) {
    const rear = V(s * 0.66, base, -length),
      roof1 = V(s * 0.59, top, -0.47 * length),
      roof2 = V(s * 0.55, top, 0.35 * length),
      front = V(s * 0.65, base, length);
    b.beam(color, rear, roof1, 0.085, 0.085, 'pole');
    b.beam(color, roof1, roof2, 0.085, 0.085, 'pole');
    b.beam(color, roof2, front, 0.085, 0.085, 'pole');
    b.beam(color, rear, roof2, 0.047, 0.047, 'pole');
  }
  b.beam(
    color,
    V(-0.59, top, -0.47 * length),
    V(0.59, top, -0.47 * length),
    0.08,
    0.08,
    'pole',
  );
}
export function makeCar(p, model = 'sport', color = '#ff6830', ghost = false) {
  if (!MODELS.includes(model)) model = 'sport';
  color = /^#[a-f0-9]{6}$/i.test(color) ? color : '#ff6830';
  const g = new T.Group(),
    b = new Batch(p);
  const rig = new T.Group();
  rig.userData.chassis = g;
  rig.userData.driverEye = V(...driverEyes[model]);
  rig.userData.wheels = [];
  rig.add(g);
  b.add('box', ink, 0, 0.34, 0, 1.78, 0.24, 3.1);
  if (model === 'sport') {
    wheels(rig, b, 1.27, 1.01, 0.39, false, color);
    shell(
      g,
      p,
      [
        [-2.13, 0.85, 0.35, 0.67, 0.94],
        [-1.7, 1.02, 0.34, 0.96, 1.02],
        [-0.7, 1.05, 0.33, 0.91, 0.91],
        [0.68, 0.99, 0.32, 0.79, 0.92],
        [1.62, 1.03, 0.3, 0.7, 0.93],
        [2.14, 0.85, 0.31, 0.56, 0.81],
      ],
      color,
    );
    shell(
      g,
      p,
      [
        [-1.33, 0.82, 0.79, 0.88, 0.8],
        [-0.69, 0.81, 0.84, 1.39, 0.66],
        [0.13, 0.79, 0.82, 1.41, 0.64],
        [1.03, 0.8, 0.72, 0.78, 0.78],
      ],
      glass,
      'glass',
    );
    b.add('box', color, 0, 1.406, -0.28, 1.29, 0.07, 0.8, -0.015);
    for (const s of [-1, 1]) {
      b.beam(
        color,
        V(s * 0.66, 1.406, 0.14),
        V(s * 0.81, 0.78, 1.02),
        0.055,
        0.07,
      );
      b.beam(
        color,
        V(s * 0.67, 1.4, -0.66),
        V(s * 0.86, 0.86, -1.39),
        0.09,
        0.08,
      );
      b.add('box', ink, s * 1.033, 0.55, -0.28, 0.035, 0.21, 0.65, -0.08);
      b.add('box', color, s * 1.05, 0.37, 0, 0.1, 0.115, 2.12);
      b.add('box', color, s * 1.0, 0.98, 0.44, 0.25, 0.105, 0.21);
      b.add('box', ink, s * 0.42, 0.85, -1.57, 0.33, 0.035, 0.39);
      b.add('box', '#292b2d', s * 0.35, 0.718, 1.48, 0.16, 0.025, 0.45, 0.12);
    }
    // Split rear valance, cooling grilles and a recessed plate distinguish the silhouette from the rally hatch.
    b.add('box', ink, 0, 0.575, -2.137, 1.54, 0.185, 0.035);
    b.add('box', '#d6d5c6', 0, 0.525, -2.158, 0.34, 0.092, 0.016);
    b.add('box', ink, 0, 0.394, -2.086, 0.99, 0.12, 0.11);
    for (const side of [-1, 1]) {
      b.add(
        'disc',
        '#a8a9a3',
        side * 0.65,
        0.345,
        -2.1,
        0.19,
        0.15,
        0.19,
        Math.PI / 2,
        0,
        0,
        'metal',
      );
      b.add(
        'disc',
        ink,
        side * 0.65,
        0.345,
        -2.19,
        0.135,
        0.02,
        0.135,
        Math.PI / 2,
      );
      b.add('box', ink, side * 0.76, 0.43, 2.108, 0.31, 0.095, 0.075);
      for (let j = 0; j < 3; j++)
        b.add(
          'box',
          '#a19ba0',
          side * 0.76,
          0.4 + j * 0.026,
          2.15,
          0.26,
          0.008,
          0.012,
        );
      b.add('box', ink, side * 0.98, 0.82, -0.38, 0.034, 0.04, 0.21, 0, 0, 0);
      b.beam(
        '#3f525b',
        V(side * 0.74, 1.03, 0.65),
        V(side * 0.78, 0.86, 0.91),
        0.019,
        0.023,
      );
    }
    lights(b, 0.61, 2.1, -2.11, 0.54);
    wing(b, -1.98, 1.06, 2.09, ink);
    b.add('box', ink, 0, 0.29, 2.04, 1.96, 0.09, 0.28);
    b.add('box', ink, 0, 0.47, 2.145, 0.71, 0.16, 0.03);
    for (const x of [-0.46, -0.23, 0, 0.23, 0.46])
      b.add('box', ink, x, 0.27, -2.04, 0.06, 0.23, 0.36, -0.1);
  } else if (model === 'rally' || model === 'muscle') {
    const rally = model === 'rally',
      rear = rally ? -1.85 : -2.17,
      front = rally ? 1.85 : 2.19;
    wheels(rig, b, rally ? 1.17 : 1.38, 0.98, 0.41, rally, rally ? ink : color);
    shell(
      g,
      p,
      [
        [rear, 0.94, 0.39, 0.86, 0.91],
        [rear + 0.39, 1.01, 0.36, 1.02, 0.97],
        [0.71, 1.0, 0.35, 0.94, 0.93],
        [front - 0.25, 0.98, 0.36, 0.9, 0.91],
        [front, 0.89, 0.39, 0.78, 0.88],
      ],
      color,
    );
    shell(
      g,
      p,
      [
        [rally ? -1.56 : -1.41, 0.89, 0.85, 0.98, 0.86],
        [-0.92, 0.87, 0.9, rally ? 1.65 : 1.39, 0.71],
        [0.14, 0.84, 0.89, rally ? 1.62 : 1.42, 0.67],
        [0.91, 0.85, 0.86, 0.94, 0.82],
      ],
      glass,
      'glass',
    );
    b.add(
      'box',
      rally ? white : color,
      0,
      rally ? 1.65 : 1.435,
      -0.39,
      1.43,
      0.07,
      1.09,
      0.024,
    );
    for (const s of [-1, 1]) {
      b.add(
        'box',
        color,
        s * 0.81,
        1.18,
        -0.38,
        0.075,
        rally ? 0.78 : 0.53,
        0.085,
        0,
        0,
        -0.17 * s,
      );
      b.add('box', ink, s * 0.89, 0.95, 0.46, 0.21, 0.12, 0.23);
      b.add(
        'box',
        rally ? white : ink,
        s * 0.995,
        0.67,
        -0.08,
        0.045,
        0.25,
        rally ? 1.39 : 2.03,
      );
      b.add('box', ink, s * 0.62, 0.32, rear, 0.2, 0.17, 0.22);
      b.add(
        'box',
        rally ? '#28303a' : white,
        s * 0.25,
        0.935,
        1.3,
        0.19,
        0.03,
        0.7,
        0.02,
      );
    }
    lights(b, 0.63, front, rear, 0.71, true);
    b.add('box', ink, 0, 0.7, front + 0.016, 0.55, 0.16, 0.06);
    if (rally) {
      wing(b, -1.6, 1.26, 1.9, color);
      for (const x of [-0.48, -0.16, 0.16, 0.48])
        b.add(
          'disc',
          white,
          x,
          0.93,
          front + 0.09,
          0.25,
          0.1,
          0.25,
          Math.PI / 2,
          0,
          0,
          'unlit',
        );
      b.add('box', ink, 0, 1.74, -0.3, 0.49, 0.13, 0.35);
    } else {
      b.add('box', ink, 0, 1.04, 1.21, 0.58, 0.2, 0.73, -0.06);
      b.add(
        'box',
        '#a3a7a4',
        0,
        0.47,
        front + 0.032,
        1.86,
        0.115,
        0.14,
        0,
        0,
        0,
        'metal',
      );
      b.add('box', ink, 0, 0.92, rear + 0.12, 1.93, 0.11, 0.23);
    }
  } else {
    const buggy = model === 'buggy';
    wheels(
      rig,
      b,
      buggy ? 1.2 : 1.0,
      buggy ? 1.08 : 0.97,
      buggy ? 0.48 : 0.31,
      buggy,
    );
    shell(
      g,
      p,
      [
        [-1.55, 0.64, 0.38, 0.72, 0.56],
        [-0.8, 0.82, 0.34, buggy ? 0.83 : 0.59, 0.68],
        [0.55, 0.75, 0.29, 0.55, 0.64],
        [1.56, 0.52, 0.28, buggy ? 0.66 : 0.42, 0.43],
      ],
      color,
    );
    b.add('box', ink, 0, buggy ? 0.67 : 0.47, -0.36, 0.66, 0.43, 0.64, -0.23);
    for (const s of [-1, 1]) {
      b.beam(
        '#b9c2be',
        V(s * 0.51, 0.53, -0.96),
        V(s * 1.07, 0.45, -1.2),
        0.085,
        0.085,
        'pole',
      );
      b.beam(
        '#b9c2be',
        V(s * 0.46, 0.46, 0.87),
        V(s * 1.06, 0.39, 1.15),
        0.085,
        0.085,
        'pole',
      );
      b.add('box', color, s * 0.82, 0.46, 0, 0.25, 0.29, 0.93);
    }
    if (buggy) {
      cage(b, 0.67, 1.69, 1.08, '#e8c78c');
      b.add('box', color, 0, 1.7, -0.1, 1.27, 0.09, 1.08, -0.08);
      b.add('disc', rubber, 0, 1.01, -1.19, 0.74, 0.28, 0.74, 0.3);
      lights(b, 0.39, 1.55, -1.54, 0.59, true);
    } else {
      b.add('box', color, 0, 0.39, 1.46, 1.65, 0.165, 0.28);
      b.add('box', color, 0, 0.45, -1.39, 1.73, 0.17, 0.22);
      b.add('pole', '#66575d', 0, 0.7, 0.32, 0.2, 0.1, 0.2, 0.4);
      const helmet = new Batch(p);
      helmet.add('rock', white, 0, 1.013, -0.27, 0.45, 0.48, 0.46);
      helmet.add('box', glass, 0, 1.055, -0.068, 0.34, 0.13, 0.07);
      rig.userData.driverHelmet = helmet.build();
      g.add(rig.userData.driverHelmet);
      b.add('box', ink, 0.57, 0.73, -0.92, 0.46, 0.48, 0.52);
      for (let i = 0; i < 5; i++)
        b.add(
          'box',
          '#899296',
          0.57,
          0.77 + i * 0.045,
          -0.92,
          0.47,
          0.017,
          0.54,
        );
    }
  }
  g.add(b.build());
  if (!chassisBounds.has(model))
    chassisBounds.set(model, new T.Box3().setFromObject(g, true));
  rig.userData.chassisBounds = chassisBounds.get(model);
  if (!rolloverProfiles.has(model)) rolloverProfiles.set(model, rolloverProfile(g));
  rig.userData.rolloverProfile = rolloverProfiles.get(model);
  if (ghost)
    rig.traverse((o) => {
      if (!o.material) return;
      if (o.isInstancedMesh) o.instanceColor = null;
      o.material = new T.MeshBasicMaterial({
        color: '#54e3e1',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      o.userData.ownsMat = true;
    });
  return rig;
}

// The far car is a single colored mesh so distant opponents cost one draw call.
export function makeFarCar(p, model, bodyColor, ghost) {
  const points = [],
    colors = [],
    matrix = new T.Matrix4(),
    vert = new T.Vector3();
  function primitive(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const g = p.geometry(shape),
      attr = g.getAttribute('position'),
      indices = g.index,
      m = p.transform(x, y, z, w, h, d, rx, ry, rz),
      tint = new T.Color(color);
    matrix.copy(m);
    for (let i = 0, n = indices?.count ?? attr.count; i < n; i++) {
      vert
        .fromBufferAttribute(attr, indices ? indices.getX(i) : i)
        .applyMatrix4(matrix);
      points.push(vert.x, vert.y, vert.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const c = /^#[a-f0-9]{6}$/i.test(bodyColor) ? bodyColor : '#ff6830',
    short = model === 'kart' || model === 'buggy';
  primitive('box', c, 0, 0.52, 0, 1.9, 0.52, short ? 3.1 : 3.98);
  primitive(
    'box',
    '#293745',
    0,
    1.02,
    -0.3,
    1.4,
    model === 'kart' ? 0.26 : 0.54,
    short ? 0.86 : 1.64,
  );
  for (const s of [-1, 1])
    for (const end of [-1, 1])
      primitive(
        'disc',
        rubber,
        s * 0.99,
        0.38,
        end * (short ? 1.03 : 1.22),
        0.72,
        0.31,
        0.72,
        0,
        0,
        Math.PI / 2,
      );
  for (const s of [-1, 1])
    primitive(
      'box',
      '#fa6750',
      s * 0.58,
      0.57,
      short ? -1.57 : -2,
      0.43,
      0.09,
      0.06,
    );
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: ghost,
      opacity: ghost ? 0.28 : 1,
      depthWrite: !ghost,
    }),
  );
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  return mesh;
}
