import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Matrix4, Vector3 } from 'three';
import { XRGloves } from '../client/graphics/xr-gloves.js';

test('gloves follow both tracked hands, omit occluded fingers and release their stereo resources', () => {
  const origin = new Group();
  const gloves = new XRGloves(origin);
  const joints = ['wrist', 'index-finger-phalanx-proximal', 'pinky-finger-phalanx-proximal',
    'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'];
  const coords = [[0, 0, 0], [.03, 0, -.08], [-.03, 0, -.08],
    [.03, 0, -.12], [.03, 0, -.14], [.031, 0, -.16]];
  const source = dx => ({ hand: new Map(joints.map((name, i) =>
    [name, { position: new Vector3(...coords[i]).add(new Vector3(dx, 1.2, -.45)) }])) });
  const left = source(-.22), right = source(.22);
  const frame = {
    fillPoses(spaces, ref, array) {
      for (const [i, joint] of spaces.entries()) {
        if (joint.position) new Matrix4().makeTranslation(joint.position).toArray(array, i * 16);
        else array.fill(NaN, i * 16, i * 16 + 16);
      }
    },
  };
  const mesh = gloves.mesh;
  gloves.update(frame, {}, { left, right });
  assert.equal(mesh.count, 10);
  assert.deepEqual(origin.children, [mesh]);
  const indexTip = new Matrix4();
  mesh.getMatrixAt(4, indexTip);
  assert.ok(Math.abs(indexTip.elements[12] - (-.22 + .0305)) < 1e-6);
  assert.ok(Math.abs(indexTip.elements[14] - (-.45 - .15)) < 1e-6);
  right.hand.get('index-finger-tip').position = null;
  gloves.update(frame, {}, { left, right });
  assert.equal(mesh.count, 9);
  const fallback = { getJointPose: s => s.position && ({ transform: { position: s.position } }) };
  gloves.update(fallback, {}, { right });
  assert.equal(mesh.count, 4);
  gloves.update(fallback, {}, null);
  assert.equal(mesh.visible, false);
  assert.equal(mesh.count, 0);
  let released = 0;
  for (const item of [mesh, mesh.geometry, mesh.material])
    item.addEventListener('dispose', () => released++);
  gloves.dispose();
  assert.equal(released, 3);
  assert.equal(origin.children.length, 0);
});
