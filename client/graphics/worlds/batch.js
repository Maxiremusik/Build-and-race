import * as T from 'three';
import { tileBounds } from '../../../shared/tiles.js';
import { Site, randomSource } from '../primitives.js';
import { finishes, sceneryMaterial } from './surfaces.js';
import { Flora } from '../flora.js';
import { glowingShape } from '../lamplight.js';
import { air } from '../atmosphere.js';

// How far to look at each quality, in metres: `details` for every small part,
// `large` more per metre of its size, and the share of the authored distances
// at which a rock (`swap`) or a building (`pair`, `latest`) changes its model
// or fine lattice work ends (`lattice`).
const sight = {
  high: { details: 235, large: 170, swap: 1.5, pair: 1.5, latest: 350, lattice: 1 },
  medium: { details: 170, large: 130, swap: 1.2, pair: 1.35, latest: 300, lattice: .75 },
  low: { details: 80, large: 75, swap: .6, pair: 1, latest: 90, lattice: .4 },
};
// The lists are renewed every `stride` metres. No small part is seen beyond
// `furthest`, everything else is `always` there.
export const stride = 6, furthest = 300;
const always = 1e6;

// Size of a shape as the eye takes it: a long rail counts little, a slab a lot.
export function bulkOf(...sides) {
  const [longest, middle] = sides.map(Math.abs).sort((a, b) => b - a);
  return .5 * Math.sqrt(longest * middle);
}

// Writes the distances of a part for one quality: `shown` is its last metre,
// `from` and `to` are the limits of this model. What is large enough to be
// noticed stays longer than its author asked for.
function look(part, { details, large, swap, pair, latest, lattice }) {
  const { range, grade: [from, to], fades } = part;
  part.shown = part.paired || range === Infinity ? always : Math.max(Math.min(range, details), Math.min(furthest, part.bulk * large));
  if (fades) part.shown = Math.min(part.shown, to * lattice);
  part.from = from * swap;
  part.to = fades ? Infinity : to * swap;
  if (part.paired) part.to = Math.min(range * pair, latest);
}

function writeInstance({ mesh, surface, reach }, part, i) {
  mesh.setMatrixAt(i, part.matrix);
  mesh.setColorAt(i, part.color);
  surface.setXYZW(i, part.surface, part.roomSeed, part.shape === 'box' ? 1 : 0, part.style);
  reach.setX(i, part.shown);
  if (part.actor) part.index = i;
}

// Marks instances for the next upload. A range nobody has drawn yet stays part of it.
export function send(attribute, from, to) {
  const { itemSize, updateRanges } = attribute, waiting = updateRanges[0];
  let start = from * itemSize, end = to * itemSize;
  if (waiting) {
    start = Math.min(start, waiting.start);
    end = Math.max(end, waiting.start + waiting.count);
    updateRanges.length = 0;
  }
  attribute.addUpdateRange(start, end - start);
  attribute.needsUpdate = true;
}

// A city has more parts than any other course. Boxes are sorted by distance. Shadow maps and the wet road only see the near
// part of that list, `quiet` shapes such as cables cast no shadow at all.
function limitPasses(bucket, quiet) {
  const { mesh } = bucket;
  const only = n => { bucket.drawn = mesh.count; mesh.count = Math.min(mesh.count, n); };
  const all = () => { mesh.count = bucket.drawn; };
  mesh.onBeforeShadow = (_, __, ___, camera) => only(quiet ? 0 : camera.right < 50 ? bucket.near ?? Infinity : bucket.wide ?? Infinity);
  mesh.onBeforeRender = () => only(air.present[0] ? Infinity : bucket.wet ?? Infinity);
  mesh.onAfterShadow = mesh.onAfterRender = all;
}

// One instanced draw per primitive, including moving parts. Large silhouettes
// are permanent. Small details occupy a compact suffix of the same buffer.
export class WorldBatch extends Site {
  constructor(palette, tiles, seed) {
    super();
    this.p = palette;
    this.random = randomSource(seed);
    this.roads = tiles.map(tileBounds);
    this.group = new T.Group();
    this.buckets = new Map();
    this.skins = new Map();
    this.actors = [];
    this.effects = [];
    this.lastEye = new T.Vector3(Infinity, Infinity, Infinity);
    this.transform = new T.Matrix4();
    this.maxRange = Infinity;
    this.paired = false; // A model with a plain copy that takes over beyond its range.
    this.quiet = new Set(); // Shapes without a shadow.
    this.style = 0; // Variant of a finish, for the parts that follow.
    this.grade = [0, Infinity];
    this.fades = false; // Without a light model beyond, parts shrink away.
    this.sparing = false; // Shadows and wet roads only see the near small parts.
  }

  // Conservative clearance for generated clusters, including the second deck
  // at crossings and the full extent of a swept bend or the delivery alley.
  clear(x, z, width, depth = width) {
    const w = width / 2 + 1, d = depth / 2 + 1;
    return !this.roads.some(r => x + w > r.minX && x - w < r.maxX && z + d > r.minZ && z - d < r.maxZ);
  }

  box(color, x, y, z, w, h, d, finish, yaw = 0) {
    this.shape('box', color, x, y, z, w, h, d, yaw, 0, 0, finish);
  }

  // A tree or bush. Height in metres, everything else varies on its own.
  plant(kind, x, y, z, height, { variants = 1, warm = 0 } = {}) {
    this.flora ??= new Flora(this.p);
    this.flora.plant(kind, x, y, z, height, { variant: Math.floor(this.random() * variants), yaw: this.random() * 6.28,
      shade: .78 + .4 * this.random(), warm: warm * this.random() });
  }

  // Light without a visible source: street lamps, bounce from a fire. The
  // position is local, power is irradiance at 1 m, reach is the last metre.
  lamp(color, x, y, z, power, reach = 0) {
    const spot = this.item.position.set(x, y, z).applyMatrix4(this.frame.matrix), c = new T.Color(color);
    this.p.lamps.push([spot.x, spot.y, spot.z, c.r * power, c.g * power, c.b * power, reach]);
  }

  // Draws a shape with its own material, which then belongs to this course.
  // Shapes that only stand in the distance can skip the shadow maps.
  skin(shapes, material, { shadow = true } = {}) {
    material.defines.GROWS = 1;
    for (const shape of shapes) this.skins.set(shape, { material, shadow });
  }

  detail(draw, metres = 235) {
    const previous = this.maxRange;
    this.maxRange = Math.min(metres, previous);
    draw();
    this.maxRange = previous;
  }

  // The full model up close and a light one beyond, both at the same place.
  // The change comes earlier when the quality setting saves details. Without a
  // light one the parts shrink away.
  graded(metres, close, distant) {
    const previous = this.grade, fades = this.fades;
    this.grade = [0, metres];
    this.fades = !distant;
    close();
    this.fades = fades;
    this.grade = [metres, Infinity];
    distant?.();
    this.grade = previous;
  }

  // The animated transform is local to the current site. No integration:
  // seeking, pausing and rewinding depend only on the presentation clock.
  moving(pose, draw) {
    const actor = { pose, origin: this.frame.matrix.clone(), node: new T.Object3D() };
    this.actors.push(actor);
    this.actor = actor;
    draw();
    this.actor = null;
  }

  stamp(shape, color, finish) {
    if (!this.buckets.has(shape))
      this.buckets.set(shape, { main: [], details: [], moving: [] });
    const bucket = this.buckets.get(shape);
    this.item.updateMatrix();
    const matrix = new T.Matrix4().multiplyMatrices(this.frame.matrix, this.item.matrix);
    const surface = finish === true ? finishes.light : (finishes[finish] ?? finishes.matte);
    // Keep the lookup into the repeating 256-pixel noise texture attached to
    // the original site, even when a shuttle moves or the draw order changes.
    const m = matrix.elements;
    const roomSeed = Math.floor(.73 * m[12] + .37 * m[14]) & 255;
    const { x, y, z } = this.item.scale;
    const part = { shape, matrix, color: new T.Color(color), surface, roomSeed, style: this.style, half: .5 * this.item.scale.length(), bulk: bulkOf(x, y, z),
      small: this.maxRange < Infinity, range: this.maxRange, grade: this.grade, fades: this.fades, paired: this.paired };
    look(part, sight.high);
    if (!this.actor && (surface === finishes.light || surface === finishes.marquee)) glowingShape(this.p.lamps, matrix, color);
    if (this.actor) {
      part.actor = this.actor;
      part.offset = this.item.matrix.clone();
    }
    (this.maxRange < Infinity || this.grade[0] || this.grade[1] < Infinity ? bucket.details : bucket.main).push(part);
  }

  build(theme) {
    const material = sceneryMaterial(this.p, theme);
    for (const [shape, bucket] of this.buckets) {
      if (bucket.forms) continue;
      const size = bucket.main.length + bucket.details.length;
      const geo = this.p.geometry(shape).clone();
      this.p.follow(shape, geo);
      const surface = new T.InstancedBufferAttribute(new Uint8Array(size * 4), 4);
      geo.setAttribute('surface', surface);
      const reach = new T.InstancedBufferAttribute(new Float32Array(size), 1);
      geo.setAttribute('reach', reach);
      const skin = this.skins.get(shape), mesh = new T.InstancedMesh(geo, skin?.material ?? material, size);
      if (skin) {
        mesh.userData.ownsMat = true;
        mesh.userData.keepsShadow = !skin.shadow;
        mesh.receiveShadow = true;
      }
      // Let the road, tunnels and cars occlude the more distant scenery.
      mesh.renderOrder = 1;
      mesh.name = shape;
      mesh.userData.ownsGeo = true;
      bucket.mesh = mesh;
      bucket.sort = shape === 'box' || this.sparing && !skin;
      bucket.surface = surface;
      bucket.reach = reach;
      if (theme === 'neon' || this.sparing && !skin) limitPasses(bucket, this.quiet.has(shape));
      this.group.add(mesh);
      for (const [i, part] of [...bucket.main, ...bucket.details].entries()) {
        writeInstance(bucket, part, i);
        if (part.actor) {
          mesh.frustumCulled = false;
          if (i < bucket.main.length) bucket.moving.push(part);
        }
      }
      bucket.permanent = bucket.moving.length;
      if (bucket.details.length || bucket.moving.length || bucket.sort)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if (mesh.frustumCulled) mesh.computeBoundingSphere();
    }
    if (this.flora) this.group.add(this.flora.build());
    return this.group;
  }

  // `calm` asks for reduced motion.
  update(eye, detail, time, calm = false) {
    this.flora?.update(eye);
    const turned = this.quality !== detail, refresh = turned || this.calm !== calm || this.lastEye.distanceToSquared(eye) >= stride ** 2;
    if (turned) for (const { details } of this.buckets.values()) for (const part of details) look(part, sight[detail] ?? sight.low);
    if (refresh) {
      this.calm = calm;
      this.quality = detail;
      this.lastEye.copy(eye);
      for (const effect of this.effects) effect(eye, detail, calm);
    }
    for (const { pose, origin, node } of this.actors) {
      pose(node, time);
      node.updateMatrix();
      node.matrix.premultiply(origin);
    }
    for (const bucket of this.buckets.values()) {
      if (bucket.forms) { this.updateForms(bucket, eye, refresh, turned); continue; }
      const { main, details, mesh, surface, reach, moving, permanent, sort } = bucket;
      if (refresh && (details.length || sort)) {
        moving.length = permanent;
        const seen = main.slice();
        for (const part of details) {
          const m = part.matrix.elements;
          const away = Math.hypot(eye.x - m[12], eye.z - m[14]);
          // On the list one stride early, the shader lets it grow from zero.
          if (away < part.from || away >= part.to || away > part.shown + stride) continue;
          seen.push(part);
          if (part.actor) moving.push(part);
        }
        // Put street-level facades in the depth buffer before the skyline.
        // Reuse this order until the driver has travelled another six metres.
        if (sort) {
          bucket.near = bucket.wide = bucket.wet = 0;
          for (const part of seen) {
            const m = part.matrix.elements;
            // Small parts queue behind walls of the same distance.
            part.distance = part.actor ? 0 : Math.hypot(eye.x - m[12], eye.z - m[14]) - part.half + (part.small ? 45 : 0);
            // Up to the end of each shadow map, or it would draw the shadow late.
            if (part.distance < 115) bucket.near++;
            if (part.distance < 110) bucket.wet++;
            if (part.distance < 190) bucket.wide++;
          }
          seen.sort((a, b) => a.distance - b.distance);
        }
        const first = sort ? 0 : main.length;
        for (let i = first; i < seen.length; i++) writeInstance(bucket, seen[i], i);
        mesh.count = seen.length;
        mesh.visible = seen.length > 0;
        if (seen.length > first)
          for (const attribute of [surface, reach, mesh.instanceColor, mesh.instanceMatrix]) send(attribute, first, seen.length);
      }
      let from = Infinity, to = 0;
      for (const part of moving) {
        this.transform.multiplyMatrices(part.actor.node.matrix, part.offset);
        mesh.setMatrixAt(part.index, this.transform);
        from = Math.min(from, part.index);
        to = Math.max(to, part.index + 1);
      }
      if (to) send(mesh.instanceMatrix, from, to);
    }
  }
}
