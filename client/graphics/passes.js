import * as T from 'three';

// One oversized triangle for all full-screen work.
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class FullPass {
  constructor() {
    this.geometry = new T.BufferGeometry();
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new T.Mesh(this.geometry);
    this.mesh.frustumCulled = false;
    this.scene = new T.Scene().add(this.mesh);
    this.scene.matrixWorldAutoUpdate = false;
    this.materials = [];
  }
  material(uniforms, fragmentShader, options) {
    const material = new T.ShaderMaterial({
      uniforms, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...options,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    });
    this.materials.push(material);
    return material;
  }
  // Starts the shaders without waiting for them.
  compile(renderer, materials = this.materials) {
    for (const material of materials) {
      this.mesh.material = material;
      renderer.compile(this.scene, camera);
    }
  }
  render(renderer, material, target, face = 0, level = 0) {
    this.mesh.material = material;
    renderer.setRenderTarget(target, face, level);
    renderer.render(this.scene, camera);
  }
  dispose() {
    this.geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}

// Run screen passes without disturbing the shadow maps, XR or clear state.
export function isolated(renderer, work) {
  const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  const { enabled } = renderer.xr, { autoUpdate } = renderer.shadowMap, { autoClear } = renderer;
  renderer.xr.enabled = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  try { work(); } finally {
    renderer.setRenderTarget(target, face, level);
    renderer.xr.enabled = enabled;
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.autoClear = autoClear;
  }
}
