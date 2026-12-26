import * as T from 'three';
import { air } from './atmosphere.js';
import { hdrType } from './sky-probe.js';

// Layers 1 and 2 are reserved for the XR eyes. The small ocean reflection
// needs the waterfront silhouettes, not a second draw of every car and road.
const shoreLayer = 3;
export function includeShore({ scenery, surroundings, sun }) {
  for (const part of [scenery.dome, sun]) part.layers.enable(shoreLayer);
  surroundings.group.traverse(part => part.layers.enable(shoreLayer));
}

// One reflected camera per frame. Wet roads take priority over the sea.
// The road shader fades out the projection on other decks and ramps.
export class RoadReflection {
  constructor(renderer) {
    this.camera = new T.PerspectiveCamera();
    this.target = new T.WebGLRenderTarget(1, 1, { type: hdrType(renderer) });
    this.plane = new T.Plane();
    this.clip = new T.Vector4();
    this.corner = new T.Vector4();
    this.look = new T.Vector3();
  }

  draw({ renderer, camera, scene, scenery, course, tyreMarks }, position, road) {
    const { plane, look, corner, clip, target, camera: reflected } = this;
    const surface = road ? course.surface : scenery.water;
    const uniforms = road ? surface.material.userData.weather : surface.material.uniforms;
    plane.normal.set(-(road?.sx ?? 0), 1, -(road?.sz ?? 0)).normalize();
    plane.setFromNormalAndCoplanarPoint(plane.normal,
      look.set(position.x, road?.y ?? surface.position.y, position.z));
    const distance = plane.distanceToPoint(camera.position);
    if (distance < 0.1) return;
    reflected.layers.set(road ? 0 : shoreLayer);
    reflected.position.copy(camera.position).addScaledVector(plane.normal, -2 * distance);
    reflected.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(plane.normal);
    camera.getWorldDirection(look).reflect(plane.normal).add(reflected.position);
    reflected.lookAt(look);
    reflected.updateMatrixWorld();
    reflected.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.mirrorMatrix.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    if (road) uniforms.mirrorPlane.value.set(...plane.normal, plane.constant);

    // Oblique near plane (Lengyel), as in Three.js Reflector. Clipping below
    // the road keeps the landscape under bridges out of the reflection.
    if (road) plane.constant -= 0.16; // Exclude raised paint and boost arrows.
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
    const ratio = Math.min(0.5, 768 / Math.max(width, height)) * (road ? 1 : .5);
    target.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
    // Asphalt blurs the picture along the view, which takes smaller levels.
    if (target.texture.generateMipmaps !== Boolean(road)) {
      target.dispose();
      target.texture.generateMipmaps = Boolean(road);
      target.texture.minFilter = road ? T.LinearMipmapLinearFilter : T.LinearFilter;
    }
    const previous = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    const marks = tyreMarks.mesh.visible;
    try {
      surface.visible = tyreMarks.mesh.visible = false;
      scenery.dome.position.copy(reflected.position);
      if (renderer.shadowMap.enabled && !renderer.shadowMap.needsUpdate)
        renderer.shadowMap.autoUpdate = false;
      air.present[0] = 0;
      renderer.setRenderTarget(target);
      renderer.render(scene, reflected);
      uniforms.mirror.value = target.texture;
      uniforms.hasMirror.value = true;
    } finally {
      air.present[0] = 2;
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = auto;
      scenery.dome.position.copy(camera.position);
      surface.visible = true;
      tyreMarks.mesh.visible = marks;
    }
  }

  dispose() {
    this.target.dispose();
  }
}
