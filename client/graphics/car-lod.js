import * as T from 'three';
import { CAR_BODIES, CAR_CANOPIES } from './car-body.js';
import { LAMP_MOUNTS, brakeLightsOn } from './car-lights.js';

// Bake the body stations, major trim and wheels into one distant silhouette.
// Reuse the close model's wheel positions and omit fine trim and wheel arches.
export function makeFarCar(palette, rig, ghost) {
  const { model, chassis, wheels } = rig.userData;
  const paint = chassis.userData.bodyShell.color;
  const positions = [], colors = [], vertex = new T.Vector3(), tint = new T.Color();
  function emit(x, y, z) {
    positions.push(x, y, z);
    colors.push(tint.r, tint.g, tint.b);
  }
  function part(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const geometry = palette.geometry(shape);
    const position = geometry.attributes.position;
    const matrix = palette.transform(x, y, z, w, h, d, rx, ry, rz);
    tint.set(color);
    for (let i = 0; i < (geometry.index?.count ?? position.count); i++) {
      vertex.fromBufferAttribute(position, geometry.index ? geometry.index.getX(i) : i).applyMatrix4(matrix);
      emit(vertex.x, vertex.y, vertex.z);
    }
  }
  function hull(sections, color) {
    tint.set(color);
    let previous;
    for (const [z, width, sill, shoulder, top] of sections) {
      const crease = Math.max(sill, shoulder - 0.08);
      const ring = [[width, sill, z], [width, crease, z], [top, shoulder, z],
        [-top, shoulder, z], [-width, crease, z], [-width, sill, z]];
      if (previous) {
        for (let j = 0; j < ring.length; j++) {
          const k = (j + 1) % ring.length;
          for (const pt of [previous[j], previous[k], ring[k], previous[j], ring[k], ring[j]]) emit(...pt);
        }
      }
      // Cap only the first and last station.
      if (!previous || z === sections.at(-1)[0]) {
        for (let j = 1; j < ring.length - 1; j++) {
          emit(...ring[0]);
          emit(...ring[previous ? j : j + 1]);
          emit(...ring[previous ? j + 1 : j]);
        }
      }
      previous = ring;
    }
  }
  hull(CAR_BODIES[model], paint);
  const canopy = CAR_CANOPIES[model];
  if (canopy) {
    // The roof ends at the headers so both windscreens retain their tint.
    hull(canopy, '#2d4350');
    hull(canopy.slice(2, 5).map(([z,,, y, width]) =>
      [z, width + 0.02, y - 0.03, y + 0.03, width]), model === 'rally' ? '#f3e8ca' : paint);
  } else if (model === 'buggy') {
    for (const side of [-1, 1]) {
      part('box', '#e8c78c', side * 0.58, 1.12, 0.58, 0.08, 1.12, 0.09, -0.46);
      part('box', '#e8c78c', side * 0.58, 1.12, -0.70, 0.08, 1.12, 0.09, 0.46);
    }
    part('box', paint, 0, 1.626, -0.12, 1.23, 0.05, 0.98);
    part('pole', '#282e32', 0, 0.96, -1.16, 0.77, 0.24, 0.77, 0.70);
  } else {
    part('rock', '#f3e8ca', 0, 1.01, -0.27, 0.45, 0.48, 0.46);
    part('box', paint, 0, 0.39, 1.46, 1.65, 0.165, 0.28);
    part('box', '#33383b', 0.57, 0.70, -0.92, 0.46, 0.48, 0.52);
  }
  for (const { knuckle, radius } of wheels) {
    const { x, y, z } = knuckle.position;
    part('pole', '#20252b', x, y, z, 2 * radius, 0.33, 2 * radius, 0, 0, Math.PI / 2);
  }
  if (model === 'sport')
    part('box', '#30383e', 0, 1.008, -2.025, 1.98, 0.05, 0.24, 0.09);
  if (model === 'rally')
    part('box', '#f3e8ca', 0, 1.61, -1.53, 1.65, 0.063, 0.27, -0.12);
  const lamps = LAMP_MOUNTS[model];
  const width = model === 'kart' || model === 'buggy' ? 0.22 : 0.45;
  for (const side of [-1, 1])
    part('box', '#fff1cf', side * lamps.x, lamps.frontY, lamps.front + 0.075, width, 0.08, 0.04);
  const tailStart = colors.length / 3;
  for (const side of [-1, 1])
    part('box', '#aa2232', side * lamps.x, lamps.rearY, lamps.rear - 0.08, width, 0.09, 0.04);

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = ghost ? new T.MeshBasicMaterial({
    color: '#54e3e1', transparent: true, opacity: 0.24, depthWrite: false,
  }) : new T.MeshStandardMaterial({ vertexColors: true });
  const mesh = new T.Mesh(geometry, material);
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  if (!ghost) {
    Object.assign(mesh.userData, { tailStart, braking: false,
      running: rig.userData.runningLightMaterial.color, stop: rig.userData.stopLightMaterial.color });
  }
  return mesh;
}

export function updateFarCarLights(mesh, spec) {
  const { tailStart, braking, running, stop } = mesh.userData;
  const active = brakeLightsOn(spec);
  if (tailStart === undefined || active === braking) return;
  const colors = mesh.geometry.attributes.color;
  const tint = active ? stop : running;
  for (let i = tailStart; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
  colors.needsUpdate = true;
  mesh.userData.braking = active;
}
