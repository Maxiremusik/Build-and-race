import * as T from 'three';
import { air, skyCubes } from './atmosphere.js';
import { skyCode } from './day-night.js';
import { studioCode } from './studio.js';
import { FullPass, isolated } from './passes.js';

// Reflections of the current sky. One small cube holds the sky itself, two
// more hold it blurred by roughness. The work is spread over many frames and
// both blurred cubes cross-fade, so neither time of day nor weather jumps.
const SOURCE = 64, SIZE = 32, LEVELS = 6;
const faces = [
  [[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]],
].map(([x, y, z]) => new T.Matrix3().set(x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]));

// Old drivers cannot draw into half floats. Their reflections stop at white.
export const hdrType = ({ extensions }) => extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float')
  ? T.HalfFloatType : T.UnsignedByteType;

export class SkyProbe {
  constructor(renderer, dome) {
    this.renderer = renderer;
    const options = { type: hdrType(renderer), minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    this.source = new T.WebGLCubeRenderTarget(SOURCE, { ...options, generateMipmaps: true });
    this.blurred = [0, 1].map(() => {
      const target = new T.WebGLCubeRenderTarget(SIZE, { ...options, generateMipmaps: false });
      target.texture.mipmaps = Array.from({ length: LEVELS }, () => ({}));
      return target;
    });
    this.pass = new FullPass();
    this.face = { value: new T.Matrix3() };
    this.indoor = false;
    this.studio = this.pass.material({ face: this.face }, `
      uniform mat3 face; varying vec2 vUv;
      ${studioCode}
      void main() { gl_FragColor = vec4(studio(normalize(face * vec3(vUv * 2. - 1., 1.))), 1.); }`);
    this.setSky(dome);
    this.rough = { value: 0 };
    this.blur = this.pass.material({ face: this.face, rough: this.rough, sky: { value: this.source.texture } }, `
      uniform mat3 face; uniform float rough; uniform samplerCube sky; varying vec2 vUv;
      void main() {
        vec3 n = normalize(face * vec3(vUv * 2. - 1., 1.));
        if (rough < .01) { gl_FragColor = vec4(min(textureLod(sky, n, 1.).rgb, vec3(24.)), 1.); return; }
        vec3 x = normalize(cross(abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), n)), y = cross(n, x);
        float a = rough * rough, a2 = a * a, total = 0.;
        vec3 sum = vec3(0.);
        for (int i = 0; i < 28; i++) {
          float u = (float(i) + .5) / 28., phi = float(i) * 2.399963;
          float c = sqrt((1. - u) / (1. + (a2 - 1.) * u)), s = sqrt(1. - c * c);
          vec3 h = x * (cos(phi) * s) + y * (sin(phi) * s) + n * c;
          vec3 l = reflect(-n, h);
          float d = dot(n, l);
          if (d <= 0.) continue;
          float q = c * c * (a2 - 1.) + 1., pdf = a2 / (3.14159 * q * q) * .25;
          float level = .5 * log2(1. / (28. * pdf) / (4. * 3.14159 / ${6 * SOURCE * SOURCE}.)) + 1.;
          sum += min(textureLod(sky, l, max(1., level)).rgb, vec3(24.)) * d;
          total += d;
        }
        gl_FragColor = vec4(sum / max(total, .001), 1.);
      }`);
    this.front = 0;
    this.step = 0;
    this.complete = false;
    // The browser may take the graphics memory away and give it back empty.
    this.onRestored = () => { this.complete = false; };
    renderer.domElement.addEventListener('webglcontextrestored', this.onRestored);
    air.skyMix[2] = LEVELS - 1;
  }

  setSky(dome) {
    this.sky?.dispose();
    this.sky = this.pass.material({ ...dome.material.uniforms, face: this.face }, `
      uniform mat3 face; varying vec2 vUv;
      #include <fog_pars_fragment>
      ${skyCode}
      void main() {
        vec3 ray = normalize(face * vec3(vUv * 2. - 1., 1.));
        vec3 col = skyRadiance(ray, 0.);
        float thick = haze.w / hazeShape.x / max(ray.y + .02, .004);
        col = mix(haze.rgb, col, exp(-min(thick, 60.)));
        // Trees, hills or towers around the course put an edge into the paint.
        float a = atan(ray.x, ray.z);
        float edge = skyline * (.45 + .55 * texture(noiseMap, vec2(a * .6, .37)).r + .5 * (texture(noiseMap, vec2(a * 3.1, .81)).g - .5));
        vec3 land = mix(ground * .62, haze.rgb, .30);
        col = mix(land, col, smoothstep(-.012, .012, ray.y - edge));
        vec3 near = ground * mix(1.15, .55, smoothstep(0., .9, -ray.y));
        col = mix(col, near, smoothstep(.02, -.05, ray.y));
        gl_FragColor = vec4(col, 1.);
      }`);
    this.dome = dome;
    this.complete = false;
  }

  compile() { this.pass.compile(this.renderer, [this.indoor ? this.studio : this.sky, this.blur]); }

  work(step) {
    const { pass, renderer } = this, back = this.blurred[1 - this.front];
    if (step < 6) {
      this.face.value.copy(faces[step]);
      this.source.texture.generateMipmaps = step === 5;
      pass.render(renderer, this.indoor ? this.studio : this.sky, this.source, step);
      return;
    }
    const level = Math.floor((step - 6) / 6), face = (step - 6) % 6;
    this.face.value.copy(faces[face]);
    this.rough.value = level / (LEVELS - 1);
    pass.render(renderer, this.blur, back, face, level);
  }

  update(tasks = 2, indoor = false) {
    const steps = 6 + LEVELS * 6, fade = 14;
    if (indoor !== this.indoor) this.complete = false;
    this.indoor = indoor;
    this.dome.onBeforeRender();
    isolated(this.renderer, () => {
      if (!this.complete) {
        for (let i = 0; i < steps; i++) this.work(i);
        this.front = 1 - this.front;
        this.step = 0;
        this.complete = true;
        this.blend = 1;
        this.old = this.front;
      } else if (indoor) {
        // Studio light never changes.
      } else if (this.step < steps) {
        for (let i = 0; i < tasks && this.step < steps; i++) this.work(this.step++);
        if (this.step >= steps) {
          this.old = this.front;
          this.front = 1 - this.front;
          this.blend = 0;
        }
      } else {
        this.blend += 1 / fade;
        if (this.blend >= 1) {
          this.blend = 1;
          this.old = this.front;
          this.step = 0;
        }
      }
    });
    // While the next cube is drawn, only the finished one may be sampled.
    skyCubes[0] = this.blurred[this.old].texture;
    skyCubes[1] = this.blurred[this.front].texture;
    air.skyMix[0] = this.blend;
    air.skyMix[3] = 1;
  }

  dispose() {
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onRestored);
    this.pass.dispose();
    this.source.dispose();
    for (const target of this.blurred) target.dispose();
  }
}
