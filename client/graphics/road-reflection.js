import * as T from 'three';

// A single half-resolution view of the plane under the followed car. The road
// shader fades out the projection on other decks and across changes of slope.
export class RoadReflection {
  constructor() {
    this.camera = new T.PerspectiveCamera();
    this.target = new T.WebGLRenderTarget(1, 1);
    this.plane = new T.Plane();
    this.clip = new T.Vector4();
    this.corner = new T.Vector4();
    this.look = new T.Vector3();
  }

  draw({ renderer, camera, scene, scenery, course, tyreMarks }, position, road) {
    const { plane, look, corner, clip, target, camera: reflected } = this;
    const uniforms = course.surface.material.userData.weather;
    plane.normal.set(-road.sx, 1, -road.sz).normalize();
    plane.setFromNormalAndCoplanarPoint(plane.normal, look.set(position.x, road.y, position.z));
    const distance = plane.distanceToPoint(camera.position);
    if (distance < 0.1) return;
    reflected.position.copy(camera.position).addScaledVector(plane.normal, -2 * distance);
    reflected.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(plane.normal);
    camera.getWorldDirection(look).reflect(plane.normal).add(reflected.position);
    reflected.lookAt(look);
    reflected.updateMatrixWorld();
    reflected.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.mirrorMatrix.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    uniforms.mirrorPlane.value.set(...plane.normal, plane.constant);

    // Oblique near plane (Lengyel), as in Three.js Reflector. Clipping below
    // the road keeps the landscape under bridges out of the reflection.
    plane.constant -= 0.16; // Exclude raised paint and boost arrows.
    plane.applyMatrix4(reflected.matrixWorldInverse);
    clip.set(...plane.normal, plane.constant);
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    const scale = clip.dot(corner);
    if (scale < 0.001) return;
    clip.multiplyScalar(2 / scale);
    const m = reflected.projectionMatrix.elements;
    m[2] = clip.x;
    m[6] = clip.y;
    m[10] = clip.z + 1;
    m[14] = clip.w;

    const { width, height } = renderer.domElement;
    const ratio = Math.min(0.5, 768 / Math.max(width, height));
    target.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
    const previous = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    const marks = tyreMarks.mesh.visible;
    try {
      course.surface.visible = tyreMarks.mesh.visible = false;
      scenery.dome.position.copy(reflected.position);
      if (renderer.shadowMap.enabled && !renderer.shadowMap.needsUpdate)
        renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, reflected);
      uniforms.mirror.value = target.texture;
      uniforms.hasMirror.value = true;
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = auto;
      scenery.dome.position.copy(camera.position);
      course.surface.visible = true;
      tyreMarks.mesh.visible = marks;
    }
  }

  dispose() {
    this.target.dispose();
  }
}
