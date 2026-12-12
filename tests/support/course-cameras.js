import { Box3, Matrix4, Ray, Vector3 } from 'three';
import { STEP } from '../../shared/physics.js';
import { syncObstacles } from '../../client/graphics/course.js';

// Check the segment between the chassis and the actual, damped eye position.
// A clear road cell alone doesn't guarantee a clear view around a hairpin.
export function checkCameras(view, laps) {
  const batch = view.surroundings;
  const fixed = [], transform = new Matrix4();
  for (const { main, details, mesh } of batch.buckets.values()) {
    mesh.geometry.computeBoundingBox();
    for (const part of [...main, ...details])
      if (!part.actor) fixed.push(mesh.geometry.boundingBox.clone().applyMatrix4(part.matrix));
  }
  for (const { matrix, w, h } of batch.signs ?? [])
    fixed.push(new Box3().setFromCenterAndSize(new Vector3(), new Vector3(w, h, .01)).applyMatrix4(matrix));
  const furniture = view.course.group.getObjectByName('Circuit scenery · ' + batch.group.name);
  furniture.traverse(mesh => {
    if (!mesh.isInstancedMesh) return;
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform);
      fixed.push(mesh.geometry.boundingBox.clone().applyMatrix4(transform));
    }
  });

  const ray = new Ray(), hit = new Vector3(), bounds = new Box3();
  const eye = view.camera.position;
  let checks = 0;
  for (const { poses, world } of laps) {
    for (const style of [0, 1]) {
      view.cameraStyle = style;
      view.resetChase = true;
      let nearby, reach;
      const centre = new Vector3();
      function test(box, pose) {
        if (ray.intersectBox(box, hit) && hit.distanceTo(ray.origin) <= reach)
          throw Error(batch.group.name + ' at ' + Math.round(pose.distance) + 'm: obstructed camera ' + style);
      }
      for (const pose of poses) {
        view.setCars([pose]);
        syncObstacles(view.p, view.course.obstacles, pose.tick, world);
        view.driveCamera(STEP, pose.tick, world);
        ray.origin.set(pose.x, pose.y + 1.2, pose.z);
        ray.direction.subVectors(eye, ray.origin).normalize();
        reach = ray.origin.distanceTo(eye) + .17;
        // A 24 m neighbourhood includes the longest boom plus the 10 m
        // between queries. Include distant details irrespective of LOD.
        if (!nearby || centre.distanceToSquared(ray.origin) > 100) {
          centre.copy(ray.origin);
          nearby = fixed.filter(box => box.distanceToPoint(centre) < 24);
        }
        for (const box of nearby) test(box, pose);
        if (pose.tick % 6 === 0) {
          batch.update(eye, 'high', pose.tick * STEP);
          for (const { mesh, moving } of batch.buckets.values()) {
            for (const part of moving) {
              mesh.getMatrixAt(part.index, transform);
              if (Math.abs(transform.elements[12] - pose.x) > 30 || Math.abs(transform.elements[14] - pose.z) > 30)
                continue;
              test(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(transform), pose);
            }
          }
        }
        checks++;
      }
    }
  }
  return checks;
}
