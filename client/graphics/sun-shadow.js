import * as T from 'three';
import { air, ensurePlaceholders, sunDepth } from './atmosphere.js';

// Two sun shadow maps: a sharp one from the car to 67 m down the road and a wide
// one for trees, bridges and buildings beyond. The wide one is redrawn only
// every few frames, with its own matrix, so it never slides. Both reach equally
// far towards the sun. Otherwise the shadow of a tower would vanish on approach.
const near = { half: 40, depth: 520, ahead: 27 }, wide = { half: 125, depth: 520, ahead: 88 };
const bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);

export class SunShadow {
  constructor(sun, scene) {
    this.sun = sun;
    this.far = new T.DirectionalLight(0xffffff, 0);
    scene.add(this.far, this.far.target);
    this.size = 0;
    this.frame = 0;
    this.matrix = new T.Matrix4();
    this.focus = new T.Vector3();
    this.axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
    for (const [light, { half, depth }] of [[sun, near], [this.far, wide]]) {
      Object.assign(light.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: depth });
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.autoUpdate = false;
      // Never toggled: the number of shadow lights is part of every program.
      light.castShadow = true;
    }
  }

  resize(size) {
    if (size === this.size) return false;
    this.size = size;
    for (const light of [this.sun, this.far]) {
      const { shadow } = light;
      shadow.map?.depthTexture?.dispose();
      shadow.map?.dispose();
      shadow.map = null;
      if (!size) continue;
      shadow.mapSize.set(size, size);
      const depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType);
      depthTexture.compareFunction = T.LessEqualCompare;
      depthTexture.minFilter = depthTexture.magFilter = T.LinearFilter;
      shadow.map = new T.WebGLRenderTarget(size, size, { depthTexture, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      shadow.map.texture.name = 'sunShadow';
    }
    this.frame = 0;
    return true;
  }

  // Snap the frustum to whole texels so that still objects keep still edges.
  place(light, { half, depth, ahead }, focus, forward, index) {
    const ray = this.axes[2].set(air.sunRay[0], air.sunRay[1], air.sunRay[2]);
    const right = this.axes[0].set(ray.z, 0, -ray.x).normalize(), up = this.axes[1].crossVectors(ray, right);
    const point = this.focus.copy(focus).addScaledVector(forward, ahead), texel = 2 * half / this.size;
    const x = Math.round(point.dot(right) / texel) * texel, y = Math.round(point.dot(up) / texel) * texel;
    const z = Math.round(point.dot(ray) / 4) * 4;
    point.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(ray, z);
    light.target.position.copy(point);
    light.position.copy(point).addScaledVector(ray, depth * .55);
    light.target.updateMatrixWorld();
    light.updateMatrixWorld();
    light.shadow.needsUpdate = true;
    const { camera } = light.shadow;
    camera.position.copy(light.position);
    camera.lookAt(point);
    camera.updateMatrixWorld();
    this.matrix.multiplyMatrices(bias, camera.projectionMatrix).multiply(camera.matrixWorldInverse).toArray(air.sunMatrix, index * 16);
  }

  update(size, focus, forward, keep = false) {
    // Moonlight behind rain clouds is too weak to draw a shadow anyone sees.
    const wanted = focus && this.sun.intensity > .014 ? size : 0;
    const resting = !wanted && keep && !!focus && this.size > 0;
    const fresh = !resting && this.resize(wanted) || this.resting && !resting;
    this.resting = resting;
    air.sunShadow[0] = wanted ? 1 : 0;
    if (!wanted) {
      // The sky sets the sun around the origin, so it has to aim there as well.
      this.sun.target.position.set(0, 0, 0);
      this.sun.target.updateMatrixWorld();
      sunDepth[0] = sunDepth[1] = null;
      ensurePlaceholders();
      return;
    }
    air.sunShadow[1] = 2 * near.half / this.size;
    air.sunShadow[2] = 2 * wide.half / this.size;
    this.place(this.sun, near, focus, forward, 0);
    if (fresh) this.frame = 0;
    if (this.frame++ % 5 === 0) this.place(this.far, wide, focus, forward, 1);
    if (fresh) {
      // The road mirror draws before the maps are filled for the first time.
      sunDepth[0] = sunDepth[1] = null;
      ensurePlaceholders();
    } else this.bind();
  }

  // Called right before the main view, whose pass fills the maps first.
  bind() {
    if (!this.size || this.resting) return;
    sunDepth[0] = this.sun.shadow.map.depthTexture;
    sunDepth[1] = this.far.shadow.map.depthTexture;
  }

  dispose() {
    this.resize(0);
    this.far.removeFromParent();
    this.far.target.removeFromParent();
    this.far.dispose();
  }
}
