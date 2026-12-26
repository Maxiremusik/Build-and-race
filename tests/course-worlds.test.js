import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { COURSES, getCourse } from '../shared/courses.js';
import { tileBounds, versionOf } from '../shared/tiles.js';
import { buildCourse } from '../client/graphics/course.js';
import { Palette, removeBatch } from '../client/graphics/primitives.js';
import { stride } from '../client/graphics/worlds/batch.js';
import { courseWorld } from '../client/graphics/worlds/index.js';
import { finishes } from '../client/graphics/worlds/surfaces.js';

const eye = new T.Vector3(0, 0, -30);

test('shuttle window lighting stays attached through motion, sorting and detail changes', () => {
  const p = new Palette(), id = 'skyport-rush';
  const { tiles, theme } = getCourse(id);
  const batch = courseWorld(p, tiles, theme, id);
  const { moving, mesh, surface } = batch.buckets.get('box');
  const windows = moving.filter(part => part.surface === finishes.windows);
  assert.ok(windows.length > 1);
  const seeds = () => windows.map(({ index }) => {
    assert.equal(surface.getX(index), finishes.windows);
    return surface.getY(index);
  });
  batch.update(eye, 'high', 0);
  const initial = seeds(), first = new T.Matrix4();
  assert.ok(new Set(initial).size > 1);
  mesh.getMatrixAt(windows[0].index, first);
  batch.update(new T.Vector3(-220, 4, -120), 'low', 7);
  const last = new T.Matrix4();
  mesh.getMatrixAt(windows[0].index, last);
  assert.ok(!last.equals(first));
  assert.deepEqual(seeds(), initial);
  removeBatch(batch.group);
  p.dispose();
});

test('only official IDs paired with their original layout get a course world', () => {
  const p = new Palette();
  for (const { id, theme } of COURSES) {
    const { tiles } = getCourse(id);
    for (const custom of [undefined, 'custom', 'community', 'toString'])
      assert.equal(courseWorld(p, tiles, theme, custom), null);
    assert.equal(courseWorld(p, tiles.slice(1), theme, id), null);
    assert.equal(courseWorld(p, tiles, theme === 'coast' ? 'canyon' : 'coast', id), null);
  }
  assert.equal(p.geometries.size, 0);
  p.dispose();
});

test('official asphalt and gravel finishes leave the road mesh and painted surfaces intact', () => {
  const p = new Palette();
  p.textures.set('asphalt', new T.Texture());
  const beds = { straight: 1, gravel: 2, boost: 0, ice: 0, brake: 0, conveyor: 0, tunnel: 1 };
  const tiles = Object.keys(beds).map((type, z) => ({ type, id: type, x: 0, z, h: 0, rot: 0 }));
  const custom = buildCourse(p, tiles, 'canyon');
  const official = buildCourse(p, tiles, 'canyon', { official: true });
  assert.deepEqual(official.triangleIds, custom.triangleIds);
  const original = custom.surface.geometry.attributes, current = official.surface.geometry.attributes;
  for (const key of Object.keys(original)) assert.deepEqual(current[key].array, original[key].array, key);
  assert.equal(original.pavement, undefined);
  assert.equal(current.pavement.count, current.position.count);
  // Only the top of each unpainted bed gets a material. Kerbs, guide lines,
  // vertical sides and boost arrows all keep the neutral value.
  const tagged = new Map();
  for (const [i, id] of official.triangleIds.entries()) {
    const bed = current.pavement.getX(i * 3);
    assert.equal(current.pavement.getX(i * 3 + 1), bed);
    assert.equal(current.pavement.getX(i * 3 + 2), bed);
    if (bed) assert.equal(bed, beds[id], id);
    tagged.set(id, (tagged.get(id) ?? 0) + (bed ? 1 : 0));
  }
  for (const [id, bed] of Object.entries(beds)) assert.equal(tagged.get(id), bed ? 2 : 0, id);
  removeBatch(custom.group);
  removeBatch(official.group);
  p.dispose();
});

function checkClearance(batch, tiles) {
  const roads = tiles.map(tile => {
    const r = tileBounds(tile);
    // Include the whole cell of every jump/landing, all bend cells and enough
    // headroom for the far chase camera. A pier entirely below a deck is OK.
    return new T.Box3(new T.Vector3(r.minX, r.minY, r.minZ),
      new T.Vector3(r.maxX, r.maxY + 5, r.maxZ));
  });
  const box = new T.Box3(), transform = new T.Matrix4();
  function check(name) {
    const index = roads.findIndex(road => road.intersectsBox(box));
    if (index !== -1) assert.fail(name + ' overlaps ' + tiles[index].id + ' ' + JSON.stringify(box));
  }
  // Check all details, even if the test camera is too far away to draw them.
  const moving = [];
  for (const [name, { mesh, main, details }] of batch.buckets) {
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    for (const part of [...main, ...details]) {
      if (part.actor) moving.push({ name, part, bounds });
      else {
        box.copy(bounds).applyMatrix4(part.matrix);
        check(name);
      }
    }
  }
  for (const { text, w, h, matrix } of batch.signs ?? []) {
    box.setFromCenterAndSize(new T.Vector3(), new T.Vector3(w, h, .01)).applyMatrix4(matrix);
    check(text);
  }
  for (const time of [0, 1.5, 4, 7, 11, 16, 23, 36, 57, 83, 141]) {
    batch.update(eye, 'high', time);
    for (const { name, part, bounds } of moving) {
      transform.multiplyMatrices(part.actor.node.matrix, part.offset);
      box.copy(bounds).applyMatrix4(transform);
      check(name);
    }
  }
}

for (const { id, theme } of COURSES) {
  test(id + ' keeps decorations clear and reduces detail without losing its main shapes', () => {
    const p = new Palette(), track = getCourse(id), original = versionOf(track);
    const batch = courseWorld(p, track.tiles, theme, id);
    assert.equal(batch.group.name, id);
    checkClearance(batch, track.tiles);
    const count = () => batch.group.children.reduce((n, mesh) => n + (mesh.count ?? 0), 0);
    const high = count();
    batch.update(eye, 'low', 1);
    assert.ok(count() < high);
    for (const { main, mesh } of batch.buckets.values()) assert.ok(mesh.count >= main.length);
    // The same replay time gives the same boat, train, traffic or gondola pose
    // after seeking backwards, regardless of quality changes between frames.
    const pose = () => batch.actors.map(actor => actor.node.matrix.toArray());
    const first = pose();
    batch.update(eye, 'medium', 2);
    if (first.length) assert.notDeepEqual(pose(), first);
    batch.update(eye, 'high', 1);
    assert.deepEqual(pose(), first);
    assert.equal(count(), high);
    assert.equal(versionOf(track), original);
    const owned = new Set();
    for (const mesh of batch.group.children) {
      for (const resource of [mesh.isInstancedMesh && mesh, mesh.userData.ownsGeo && mesh.geometry,
        mesh.userData.ownsMat && mesh.material]) {
        if (!resource) continue;
        owned.add(resource);
        resource.addEventListener('dispose', () => owned.delete(resource));
      }
    }
    removeBatch(batch.group);
    assert.equal(owned.size, 0);
    p.dispose();
  });
}

// Small parts grow in the vertex shader between .78 and 1 of their last metre.
// None may join the draw list later than that, or it pops up beside the road.
for (const { id, theme } of COURSES) {
  test(id + ' puts roadside details on the draw list before they start to grow', () => {
    const p = new Palette(), { tiles } = getCourse(id), batch = courseWorld(p, tiles, theme, id);
    const place = part => [...part.matrix.elements].map(Math.fround).join();
    const seat = new T.Matrix4(), camera = new T.Vector3(), reach = {};
    let checked = 0;
    for (const quality of ['high', 'medium', 'low']) {
      const parts = [...batch.buckets.values()].flatMap(({ details }) => details).filter(part => !part.actor && !part.paired);
      batch.update(eye, quality, 0);
      reach[quality] = parts.filter(part => !part.fades).map(part => part.shown);
      for (const { x, z } of tiles.filter((_, i) => i % 24 === 4)) for (let metres = 0; metres < 14; metres += stride - .5) {
        camera.set(x * 12 + metres, 3, z * 12);
        batch.update(camera, quality, 0);
        const { x: ex, z: ez } = camera;
        for (const bucket of batch.buckets.values()) {
          const seen = new Set(), { forms, mesh } = bucket;
          if (!forms) for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, seat);
            seen.add(seat.elements.join());
          }
          for (const part of bucket.details) {
            const m = part.matrix.elements, away = Math.hypot(ex - m[12], ez - m[14]);
            // Two models of one thing take turns at the same place.
            if (part.actor || part.paired || part.from || part.to < Infinity || away >= part.shown) continue;
            assert.ok(forms ? forms.getVisibleAt(part.index) : seen.has(place(part)), `${part.shape} at ${away} of ${part.shown} m`);
            checked++;
          }
        }
      }
    }
    assert.ok(checked > 100);
    for (const [i, low] of reach.low.entries()) assert.ok(low <= reach.medium[i] && reach.medium[i] <= reach.high[i]);
    removeBatch(batch.group);
    p.dispose();
  });
}

test('official portal overbuild blocks a high chase camera leaving the bore, without closing the lane', () => {
  const p = new Palette();
  p.textures.set('asphalt', new T.Texture());
  for (const { id, theme } of COURSES) {
    const tunnels = getCourse(id).tiles.filter(t => t.type === 'tunnel');
    if (!tunnels.length) continue;
    const course = buildCourse(p, tunnels, theme, { official: true });
    for (const { tile, boxes } of course.staticOccluders) {
      const point = y => new T.Vector3(tile.x * 12, tile.h * 3 + y, tile.z * 12);
      assert.ok(!boxes.some(b => b.containsPoint(point(3.999))));
      assert.ok(boxes.some(b => b.containsPoint(point(5.65))));
    }
    removeBatch(course.group);
  }
  p.dispose();
});
