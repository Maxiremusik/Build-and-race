import * as T from 'three';
import { air, airFragment, airUniforms } from './atmosphere.js';
import { FullPass, isolated } from './passes.js';

// HDR frame, contact shading, bloom and the final grade. The scene is stored
// as c / (1 + peak) so that multisampled edges next to the sun stay smooth.
const open = 'vec3 open(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .0006); }';

export class FrameChain {
  constructor(renderer, { samples = 4, shading = false } = {}) {
    this.renderer = renderer;
    this.shading = shading;
    const half = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    this.frame = new T.WebGLRenderTarget(4, 4, { ...half, depthBuffer: true, samples });
    if (shading) {
      this.frame.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
      this.contact = [0, 1].map(() => new T.WebGLRenderTarget(2, 2, { ...half, type: T.UnsignedByteType }));
    }
    this.levels = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(2, 2, half));
    this.pass = new FullPass();
    const value = v => ({ value: v }), texel = this.texel = value(new T.Vector2()), source = this.source = value(null);
    this.down = this.pass.material({ source, texel, first: this.first = value(true) }, `
      uniform sampler2D source; uniform vec2 texel; uniform bool first; varying vec2 vUv;
      ${open}
      vec3 take(vec2 o) {
        vec3 c = texture(source, vUv + o * texel).rgb;
        if (!first) return c;
        c = min(open(c), vec3(40.));
        float peak = max(c.r, max(c.g, c.b));
        return c * smoothstep(.75, 2.6, peak) / (1. + .12 * peak);
      }
      void main() {
        vec3 c = .25 * (take(vec2(-.5)) + take(vec2(.5)) + take(vec2(.5, -.5)) + take(vec2(-.5, .5))) * .5;
        c += .125 * (take(vec2(-1.5, 0.)) + take(vec2(1.5, 0.)) + take(vec2(0., 1.5)) + take(vec2(0., -1.5)));
        gl_FragColor = vec4(c, 1.);
      }`);
    this.up = this.pass.material({ source, texel }, `
      uniform sampler2D source; uniform vec2 texel; varying vec2 vUv;
      void main() {
        vec3 c = 4. * texture(source, vUv).rgb;
        for (int i = 0; i < 4; i++) {
          vec2 side = i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.);
          vec2 corner = vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.);
          c += 2. * texture(source, vUv + side * texel).rgb + texture(source, vUv + corner * texel).rgb;
        }
        gl_FragColor = vec4(c / 16. * .82, 1.);
      }`, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation });
    if (shading) this.makeContact();
    this.finish = this.pass.material({
      ...airUniforms(), frame: value(this.frame.texture), glow: value(this.levels[0].texture),
      contact: value(this.contact?.[0].texture ?? null), texel, speed: this.speed = value(0), size: this.size = value(new T.Vector2()),
    }, `
      ${airFragment}
      uniform sampler2D frame, glow, contact; uniform vec2 size; uniform float speed; varying vec2 vUv;
      ${open}
      vec3 take(vec2 uv) {
        vec3 c = open(texture(frame, uv).rgb);
        ${shading ? 'c *= texture(contact, uv).r;' : ''}
        return c;
      }
      void main() {
        vec2 d = vUv - .5;
        vec3 c = take(vUv);
        ${shading ? `
        // Only the outer edge of a fast frame smears. The road stays sharp.
        float smear = speed * smoothstep(.30, 1.1, dot(d, d) * 2.4);
        if (smear > .003) {
          float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          for (int i = 1; i < 6; i++) c += take(vUv - d * smear * (float(i) - jitter) * .006);
          c /= 6.;
        }` : ''}
        c += texture(glow, vUv).rgb * .085;
        c *= 1. - .30 * smoothstep(.16, .95, dot(d, d) * 1.7);
        c = encodeSRGB(film(c));
        float grain = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        gl_FragColor = vec4(c + (grain - .5) / 255., 1.);
      }`);
  }

  // Horizon search in eight directions at half resolution, then a small blur
  // that respects depth. Normals come from the depth buffer.
  makeContact() {
    const value = v => ({ value: v });
    this.lens = value(new T.Vector4());
    const common = `
      uniform highp sampler2D depth; uniform vec4 lens; uniform vec2 pixel; varying vec2 vUv;
      float viewZ(vec2 uv) { return lens.x * lens.y / (lens.y - texture(depth, uv).r * (lens.y - lens.x)); }`;
    this.pixel = value(new T.Vector2());
    this.search = this.pass.material({ depth: value(this.frame.depthTexture), lens: this.lens, pixel: this.pixel }, `
      ${common}
      // Read from the middle of a texel. On its border the depth of one row and
      // the place of the next would tilt a level road.
      vec3 at(vec2 uv) {
        vec2 full = vec2(textureSize(depth, 0));
        uv = (floor(uv * full - .25) + .5) / full;
        float z = viewZ(uv); return vec3((uv * 2. - 1.) * lens.zw * z, -z); }
      void main() {
        vec3 p = at(vUv);
        if (-p.z > 90.) { gl_FragColor = vec4(1.); return; }
        vec3 l = p - at(vUv - vec2(pixel.x, 0.)), r = at(vUv + vec2(pixel.x, 0.)) - p;
        vec3 b = p - at(vUv - vec2(0., pixel.y)), t = at(vUv + vec2(0., pixel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float turn = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        float reach = .85 + .012 * -p.z, radius = min(.12, reach / (-p.z * lens.w * 2.)), sum = 0.;
        for (int i = 0; i < 8; i++) {
          float a = (float(i) + turn) * .7853982;
          vec2 dir = vec2(cos(a) * lens.w / lens.z, sin(a)) * radius;
          float top = .06;
          for (int k = 1; k <= 3; k++) {
            float f = (float(k) - .6 * fract(turn * 7.3 + float(i) * .37)) / 3.;
            vec3 v = at(vUv + dir * f * f) - p;
            float len = length(v);
            top = max(top, dot(v, n) / max(len, .001) * (1. - smoothstep(.55 * reach, reach, len)));
          }
          sum += top - .06;
        }
        float ao = clamp(1. - sum / 8. * 1.55, 0., 1.);
        gl_FragColor = vec4(mix(ao * ao * .35 + ao * .65, 1., smoothstep(45., 90., -p.z)));
      }`);
    this.smooth = this.pass.material({ depth: value(this.frame.depthTexture), lens: this.lens, pixel: this.pixel, source: this.source, along: this.along = value(new T.Vector2()) }, `
      ${common} uniform sampler2D source; uniform vec2 along;
      void main() {
        float z = viewZ(vUv), sum = texture(source, vUv).r, total = 1.;
        for (int i = -3; i <= 3; i++) {
          if (i == 0) continue;
          vec2 uv = vUv + along * pixel * float(i);
          float w = exp(-abs(viewZ(uv) - z) * 9. / z) * (1. - abs(float(i)) * .2);
          sum += texture(source, uv).r * w;
          total += w;
        }
        gl_FragColor = vec4(sum / total);
      }`);
  }

  compile() { this.pass.compile(this.renderer); }

  resize(width, height) {
    if (this.frame.width === width && this.frame.height === height) return;
    this.frame.setSize(width, height);
    this.contact?.forEach(target => target.setSize(Math.ceil(width / 2), Math.ceil(height / 2)));
    this.levels.forEach((target, i) => target.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
  }

  draw(scene, camera, speed = 0) {
    const { renderer, pass, levels, frame } = this;
    const { width, height } = renderer.domElement;
    this.resize(width, height);
    air.present[0] = 1;
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    air.present[0] = 2;
    isolated(renderer, () => {
      if (this.shading) {
        const tan = Math.tan(camera.fov * Math.PI / 360);
        this.lens.value.set(camera.near, camera.far, tan * camera.aspect, tan);
        this.pixel.value.set(1 / this.contact[0].width, 1 / this.contact[0].height);
        pass.render(renderer, this.search, this.contact[0]);
        this.source.value = this.contact[0].texture;
        this.along.value.set(1, 0);
        pass.render(renderer, this.smooth, this.contact[1]);
        this.source.value = this.contact[1].texture;
        this.along.value.set(0, 1);
        pass.render(renderer, this.smooth, this.contact[0]);
      }
      let from = frame;
      for (const [i, level] of levels.entries()) {
        this.first.value = i === 0;
        this.source.value = from.texture;
        this.texel.value.set(1 / from.width, 1 / from.height);
        pass.render(renderer, this.down, level);
        from = level;
      }
      for (let i = levels.length - 1; i > 0; i--) {
        this.source.value = levels[i].texture;
        this.texel.value.set(1 / levels[i].width, 1 / levels[i].height);
        pass.render(renderer, this.up, levels[i - 1]);
      }
      this.speed.value = speed;
      pass.render(renderer, this.finish, null);
    });
    renderer.setRenderTarget(null);
  }

  dispose() {
    this.frame.depthTexture?.dispose();
    this.frame.dispose();
    this.contact?.forEach(target => target.dispose());
    for (const target of this.levels) target.dispose();
    this.pass.dispose();
  }
}
