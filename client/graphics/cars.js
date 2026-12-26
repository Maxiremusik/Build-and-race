import * as T from 'three';
import { CARS as MODELS, validCarColor } from '../../shared/rules.js';
import { carKit, carMaterial, ghostMaterials, glassMaterial } from './car-model.js';
export { showCockpit } from './car-cockpit.js';
import { LAMP_MOUNTS, addCarLights, updateCarLights } from './car-lights.js';

export { MODELS };
const outlines = new WeakMap();
const wheelMatrix = new T.Matrix4();
const halfTurn = new T.Matrix4().makeRotationY(Math.PI);
const WHEEL_LAYOUT = {
  sport: [1.27, 1.01, 0.39],
  rally: [1.17, 0.98, 0.41],
  buggy: [1.20, 1.08, 0.48],
  muscle: [1.38, 0.98, 0.41],
  kart: [1.00, 0.97, 0.31],
};
const V = (x, y, z) => new T.Vector3(x, y, z);
// The five bodies share one simulation hull, but their roofs, spoilers and
// roll cages have different silhouettes. Cache the bounds and the exterior
// support vertices in vehicle coordinates, so a rollover never needs a full
// mesh query per frame. Nothing above the roof counts: antennas bend.
function outline(geometry, roof = Infinity) {
  if (outlines.has(geometry)) return outlines.get(geometry);
  const columns = new Map(), bounds = new T.Box3(), { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const vertex = V(position.getX(i), position.getY(i), position.getZ(i));
    if (vertex.y > roof) continue;
    bounds.expandByPoint(vertex);
    const key = Math.round(vertex.x * 25) + ',' + Math.round(vertex.z * 25);
    const column = columns.get(key);
    if (!column) columns.set(key, { top: vertex, bottom: vertex });
    else if (vertex.y > column.top.y) column.top = vertex;
    else if (vertex.y < column.bottom.y) column.bottom = vertex;
  }
  const profile = [];
  for (const { top, bottom } of columns.values()) {
    profile.push(top);
    if (top.y - bottom.y > 0.001) profile.push(bottom);
  }
  const shape = { profile, bounds };
  outlines.set(geometry, shape);
  return shape;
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

function wheels(rig, material, [spacing, track, radius], ghost) {
  const instances = name => {
    const mesh = new T.InstancedMesh(rig.userData.kit.geometry('wheel', true), material, 4);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Covers full steering lock and all supported suspension travel.
    mesh.boundingSphere = new T.Sphere(V(0, radius, 0), Math.hypot(track, spacing) + radius + 0.5);
    rig.userData[name] = mesh;
    rig.add(mesh);
    return mesh;
  };
  instances('tyres').castShadow = !ghost;
  if (!ghost) instances('brakes').visible = false;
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
  const { wheels, tyres, brakes } = rig.userData;
  for (let i = 0; i < wheels.length; i++) {
    const { knuckle, roller } = wheels[i];
    knuckle.updateMatrix();
    roller.updateMatrix();
    tyres.setMatrixAt(i, wheelMatrix.multiplyMatrices(knuckle.matrix, roller.matrix));
    // Discs and calipers steer and travel with the wheel but do not spin.
    if (brakes) brakes.setMatrixAt(i, roller.rotation.y ? wheelMatrix.multiplyMatrices(knuckle.matrix, halfTurn) : knuckle.matrix);
  }
  tyres.instanceMatrix.needsUpdate = true;
  if (brakes) brakes.instanceMatrix.needsUpdate = true;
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
function shadowOnly(p) {
  if (!p.materials.has('car-caster')) p.materials.set('car-caster', new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  return p.materials.get('car-caster');
}

export function makeCar(p, model = 'sport', color = '#ff6830', ghost = false) {
  if (!MODELS.includes(model)) model = 'sport';
  if (!validCarColor(color)) color = '#ff6830';
  const chassis = new T.Group(), rig = new T.Group();
  const layout = WHEEL_LAYOUT[model], kit = carKit(p, model, layout, LAMP_MOUNTS[model]);
  const eye = V(...driverEyes[model]);
  Object.assign(rig.userData, { chassis, model, color, kit, layout, driverEye: eye, wheels: [], parts: {}, ghost, near: null });
  rig.add(chassis);
  const ghosts = ghost && ghostMaterials(p), material = ghost ? ghosts.skin : carMaterial(p, color);
  const add = (name, look) => {
    const mesh = rig.userData.parts[name] = new T.Mesh(kit.geometry(name, true), look);
    mesh.userData.keepsShadow = true;
    mesh.receiveShadow = !ghost && name !== 'glass';
    chassis.add(mesh);
    return mesh;
  };
  add('body', material);
  if (ghost) {
    const mask = add('mask', ghosts.depth);
    mask.renderOrder = -1;
    mask.receiveShadow = false;
  } else {
    add('driver', material);
    // The close model only shades. Its lighter twin throws the shadow.
    add('caster', shadowOnly(p)).castShadow = true;
    if (model !== 'buggy' && model !== 'kart') {
      chassis.userData.exteriorGlass = add('glass', glassMaterial(p));
      chassis.userData.exteriorGlass.renderOrder = 1;
    }
    const mount = new T.Group();
    mount.position.set(eye.x, eye.y - 0.345, eye.z + 0.51);
    mount.rotation.x = -0.24;
    rig.userData.steeringWheel = add('steer', material);
    mount.add(rig.userData.steeringWheel);
    chassis.add(mount);
    addCarLights(rig, add('tail', null), p, model);
  }
  wheels(rig, material, layout, ghost);
  for (const name of ['tyres', 'brakes']) if (rig.userData[name]) {
    rig.userData[name].receiveShadow = !ghost;
    rig.userData[name].userData.keepsShadow = true;
  }
  detailCar(rig, false);
  return rig;
}

// Picks the close or the light set of meshes, and takes over the finished
// model once its file is there.
export function detailCar(rig, near) {
  const { kit, parts, tyres, brakes, version } = rig.userData;
  if (rig.userData.near === near && version === kit.version) return;
  rig.userData.near = near;
  rig.userData.version = kit.version;
  const ready = kit.version > 0;
  parts.body.geometry = kit.geometry('body', !near);
  tyres.geometry = kit.geometry('wheel', !near);
  if (parts.mask) {
    parts.mask.geometry = parts.body.geometry;
    measure(rig);
    return;
  }
  parts.driver.geometry = kit.geometry('driver', !near);
  parts.tail.geometry = kit.geometry('tail', !near);
  if (parts.glass) parts.glass.geometry = kit.geometry('glass', !near);
  parts.caster.geometry = kit.geometry('body', true);
  parts.steer.geometry = ready ? kit.geometry('steer') : kit.geometry('driver', true);
  brakes.geometry = ready ? kit.geometry('brake') : tyres.geometry;
  measure(rig);
  showParts(rig);
}

// Outline of everything that can touch the ground or surround a camera. The
// light body has no antenna, so it tells how high the roof is.
function measure(rig) {
  const { kit, parts } = rig.userData, roof = outline(kit.geometry('body', true)).bounds.max.y + .02;
  const outlines = [outline(parts.body.geometry, roof)];
  if (!parts.mask) for (const mesh of [parts.driver, parts.glass, parts.tail]) if (mesh) outlines.push(outline(mesh.geometry));
  rig.userData.rolloverProfile = outlines.flatMap(({ profile }) => profile);
  rig.userData.chassisBounds = outlines.reduce((box, { bounds }) => box.union(bounds), new T.Box3());
}

export function showParts(rig) {
  const { parts, brakes, near, version, cockpit } = rig.userData, inside = Boolean(cockpit?.visible);
  brakes.visible = near && version > 0;
  parts.steer.visible = version > 0 && (near || inside);
  parts.driver.visible = !inside;
  if (parts.glass) parts.glass.visible = !inside;
}
