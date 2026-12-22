import * as T from 'three';
import { CARS as MODELS, validCarColor } from '../../shared/rules.js';
import { Batch } from './primitives.js';
import { buildExterior } from './car-body.js';
import { mountSteeringWheel } from './car-cockpit.js';
export { showCockpit } from './car-cockpit.js';
import { addCarLights, updateCarLights } from './car-lights.js';

export { MODELS };
const chassisBounds = new Map();
const rolloverProfiles = new Map();
const wheelMatrix = new T.Matrix4();
const rubber = '#181d25';
const wheelLayout = {
  sport: [1.27, 1.01, 0.39],
  rally: [1.17, 0.98, 0.41],
  buggy: [1.20, 1.08, 0.48],
  muscle: [1.38, 0.98, 0.41],
  kart: [1.00, 0.97, 0.31],
};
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

// A wheel is one shared vertex-colour mesh. Its knuckle steers about local Y;
// the tyre, tread and spokes roll together about the axle's local X.
function wheelGeometry(p, radius, model) {
  const offroad = model === 'rally' || model === 'buggy';
  const key = 'wheel/' + model;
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
  // Rounded shoulders, inset barrel and open spokes leave the brake rotor
  // visible through the wheel. Revolve the tyre section about local X.
  function turned(profile, colour) {
    const geometry = new T.LatheGeometry(profile.map(([r, x]) => new T.Vector2(r * radius, -x)), 28);
    part(geometry, colour, 0, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2);
    geometry.dispose();
  }
  const bead = offroad ? 0.60 : model === 'kart' ? 0.54 : 0.74;
  turned([[bead, 0.158], [0.88, 0.159], [0.966, 0.139], [1, 0.11],
    [1, -0.11], [0.966, -0.139], [0.88, -0.159], [bead, -0.158]], rubber);
  turned([[bead - 0.055, 0.16], [bead - 0.015, 0.169], [bead, 0.158],
    [bead, -0.158], [bead - 0.055, -0.158]], '#aab3b7');
  ring('#5e6970', 0.084, 0.032, radius * bead * 1.77);
  ring('#303a40', -0.11, 0.062, radius * bead * 1.02);
  const spokes = { sport: 5, rally: 10, muscle: 5, buggy: 6, kart: 3 }[model];
  const split = model === 'sport';
  const finish = model === 'rally' ? '#e8e0ca' : model === 'buggy' ? '#c69f70' : '#c8d2d4';
  for (let i = 0; i < spokes; i++) {
    const angle = (i * Math.PI * 2) / spokes;
    for (const spread of split ? [-0.115, 0.115] : [0]) {
      const a = angle + spread;
      const middle = radius * bead * 0.55;
      part('box', finish, 0.141, Math.cos(a) * middle, Math.sin(a) * middle,
        0.031, radius * bead * 0.82, model === 'muscle' ? 0.076 : 0.034, a + spread, 0, 0);
    }
  }
  ring('#53616a', 0.16, 0.046, radius * 0.43);
  ring('#b5c0c1', 0.187, 0.018, radius * 0.23);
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

function wheels(rig, p, spacing, track, radius, model) {
  const geometry = wheelGeometry(p, radius, model);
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
  updateCarLights(rig, spec);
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
export function makeCar(p, model = 'sport', color = '#ff6830', ghost = false) {
  if (!MODELS.includes(model)) model = 'sport';
  if (!validCarColor(color)) color = '#ff6830';
  const g = new T.Group(),
    b = new Batch(p);
  const rig = new T.Group();
  rig.userData.chassis = g;
  rig.userData.model = model;
  rig.userData.driverEye = V(...driverEyes[model]);
  rig.userData.wheels = [];
  rig.add(g);
  const [spacing, track, radius] = wheelLayout[model];
  wheels(rig, p, spacing, track, radius, model);
  buildExterior(g, p, b, model, color, rig);
  if (!g.userData.exteriorGlass) mountSteeringWheel(rig.userData, p, g, b);
  addCarLights(rig, b, model, ghost);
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
