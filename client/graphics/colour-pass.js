import * as T from 'three';

const vertexShader = `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Extract light into a quarter-size buffer. Filter only bright samples so
// silhouettes, road markings and the instruments keep their sharp edges.
const highlights = `
  varying vec2 coord;
  uniform sampler2D frame;
  uniform vec2 stepUV;
  void main() {
    vec3 light = vec3(0.);
    for (int y = -1; y <= 1; ++y)
      for (int x = -1; x <= 1; ++x) {
        vec3 c = texture2D(frame, coord + vec2(x, y) * stepUV * .43).rgb;
        float peak = max(c.r, max(c.g, c.b));
        light += c * smoothstep(.40, .98, peak);
      }
    gl_FragColor = vec4(light / 9., 1.);
  }`;

const composite = `
  varying vec2 coord;
  uniform sampler2D frame, bright;
  uniform float daylight;
  uniform vec2 stepUV;
  void main() {
    vec3 col = texture2D(frame, coord).rgb;
    vec3 glow = texture2D(bright, coord).rgb * 2.;
    for (int i = 0; i < 8; ++i) {
      float angle = float(i) * 2.4;
      vec2 offset = vec2(cos(angle), sin(angle)) * sqrt(float(i + 1));
      glow += texture2D(bright, coord + stepUV * offset).rgb;
    }
    vec2 d = 2. * coord - 1.;
    float vignette = 1. - .21 * smoothstep(.24, 1.85, dot(d,d));
    col = pow(col, vec3(1.09)) * 1.09;
    col += vec3(.002, .004, .008) * (1. - col);
    col = (col + glow * mix(.032, .012, daylight)) * vignette;
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
  }`;

// Only used by the flat High preset. Keep the DOM overlays out of the pass.
export class ColourPass {
  constructor() {
    this.frame = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace, samples: 2 });
    this.bright = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.camera = new T.Camera();
    const uniforms = {
      frame: { value: this.frame.texture },
      bright: { value: this.bright.texture },
      daylight: { value: 1 },
      stepUV: { value: new T.Vector2() },
    };
    const material = fragmentShader => new T.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false,
    });
    this.extract = material(highlights);
    this.combine = material(composite);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.extract);
    this.quad.frustumCulled = false;
  }

  draw(renderer, scene, camera, daylight) {
    this.combine.uniforms.daylight.value = daylight;
    const { width, height } = renderer.domElement;
    this.frame.setSize(width, height);
    this.bright.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
    this.extract.uniforms.stepUV.value.set(1 / this.bright.width, 1 / this.bright.height);
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.frame);
      renderer.render(scene, camera);
      renderer.setRenderTarget(this.bright);
      this.quad.material = this.extract;
      renderer.render(this.quad, this.camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
    this.quad.material = this.combine;
    renderer.render(this.quad, this.camera);
  }

  dispose() {
    this.frame.dispose();
    this.bright.dispose();
    this.extract.dispose();
    this.combine.dispose();
    this.quad.geometry.dispose();
  }
}
