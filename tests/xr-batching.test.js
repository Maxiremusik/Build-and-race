import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Matrix4, Texture, Vector3 } from 'three';
import { buildCourse } from '../client/graphics/course.js';
import { Palette, removeBatch } from '../client/graphics/primitives.js';
import { CELL, LEVEL, obstaclePose } from '../shared/physics.js';

test('batched bridge rails and tunnel panels match both camera volumes and physics in every orientation', () => {
  const palette = new Palette();
  palette.textures.set('asphalt', new Texture());
  const tiles = ['bridge', 'guardrail', 'tunnel'].flatMap((type, z) =>
    [0, 1, 2, 3].map(rot => ({type, rot, x: rot * 3, z: z * 3, h: 1, id: type + rot})));
  const course = buildCourse(palette, tiles, 'neon');
  assert.equal(course.obstacles.length, 0);
  assert.equal(course.staticOccluders.length, tiles.length);
  const rendered = [];
  course.group.traverse(mesh => {
    // Rails are profiled steel or cast barriers now. They still have to fill
    // the collision box to the millimetre, exactly like the panels.
    if (!mesh.isInstancedMesh || !['box', 'bridgeRail', 'rail', 'barrier'].some(shape => mesh.geometry === palette.geometry(shape))) return;
    mesh.geometry.computeBoundingBox();
    const transform = new Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform);
      rendered.push(mesh.geometry.boundingBox.clone().applyMatrix4(transform));
    }
  });
  const matches = (a, b) => a.min.distanceTo(b.min) < 2e-5 && a.max.distanceTo(b.max) < 2e-5;
  for (const { tile, boxes } of course.staticOccluders) {
    const physics = obstaclePose(tile);
    assert.equal(boxes.length, physics.length);
    for (const [i, shape] of physics.entries()) {
      const size = new Vector3(shape.w, shape.h, shape.d).multiplyScalar(0.5);
      const position = new Vector3(shape.x, shape.y, shape.z);
      const transform = new Matrix4().makeRotationY(tile.rot * Math.PI / 2)
        .setPosition(tile.x * CELL, tile.h * LEVEL, tile.z * CELL);
      const expected = new Box3(position.clone().sub(size), position.clone().add(size)).applyMatrix4(transform);
      assert.ok(matches(expected, boxes[i]), tile.id + ', camera ' + shape.kind);
      assert.ok(rendered.some(bounds => matches(bounds, expected)), tile.id + ', mesh ' + shape.kind);
    }
  }
  removeBatch(course.group);
  palette.dispose();
});
