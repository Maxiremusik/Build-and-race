import * as T from 'three';
import { finishes } from './surfaces.js';

const TINTED = 128;

// A small modelling kit for shapes that a row of primitives cannot give: jets,
// hotel fronts, gantry cranes, hulls. One form is one instanced draw, however
// many paints and finishes it carries. Everything is in metres.
export class Form {
  constructor(lean = false) {
    this.lean = lean;
    this.corners = [];
    this.pose = new T.Matrix4();
    this.skin('#ffffff');
  }

  // A tinted skin is multiplied by the colour of each instance.
  skin(colour, finish = 'matte', tinted = false) {
    const hex = new T.Color(colour).getHex();
    this.paint = [hex >> 16 & 255, hex >> 8 & 255, hex & 255, finishes[finish] + (tinted ? TINTED : 0)];
    return this;
  }

  at([x, y, z], [yaw, pitch, roll] = [0, 0, 0], draw, scale = 1) {
    const outer = this.pose.clone(), node = new T.Object3D();
    node.position.set(x, y, z);
    node.rotation.set(pitch ?? 0, yaw ?? 0, roll ?? 0, 'YXZ');
    if (Array.isArray(scale)) node.scale.set(...scale); else node.scale.setScalar(scale);
    node.updateMatrix();
    this.pose.multiply(node.matrix);
    draw();
    this.pose = outer;
    return this;
  }

  both(draw) {
    draw(1);
    this.at([0, 0, 0], undefined, () => draw(-1), [-1, 1, 1]);
    return this;
  }

  tri(a, b, c, crease = .8) {
    const p = [a, b, c].map(q => new T.Vector3(...q).applyMatrix4(this.pose));
    if (this.pose.determinant() < 0) p.reverse();
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    if (n.lengthSq() < 1e-12) return;
    for (const at of p) this.corners.push({ at, n, crease, paint: this.paint });
  }

  // Counter-clockwise seen from outside.
  face(points, crease) {
    for (let i = 2; i < points.length; i++) this.tri(points[0], points[i - 1], points[i], crease);
    return this;
  }

  // Quads between rows of points. Each row runs clockwise seen from the end
  // of the last row, when the rows close around a body.
  skinOver(rows, { closed = true, caps = true, crease = .6 } = {}) {
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1], b = rows[j], n = a.length;
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const k = (i + 1) % n;
        this.tri(a[i], b[k], a[k], crease);
        this.tri(a[i], b[i], b[k], crease);
      }
    }
    if (closed && caps) {
      this.face(rows[0], crease);
      this.face([...rows.at(-1)].reverse(), crease);
    }
    return this;
  }

  box(x, y, z, w, h, d, bevel = 0) {
    const outline = (inset) => {
      const a = w / 2 - inset, b = d / 2 - inset;
      return [[x - a, z - b], [x - a, z + b], [x + a, z + b], [x + a, z - b]];
    };
    if (!bevel) return this.prism(outline(0), y - h / 2, y + h / 2);
    const c = Math.min(bevel, w / 3, h / 3, d / 3), a = w / 2, e = d / 2;
    const cut = [[-a, -e + c], [-a, e - c], [-a + c, e], [a - c, e], [a, e - c], [a, -e + c], [a - c, -e], [-a + c, -e]];
    return this.prism(cut.map(([u, v]) => [x + u, z + v]), y - h / 2, y + h / 2, { bevel: c });
  }

  // Upright body over an outline of [x, z] in either direction.
  prism(outline, low, high, { bevel = 0, crease = .6 } = {}) {
    if (T.ShapeUtils.area(outline.map(([x, y]) => ({ x, y }))) < 0) outline = [...outline].reverse();
    const ring = (y, inset) => {
      if (!inset) return outline.map(([x, z]) => [x, y, z]);
      const n = outline.length;
      return outline.map(([x, z], i) => {
        const [px, pz] = outline[(i + n - 1) % n], [qx, qz] = outline[(i + 1) % n];
        const u = new T.Vector2(x - px, z - pz).normalize(), v = new T.Vector2(qx - x, qz - z).normalize();
        const m = new T.Vector2(-u.y - v.y, u.x + v.x), k = inset / Math.max(.35, m.length() / 2);
        m.normalize();
        return [x + m.x * k, y, z + m.y * k];
      });
    };
    const rows = bevel ? [ring(low, 0), ring(high - bevel, 0), ring(high, bevel)] : [ring(low, 0), ring(high, 0)];
    return this.skinOver(rows, { crease });
  }

  // Body of revolution around the y axis, from [radius, height] pairs.
  lathe(x, y, z, profile, sides = 16, { from = 0, turn = 2 * Math.PI, crease = .5, caps = true } = {}) {
    if (this.lean) sides = Math.max(6, Math.ceil(sides * .6));
    const whole = turn > 6.28, n = whole ? sides : sides + 1;
    const rows = profile.map(([r, up]) => Array.from({ length: n }, (_, i) => {
      const a = from + turn * i / sides;
      return [x + r * Math.sin(a), y + up, z + r * Math.cos(a)];
    }));
    return this.skinOver(rows.map(row => row.reverse()), { closed: whole, crease, caps });
  }

  // Round bar through points. A list of radii makes it taper.
  tube(path, radius, sides = 6, { crease = .3 } = {}) {
    if (this.lean) sides = Math.max(4, sides - 2);
    const points = path.map(p => new T.Vector3(...p)), radii = Array.isArray(radius) ? radius : path.map(() => radius);
    const side = new T.Vector3(), up = new T.Vector3(), way = new T.Vector3();
    let guide = null;
    const rows = points.map((p, i) => {
      way.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
      guide ??= Math.abs(way.y) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
      side.crossVectors(guide, way).normalize();
      up.crossVectors(way, side).normalize();
      guide = up.clone();
      return Array.from({ length: sides }, (_, k) => {
        const a = -(k + .5) / sides * 2 * Math.PI;
        return p.clone().addScaledVector(side, Math.cos(a) * radii[i]).addScaledVector(up, Math.sin(a) * radii[i]).toArray();
      });
    });
    return this.skinOver(rows, { crease });
  }

  // Square bar between two points, for trusses, masts and railings.
  bar(a, b, w, h = w) {
    const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from), length = way.length();
    if (length < 1e-4) return this;
    way.divideScalar(length);
    const guide = Math.abs(way.y) > .95 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0);
    const side = new T.Vector3().crossVectors(guide, way).normalize(), up = new T.Vector3().crossVectors(way, side);
    const row = at => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([u, v]) =>
      from.clone().addScaledVector(way, at).addScaledVector(side, u * w / 2).addScaledVector(up, v * h / 2).toArray());
    return this.skinOver([row(0), row(length)], { crease: .99 });
  }

  // Thin sheet between two rows of points, seen from both sides: railings of
  // glass, sails, flags, awnings.
  sheet(a, b) {
    this.skinOver([a, b], { closed: false });
    return this.skinOver([b, a], { closed: false });
  }

  // Zigzag bracing between two chords.
  lattice(a, b, c, d, bays, w) {
    const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
    for (let i = 0; i < bays; i++) {
      const s = i / bays, t = (i + 1) / bays;
      if (i % 2) this.bar(mix(c, d, s), mix(a, b, t), w); else this.bar(mix(a, b, s), mix(c, d, t), w);
    }
    return this;
  }

  // Neighbouring faces share a normal unless they meet at an edge.
  build() {
    const places = new Map(), key = v => Math.round(v.x * 500) + '/' + Math.round(v.y * 500) + '/' + Math.round(v.z * 500);
    for (const corner of this.corners) {
      const k = corner.key = key(corner.at);
      if (!places.has(k)) places.set(k, []);
      places.get(k).push(corner);
    }
    const position = [], normal = [], paint = [], index = [], seen = new Map(), sum = new T.Vector3(), unit = new T.Vector3();
    for (const corner of this.corners) {
      unit.copy(corner.n).normalize();
      sum.set(0, 0, 0);
      for (const other of places.get(corner.key))
        if (other.n.dot(unit) > corner.crease * other.n.length()) sum.add(other.n);
      sum.normalize();
      const id = corner.key + '/' + Math.round(sum.x * 60) + '/' + Math.round(sum.y * 60) + '/' + Math.round(sum.z * 60) + '/' + corner.paint;
      if (!seen.has(id)) {
        seen.set(id, position.length / 3);
        position.push(corner.at.x, corner.at.y, corner.at.z);
        normal.push(sum.x, sum.y, sum.z);
        paint.push(...corner.paint);
      }
      index.push(seen.get(id));
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('paint', new T.Uint8BufferAttribute(paint, 4, true));
    geometry.setIndex(index);
    this.corners.length = 0;
    return geometry;
  }
}

// Builds a named form once per palette. Later calls reuse the geometry.
export function form(b, name, draw) {
  if (b.p.geometries.has(name)) return;
  const f = new Form(!!b.p.store?.light);
  draw(f);
  b.p.geometries.set(name, f.build());
}

export const arc = (radius, from, to, steps, x = 0, y = 0) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = from + (to - from) * i / steps;
  return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
});

// Outline of a rectangle with rounded corners, listed back left, back right,
// front right, front left. Front is +z.
export function rounded(w, d, radii, steps = 6, x = 0, z = 0) {
  const r = Array.isArray(radii) ? radii : [radii, radii, radii, radii], a = w / 2, b = d / 2, out = [];
  for (const [i, [sx, sz]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) {
    const cx = x + sx * (a - r[i]), cz = z + sz * (b - r[i]), from = Math.PI + i * Math.PI / 2;
    if (r[i] < .01) out.push([cx, cz]);
    else out.push(...arc(r[i], from, from + Math.PI / 2, steps, cx, cz));
  }
  return out;
}
