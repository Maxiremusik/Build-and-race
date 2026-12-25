import * as T from 'three';

// Small parts shared by the canyon courses. All of them draw through a
// WorldBatch, in metres around the current site.

const shaped = (p, name, make) => { if (!p.geometries.has(name)) p.geometries.set(name, make()); };

// A graded platform of earth or rock: level on top, rough flanks. Unit cube.
// The insets say how far the flanks spread to the sides, the front (+z) and the back.
function moundGeometry(aside, front, back, power = 5) {
  const sides = 40, position = [], index = [];
  const ring = (share, y, rough) => {
    const w = .5 - aside * share, z0 = -.5 + back * share, z1 = .5 - front * share;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const r = (Math.abs(c) ** power + Math.abs(s) ** power) ** (-1 / power);
      const wave = 1 - rough * (.5 + .5 * Math.sin(a * 7 + y * 9) * Math.cos(a * 4 - y * 5));
      position.push(c * r * wave * w, y, (z0 + z1) / 2 + s * r * wave * (z1 - z0) / 2);
    }
  };
  ring(1, .5, 0);
  ring(1, .5, 0);
  ring(.74, .33, .04);
  ring(.46, .06, .06);
  ring(.18, -.26, .05);
  ring(0, -.5, 0);
  for (let i = 1; i < sides - 1; i++) index.push(0, i + 1, i);
  for (let r = 1; r < 5; r++) for (let i = 0; i < sides; i++) {
    const a = r * sides + i, b = r * sides + (i + 1) % sides;
    index.push(a, b, a + sides, b, b + sides, a + sides);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Curved blades of a farm windpump around the local z axis.
function fanGeometry(blades) {
  const position = [], index = [];
  for (let i = 0; i < blades; i++) {
    const a = i / blades * Math.PI * 2, wide = Math.PI / blades * .82;
    for (const side of [1, -1]) {
      const k = position.length / 3;
      for (const [r, turn] of [[.17, -wide * .5], [.17, wide * .5], [.5, -wide], [.5, wide]])
        position.push(Math.cos(a + turn) * r, Math.sin(a + turn) * r, Math.sign(turn) * .035 * r * 2);
      if (side > 0) index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      else index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// A quarter bend for pipes one unit wide: from the origin up, then out along x.
function elbowGeometry() {
  const geometry = new T.TorusGeometry(1, .5, 8, 4, Math.PI / 2);
  // The torus arc runs from +x to +y around the bend centre.
  geometry.applyMatrix4(new T.Matrix4().makeScale(-1, 1, 1)).translate(1, 0, 0);
  const { array } = geometry.index;
  for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
  return geometry;
}

// Shells and domes turned from a profile of [radius, height], in a unit cube.
export const turned = (p, name, profile, sides) => shaped(p, name, () =>
  new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), sides));

export function pipeShapes(p) {
  shaped(p, 'elbow', elbowGeometry);
  turned(p, 'dome', [[.5, -.5], [.47, -.2], [.38, .1], [.22, .36], [0, .5]], 18);
}

// A pipe along a path with level or upright legs. Bends sit on every corner,
// flanges on both ends of each leg.
export function pipeRun(b, color, path, wide, { finish = 'metal', flange = '#5a5862' } = {}) {
  const points = path.map(point => new T.Vector3(...point)), basis = new T.Matrix4();
  for (let i = 0; i < points.length - 1; i++) {
    const way = points[i + 1].clone().sub(points[i]), length = way.length(), into = way.divideScalar(length);
    const from = points[i].clone().addScaledVector(into, i ? wide : 0), to = points[i + 1].clone().addScaledVector(into, i < points.length - 2 ? -wide : 0);
    if (from.distanceTo(to) > .05 && from.distanceTo(points[i]) < length) tube(b, color, from.toArray(), to.toArray(), wide, finish);
    b.detail(() => {
      for (const [at, s] of [[from, 1], [to, -1]])
        tube(b, flange, at.clone().addScaledVector(into, s * .04).toArray(), at.clone().addScaledVector(into, s * .22).toArray(), wide * 1.34, 'metal');
    }, 150);
    if (i === points.length - 2) break;
    const out = points[i + 2].clone().sub(points[i + 1]).normalize();
    basis.makeBasis(out, into, new T.Vector3().crossVectors(out, into));
    b.item.position.copy(to);
    b.item.quaternion.setFromRotationMatrix(basis);
    b.item.scale.setScalar(wide);
    b.stamp('elbow', color, finish);
  }
}

export function kitShapes(p) {
  shaped(p, 'mound', () => moundGeometry(.12, .07, .40));
  shaped(p, 'heap', () => moundGeometry(.4, .4, .4, 2.2));
  shaped(p, 'wheel', () => new T.TorusGeometry(.44, .06, 5, 18));
  shaped(p, 'fan', () => fanGeometry(16));
}

export function tube(b, color, from, to, wide, finish = 'metal') {
  const a = new T.Vector3(...from), way = new T.Vector3(...to).sub(a), length = way.length();
  b.item.position.copy(a).addScaledVector(way, .5);
  b.item.scale.set(wide, length, wide);
  b.item.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), way.divideScalar(length));
  b.stamp('pole', color, finish);
}

export function railing(b, color, x0, x1, y, z, { posts = 2, finish = 'metal' } = {}) {
  const mid = (x0 + x1) / 2, wide = Math.abs(x1 - x0);
  b.box(color, mid, y + 1.05, z, wide, .07, .09, finish);
  b.detail(() => {
    b.box(color, mid, y + .55, z, wide, .045, .05, finish);
    b.box(color, mid, y + .14, z, wide, .05, .05, finish);
    const count = Math.max(1, Math.round(wide / posts));
    for (let i = 0; i <= count; i++) b.box(color, x0 + (x1 - x0) * i / count, y + .53, z, .06, 1.06, .06, finish);
  }, 130);
}

export function drum(b, color, x, z, y = 0, lying = false) {
  b.detail(() => {
    b.shape('pole', color, x, y + (lying ? .3 : .45), z, .6, .9, .6, .4, 0, lying ? Math.PI / 2 : 0, 'metal');
    if (!lying) for (const h of [.3, .6]) b.shape('pole', color, x, y + h, z, .63, .035, .63, 0, 0, 0, 'metal');
  }, 90);
}

export function crate(b, x, z, size = 1, y = 0, yaw = .2) {
  b.detail(() => {
    b.box('#8a6a49', x, y + size * .36, z, size, size * .72, size * .8, 'planks', yaw);
    b.box('#6d5138', x, y + size * .72, z, size * 1.05, size * .06, size * .86, 'planks', yaw);
  }, 90);
}

// Wooden line poles with sagging wires. Points are [x, z] on the map.
export function powerLine(b, points, height = 9.5) {
  let last;
  const tops = points.map(([x, z]) => [x, b.ground(x, z) + height, z]);
  for (const [i, [x, y, z]] of tops.entries()) {
    const [ax, , az] = tops[Math.max(0, i - 1)], [bx, , bz] = tops[Math.min(tops.length - 1, i + 1)];
    const yaw = Math.atan2(bx - ax, bz - az);
    b.site(x, y - height, z, yaw);
    b.shape('pole', '#5b4532', 0, height / 2 - .5, 0, .30, height + 1.4, .30, 0, 0, (i % 3 - 1) * .015, 'planks');
    b.box('#4f3b2a', 0, height - .62, 0, 2.5, .15, .13, 'planks');
    b.detail(() => {
      for (const s of [-1, 1]) {
        b.beam('#4a4038', [s * .85, height - .64, .03], [0, height - 1.35, .03], .05);
        b.shape('pole', '#5d7a70', s * 1.12, height - .44, 0, .11, .22, .11, 0, 0, 0, 'glass');
      }
      if (i % 4 === 1) b.shape('pole', '#77756f', .42, height - 1.9, 0, .52, .95, .52, 0, 0, 0, 'metal');
    }, 150);
    const tips = [-1.12, 1.12].map(s => [x + s * Math.cos(yaw), y - .32, z - s * Math.sin(yaw)]);
    if (i) for (const side of [0, 1]) {
      const from = last[side], to = tips[side], wire = t => [from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - 3.4 * t * (1 - t), from[2] + (to[2] - from[2]) * t];
      b.site(0, 0, 0);
      for (let k = 0; k < 5; k++) b.beam('#2c2622', wire(k / 5), wire((k + 1) / 5), .035);
    }
    last = tips;
  }
}
