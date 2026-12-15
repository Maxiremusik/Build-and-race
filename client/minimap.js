import { firstBend } from './guidance.js';
import { tr } from './i18n.js';
// The map projects the same road polygons used for tyre contact, including custom routes.
import { CELL, courseRoadPatches } from '../shared/physics.js';
import { getCourseLine, getCourseSectors } from '../shared/courses.js';

const WIDTH = 170,
  HEIGHT = 114,
  PAD = 10;
function canvas() {
  const surface = document.createElement('canvas');
  surface.width = WIDTH * 2;
  surface.height = HEIGHT * 2;
  const ctx = surface.getContext('2d');
  ctx.scale(2, 2);
  return { surface, ctx };
}
function dot(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}
function drawCourse(track, ctx) {
  const faces = [];
  const roadPatches = courseRoadPatches(track.tiles);
  let xmin = Infinity,
    xmax = -Infinity,
    zmin = Infinity,
    zmax = -Infinity;
  for (const t of track.tiles) {
    const a = (t.rot * Math.PI) / 2,
      s = Math.sin(a),
      c = Math.cos(a);
    for (const { points } of roadPatches(t)) {
      faces.push(
        points.map(([u, y, v]) => {
          const x = t.x * CELL + u * c + v * s,
            z = t.z * CELL - u * s + v * c;
          xmin = Math.min(xmin, x);
          xmax = Math.max(xmax, x);
          zmin = Math.min(zmin, z);
          zmax = Math.max(zmax, z);
          return [x, z];
        }),
      );
    }
  }
  const scale = Math.min(
    (WIDTH - 2 * PAD) / Math.max(1, xmax - xmin),
    (HEIGHT - 2 * PAD) / Math.max(1, zmax - zmin),
  );
  const cx = (xmin + xmax) / 2,
    cz = (zmin + zmax) / 2;
  const project = (x, z) => [
    WIDTH / 2 - (x - cx) * scale,
    HEIGHT / 2 - (z - cz) * scale,
  ];
  const gates = track.tiles
    .filter((t) => t.type === 'checkpoint')
    .sort((a, b) => a.order - b.order);
  const goal = track.tiles.find((t) => t.type === 'finish');

  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#d3d9d4';
  ctx.strokeStyle = '#b9c7c1';
  ctx.lineWidth = 0.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const points of faces) {
    points.forEach(([x, z], i) => {
      const p = project(x, z);
      if (i === 0) ctx.moveTo(...p);
      else ctx.lineTo(...p);
    });
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  for (const gate of gates) {
    const [x, y] = project(gate.x * CELL, gate.z * CELL);
    dot(ctx, x, y, 2.1, '#559e93');
  }
  if (goal) {
    const [x, y] = project(goal.x * CELL, goal.z * CELL);
    ctx.fillStyle = '#172123';
    ctx.fillRect(x - 3, y - 8, 9, 6);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 3, y - 8, 3, 3);
    ctx.fillRect(x + 3, y - 8, 3, 3);
    ctx.fillRect(x, y - 5, 3, 3);
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 8);
    ctx.lineTo(x - 3, y + 1);
    ctx.stroke();
  }
  return { project, gates, goal };
}

export function coursePreview(track) {
  const { surface, ctx } = canvas();
  drawCourse(track, ctx);
  surface.className = 'course-preview';
  surface.setAttribute('role', 'img');
  surface.setAttribute('aria-label', tr('Streckenverlauf mit Checkpoints und Zielflagge'));
  return surface;
}

export class RaceMap {
  constructor() {
    this.node = document.createElement('aside');
    this.node.className = 'br-route';
    this.node.hidden = true;
    this.name = document.createElement('strong');
    const title = document.createElement('header');
    title.append(this.name);
    this.node.append(title);
    const image = canvas();
    this.canvas = image.surface;
    this.ctx = image.ctx;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute(
      'aria-label',
      tr('Streckenverlauf, Fahrer und nächstes Kontrolltor'),
    );
    this.node.append(this.canvas);
    this.caption = document.createElement('footer');
    this.next = document.createElement('span');
    this.distance = document.createElement('b');
    this.caption.append(this.next, this.distance);
    this.node.append(this.caption);
  }
  setTrack(track, mapId) {
    this.sectors = getCourseSectors(mapId).map(s => ({ ...s, name: tr(s.name) }));
    this.line = getCourseLine(mapId);
    this.metres = [0];
    for (let i = 1; i < this.line.length; i++) {
      const [x, z] = this.line[i],
        prev = this.line[i - 1];
      this.metres.push(
        this.metres[i - 1] + Math.hypot(x - prev[0], z - prev[1]),
      );
    }
    this.firstBend = firstBend(this.line, this.metres);
    const last = this.line.length - 1;
    this.sections = [
      0,
      ...this.sectors.map((s) => {
        const i = this.metres.findIndex((d) => d >= s.distance);
        return i < 0 ? last : i;
      }),
      last,
    ];

    this.name.textContent = track.name;
    this.base ??= canvas();
    Object.assign(this, drawCourse(track, this.base.ctx));
  }
  progress(pose) {
    return this.locate(pose)?.distance ?? null;
  }
  locate(pose) {
    if (!pose || !this.line?.length) return null;
    const sector = Math.max(
      0,
      Math.min(this.sections.length - 2, pose.checkpoint || 0),
    );
    // Keep the search in the ordered checkpoint interval so an overpass in
    // another sector cannot advance the display to a later part of the race.
    let nearest = Infinity,
      value = null;
    for (let i = this.sections[sector]; i < this.sections[sector + 1]; i++) {
      const [x, z] = this.line[i],
        [bx, bz] = this.line[i + 1];
      const dx = bx - x,
        dz = bz - z,
        l2 = dx * dx + dz * dz;
      const t = l2
        ? Math.max(0, Math.min(1, ((pose.x - x) * dx + (pose.z - z) * dz) / l2))
        : 0;
      const d = (pose.x - x - t * dx) ** 2 + (pose.z - z - t * dz) ** 2;
      if (d < nearest) {
        nearest = d;
        const distance = this.metres[i] + t * (this.metres[i + 1] - this.metres[i]);
        value = { distance, yaw: Math.atan2(dx, dz),
          atEnd: this.metres[this.sections[sector + 1]] - distance < 10 };
      }
    }
    return value;
  }
  paint(car, others = {}) {
    if (this.node.hidden || !this.base) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(this.base.surface, 0, 0, WIDTH, HEIGHT);
    const index = car?.checkpoint || 0;
    const next = this.gates[index] || this.goal;
    this.next.textContent =
      this.sectors[index]?.name ||
      (this.gates[index] ? `${tr('Checkpoint')} ` + (index + 1) : tr('Ziel'));
    this.location = this.locate(car);
    const d = this.location?.distance;
    this.distance.textContent =
      d == null
        ? ''
        : Math.max(
            0,
            Math.round(
              (this.sectors[index]?.distance ?? this.metres.at(-1) - 6) - d,
            ),
          ) + ' m';
    if (next) {
      const [x, y] = this.project(next.x * CELL, next.z * CELL);
      ctx.beginPath();
      ctx.arc(x, y, 4.8, 0, 2 * Math.PI);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#93efd3';
      ctx.stroke();
    }
    for (const other of Object.values(others)) {
      const [x, y] = this.project(other.x, other.z);
      dot(ctx, x, y, 2.4, '#ffab73');
    }
    if (!car) return;
    const [x, y] = this.project(car.x, car.z);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-car.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.3, 4.5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.3, 4.5);
    ctx.closePath();
    ctx.fillStyle = '#ff6637';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#ffeed5';
    ctx.stroke();
    ctx.restore();
  }
}
