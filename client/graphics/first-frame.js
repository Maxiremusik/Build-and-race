import { Vector4 } from 'three';
import { Progress } from './assets.js';

// Brings a new world onto the GPU in small steps, so the loading screen in
// front of it stays alive. Browsers link shaders beside the page where they
// can. Many drivers still finish them only when they draw, so every material
// then draws once into a few pixels, a few at a time. The next ones wait for
// the GPU, because it also has to draw the loading screen.
const SPARE = 10, SIZE = 4;

export class FirstFrame {
  constructor(view, waitForFiles) {
    this.view = view;
    this.waitForFiles = waitForFiles;
    this.linked = this.drawn = this.shown = 0;
    this.batch = 2;
  }

  // Share of the loading bar. New shaders join on the way, but it never runs backwards.
  share(files) {
    const { programs } = this.view.renderer.info;
    const linked = programs.length ? this.linked / programs.length : 0;
    const drawn = this.materials ? this.drawn / this.materials.length : 0;
    return this.shown = Math.max(this.shown, .3 * files + .4 * linked + .3 * drawn);
  }

  // True while files are missing, shaders are being linked or the GPU is busy.
  waiting() {
    const { renderer, scene, camera, probe, colourPass, linked, arriving } = this.view;
    if (this.fence) {
      const gl = renderer.getContext();
      if (gl.clientWaitSync(this.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(this.fence);
      this.fence = null;
      const spent = performance.now() - this.sent;
      // Drivers build several at once, so tiny steps would only cost time.
      if (spent > 700) this.batch = Math.max(1, this.batch >> 1);
      else if (spent < 300) this.batch *= 2;
    }
    // Models bring materials of their own. They join when all files are there.
    if (this.missing === undefined || this.missing && !arriving) {
      this.missing = arriving;
      renderer.compile(scene, camera);
      probe.compile();
      colourPass?.compile();
    }
    const { programs } = renderer.info, end = performance.now() + SPARE;
    for (const program of programs) {
      if (linked.has(program)) continue;
      // Without the extension for it every shader reports ready, and asking
      // for its inputs waits. The spare time leaves room for the page.
      if (performance.now() > end || !program.isReady()) continue;
      program.getUniforms();
      linked.add(program);
      Progress.signs++;
    }
    this.linked = programs.filter(program => linked.has(program)).length;
    return this.linked < programs.length || this.waitForFiles && arriving > 0;
  }

  // Draws the next few materials. False when none is left.
  draw() {
    const { renderer, scene, camera, colourPass } = this.view;
    if (!this.materials) {
      const found = new Set();
      scene.traverseVisible(({ material }) => {
        for (const each of [material].flat()) if (each?.visible) found.add(each);
      });
      this.materials = [...found];
    }
    const next = new Set(this.materials.slice(this.drawn, this.drawn + this.batch));
    if (!next.size) return false;
    const resting = this.materials.filter(material => material.visible && !next.has(material));
    for (const material of resting) material.visible = false;
    // The buffers of the colour pass take the size of the screen with its first
    // full picture. Without them a corner of the canvas is enough.
    const viewport = renderer.getViewport(new Vector4());
    if (colourPass) renderer.setRenderTarget(colourPass.frame);
    else {
      renderer.setViewport(0, 0, SIZE, SIZE);
      renderer.setScissor(0, 0, SIZE, SIZE);
      renderer.setScissorTest(true);
    }
    try { renderer.render(scene, camera); } finally {
      for (const material of resting) material.visible = true;
      if (colourPass) renderer.setRenderTarget(null);
      else {
        renderer.setScissorTest(false);
        renderer.setViewport(viewport);
      }
    }
    const gl = renderer.getContext();
    this.sent = performance.now();
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.drawn += next.size;
    Progress.signs++;
    return true;
  }
}
