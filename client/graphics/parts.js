import * as T from 'three';
import { weatherNoise } from './weather.js';
import { Form } from './worlds/forms.js';

// Gates and obstacles that players place on their own courses. Everything is
// modelled in metres and fills the shape the physics collides with, so a part
// looks as wide as it is.
const partFinish = {
  plain: 0, metal: 1, glow: 2, rubber: 3, stripes: 4, concrete: 5, beacon: 6, fan: 7, jump: 8, heat: 9, plate: 10, vinyl: 11,
};

export class Kit extends Form {
  constructor(lean, finish) {
    super(lean);
    this.finish = finish;
    this.skin('#ffffff');
  }
  skin(colour, kind = 'plain') {
    const hex = new T.Color(colour).getHex();
    this.paint = [hex >> 16 & 255, hex >> 8 & 255, hex & 255, this.finish?.[kind] ?? 0];
    return this;
  }
  // Tyres, rims and flat rings keep their hole.
  ring(...shape) {
    const skin = this.skinOver;
    this.skinOver = (rows, options) => skin.call(this, rows, { ...options, caps: false });
    this.lathe(...shape);
    delete this.skinOver;
    return this;
  }
}

// One program for all parts. `alert` is 0 at rest, 1 while a part warns and 2
// while it is dangerous. Lamps and heated floors react to both, plates and
// striped beams light up as a whole while they warn.
function partMaterial(p, alert = 0, flat = false) {
  const key = 'part-' + alert + flat;
  if (p.materials.has(key)) return p.materials.get(key);
  const material = new T.MeshStandardMaterial({ polygonOffset: flat, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const f = partFinish;
  material.defines = { STANDARD: '' };
  if (p.store?.light) material.defines.LEAN = 1;
  material.customProgramCacheKey = () => 'part';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { grain: { value: weatherNoise(p) }, alert: { value: alert } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 paint;
        varying vec3 vPart, vPaint, vSide;
        flat varying int vKind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // Sliding walls are stretched. Their pattern stays in metres.
        vPart = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        vSide = normal;
        vPaint = pow(paint.rgb, vec3(2.2));
        vKind = int(paint.a * 255. + .5);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D grain;
        uniform float alert;
        varying vec3 vPart, vPaint, vSide;
        flat varying int vKind;
        vec3 glowing = vec3(0.);
        float line(float at, float half_) { float w = fwidth(at) + .0005; return smoothstep(half_ + w, half_ - w, abs(at)) * min(1., 2. * half_ / w); }
        float bars(float at, float share) { float w = fwidth(at) + .0005, q = abs(fract(at) - .5) * 2.; return mix(share, smoothstep(1. - share + w * 2., 1. - share - w * 2., 1. - q), smoothstep(.7, .25, w)); }
        // Painted chevron pointing along +y, two metres wide per arm.
        float chevron(vec2 at, float arm, float thick) { return line(at.y + abs(at.x) * .55, thick) * step(abs(at.x), arm); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 streaks = texture2D(grain, vec2((vPart.x + vPart.z) * .23, vPart.y * .07)).rgb;
        vec3 spots = texture2D(grain, (vPart.xz + vPart.y * vec2(.61, .37)) * .31).rgb;
        float soil = clamp(streaks.r * .7 + spots.r * .5 - .25, 0., 1.), clock = climate.z;
        vec3 tone = vPaint;
        float gloss = .42, steel = 0., dirt = .38;
        if (vKind == ${f.metal}) { gloss = .30; steel = .85; dirt = .30; }
        else if (vKind == ${f.rubber}) { gloss = .84; dirt = .22; }
        else if (vKind == ${f.concrete}) { gloss = .90; dirt = .75; tone *= .86 + .28 * spots.g; }
        else if (vKind == ${f.vinyl}) { gloss = .36 + .1 * spots.g; dirt = .30; }
        else if (vKind == ${f.glow}) { glowing = tone * mix(3.4, 1.5, climate.w); tone *= .3; dirt = 0.; }
        else if (vKind == ${f.beacon}) {
          float beat = alert > 1.5 ? 1. : alert > .5 ? step(.5, fract(clock * 4. + .5)) : .05;
          glowing = mix(vec3(1., .42, .04), vec3(1., .07, .03), step(1.5, alert)) * beat * mix(5., 3.2, climate.w);
          tone = mix(vec3(.16, .06, .02), tone, .3); gloss = .12; dirt = .1;
        } else if (vKind == ${f.stripes}) {
          float way = (vPart.x + (abs(vSide.y) > .6 ? vPart.z : abs(vSide.x) > .6 ? vPart.y + vPart.z : vPart.y)) / .78;
          tone = mix(vec3(.016, .017, .02), tone, bars(way, .5));
          gloss = .38;
        } else if (vKind == ${f.plate}) {
          // Raised lozenges of a checker plate.
          vec2 q = vPart.xz * 9., w = fwidth(q);
          vec2 cell = floor(q); q = fract(q) - .5;
          if (mod(cell.x + cell.y, 2.) > .5) q = q.yx;
          float lozenge = smoothstep(.16, .08, length(q * vec2(.36, 1.4))) * smoothstep(.6, .15, max(w.x, w.y));
          tone *= .82 + .55 * lozenge;
          steel = .7; gloss = .46 - .14 * lozenge; dirt = .5;
        } else if (vKind == ${f.fan}) {
          // Three pairs of rotors under a grille push the air towards +x.
          vec2 q = vec2(mod(vPart.x + 4.68, 3.12) - 1.56, mod(vPart.z + 3.12, 3.12) - 1.56);
          float r = length(q), a = atan(q.y, q.x) + r * .55 - clock * 9., shaft = smoothstep(1.46, 1.40, r);
          float blade = bars(a * .7958, .52) * shaft * step(.24, r);
          vec3 deep = mix(vec3(.006, .012, .014), vec3(.09, .13, .14), blade);
          deep += vec3(.02, .24, .28) * smoothstep(1.1, 1.46, r) * shaft;
          float mesh = max(max(bars(vPart.x * 7., .16), line(r - .24, .05)), max(line(r - .82, .02), line(r - 1.43, .05)));
          tone = mix(deep, vec3(.20, .23, .25), max(mesh, 1. - shaft));
          steel = .5 * max(mesh, 1. - shaft); gloss = .44;
          float flow = fract(clock * .9 + .5), mark = 0.;
          for (int i = -1; i < 2; i++) mark = max(mark, chevron(vec2(vPart.z, vPart.x - float(i) * 3.12 - .3 - .9 * flow), 1.15, .10));
          glowing = vec3(.10, .95, .92) * (mark * mix(1.9, 1.15, climate.w) * smoothstep(0., .2, flow) * smoothstep(1., .7, flow) + .22 * smoothstep(1.32, 1.46, r) * shaft);
        } else if (vKind == ${f.jump}) {
          float wave = fract(clock * 1.4), mark = 0., ring = 0.;
          for (int i = 0; i < 3; i++) {
            float m = chevron(vec2(vPart.x, vPart.z - 1.05 + float(i) * .98 - .55), 2.4, .15);
            mark = max(mark, m); ring += m * smoothstep(.45, 0., abs(fract(wave + float(i) * .28) - .5));
          }
          tone = mix(vec3(.045, .05, .055), vec3(.75, .46, .05), mark) * (.85 + .25 * spots.g);
          float seam = max(line(abs(vPart.x) - 2.66, .012), line(vPart.z, .008));
          tone *= 1. - .7 * seam; gloss = .36; steel = .35 * (1. - mark);
          glowing = vec3(1., .56, .07) * (mark * .35 + ring * 1.5) * mix(2., 1.1, climate.w);
        } else if (vKind == ${f.heat}) {
          // Heating coils in a steel tray.
          float turn = vPart.z + .055 * sin(vPart.x * 5.2), coil = bars(turn / .37, .34), core = bars(turn / .37, .16);
          float ember = .72 + .5 * texture2D(grain, vPart.xz * .22 + clock * vec2(.03, .05)).r;
          tone = mix(vec3(.022, .023, .026), vec3(.17, .15, .14), coil) * (.8 + .4 * spots.g);
          gloss = mix(.7, .42, coil); steel = .4;
          // Yellow warns, red resets the car. Both read without the blinking.
          if (alert > 1.5) glowing = (vec3(.95, .03, .01) * coil + vec3(.55, .10, .02) * core + vec3(.12, .002, .001)) * ember * mix(.75, .42, climate.w);
          else if (alert > .5) glowing = (vec3(.85, .60, .02) * coil + vec3(.20, .14, 0.)) * (.55 + .45 * step(.5, fract(clock * 4. + .5))) * mix(.8, .45, climate.w);
        }
        if (alert > .5 && alert < 1.5 && (vKind == ${f.plate} || vKind == ${f.stripes})) {
          tone = mix(tone, vec3(1., .72, .02), .85);
          dirt = .1; steel = 0.;
          glowing += vec3(.62, .40, 0.) * mix(.55, .30, climate.w);
        }
        diffuseColor.rgb = tone * (1. - dirt * soil * .8);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Headlights a few metres away shall not burn out the white paint.
        reflectedLight.directDiffuse /= 1. + .9 * max(0., max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.b) - .5);`)
      .replace('#include <roughnessmap_fragment>', `
        #ifdef LEAN
          // Without fine bumps this noise would show as pale mottling.
          spots.g = .4;
        #endif
        float roughnessFactor = clamp(gloss + (spots.g - .4) * .2 + dirt * soil * .2, .06, 1.);
        roughnessFactor = mix(roughnessFactor, .14, climate.x * .7);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = steel;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = glowing;');
  };
  p.materials.set(key, material);
  return material;
}

function shape(p, name, draw) {
  const key = 'part/' + name;
  if (!p.geometries.has(key)) {
    const kit = new Kit(!!p.store?.light, partFinish);
    draw(kit);
    const geometry = kit.build();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    p.geometries.set(key, geometry);
  }
  return p.geometries.get(key);
}

// Truss gantry over start, finish and checkpoints. Its beam hangs between the
// two chase cameras, so neither of them ever drives through it.
export const GANTRY = 4.44;
function arch(k, accent, trim) {
  const chrome = '#b4bbc1';
  k.both(() => {
    k.skin('#6f767c', 'concrete').box(5.24, .20, 0, .86, .40, 1.16, .05);
    k.skin(accent, 'stripes').box(5.24, .435, 0, .80, .07, 1.10, .02);
    k.skin(chrome, 'metal');
    for (const x of [5.02, 5.42]) for (const z of [-.2, .2]) k.tube([[x, .46, z], [x, 4.82, z]], .034, 6);
    for (const x of [5.02, 5.42]) k.lattice([x, .5, -.2], [x, 4.06, -.2], [x, .5, .2], [x, 4.06, .2], 8, .022);
    for (const z of [-.2, .2]) k.lattice([5.02, .5, z], [5.02, 4.06, z], [5.42, .5, z], [5.42, 4.06, z], 8, .022);
    // Banner on the outside, away from the ideal line.
    k.skin(accent, 'vinyl').box(5.50, 2.22, 0, .05, 3.05, .52, .012);
    k.skin(trim, 'vinyl').box(5.53, 3.42, 0, .02, .34, .50).box(5.53, 1.02, 0, .02, .16, .50);
    k.skin(accent, 'glow').box(5.0, 2.34, -.225, .035, 3.4, .02).box(5.0, 2.34, .225, .035, 3.4, .02);
  });
  k.skin('#1a1d22').box(0, 4.44, 0, 11.0, .70, .40, .03);
  k.skin(chrome, 'metal');
  for (const z of [-.23, .23]) k.box(0, 4.805, z, 11.0, .05, .05).box(0, 4.075, z, 11.0, .05, .05);
  k.skin(accent, 'glow').box(0, 4.062, 0, 10.0, .02, .10);
  for (const z of [-1, 1]) for (const side of [-1, 1]) {
    k.skin(accent, 'vinyl').box(side * 4.52, 4.44, z * .215, 1.72, .62, .03, .008);
    // Racing check beside the name.
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++)
      if ((i + j) % 2) k.skin(trim, 'vinyl').box(side * (3.80 + i * .205), 4.235 + j * .205, z * .234, .205, .205, .01);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 1.72;
    k.skin('#22262b').box(x, 4.94, 0, .34, .2, .34, .03).skin('#fff3dc', 'glow').box(x, 4.945, -.18, .27, .13, .012).box(x, 4.945, .18, .27, .13, .012);
  }
}

const draw = {
  spinner(k) {
    // Hub, steel core and padded sleeves: 9.2 x .55 x .62 metres.
    k.skin('#5d646b', 'metal').lathe(0, -.76, 0, [[.30, 0], [.30, .08], [.2, .14], [.2, .54]], 18);
    k.both(() => {
      k.skin('#d8481f', 'stripes').box(2.55, 0, 0, 3.3, .55, .62, .10);
      k.skin('#e9e5da', 'vinyl').box(.62, 0, 0, .56, .53, .60, .09);
      k.skin('#1c1e21', 'rubber').box(4.4, 0, 0, .40, .55, .62, .12);
      k.skin('#ffb04a', 'beacon').box(4.18, .278, 0, .1, .02, .34);
      k.skin('#aeb5bb', 'metal');
      for (const x of [.32, .92, 4.21]) k.box(x, 0, 0, .05, .555, .625, .09);
    });
    k.skin('#8d959c', 'metal').lathe(0, .2, 0, [[.31, 0], [.31, .10], [.26, .15], [.1, .17]], 20).skin('#ffb04a', 'glow').lathe(0, .37, 0, [[.1, 0], [.1, .05], [.04, .08]], 12);
  },
  hammerPost(k) {
    k.skin('#66707a').box(0, 0, .175, .28, 5.24, .07, .01).box(0, 0, -.175, .28, 5.24, .07, .01).box(0, 0, 0, .09, 5.24, .3);
    for (let i = 0; i < 6; i++) k.box(0, -2.2 + i * .88, 0, .27, .03, .3);
    k.skin('#e8a51f', 'stripes').box(0, -1.92, 0, .28, 1.4, .42, .02);
    k.skin('#6f767c', 'concrete').box(0, -2.55, 0, .52, .14, .74, .02);
  },
  hammerBeam(k) {
    k.skin('#66707a').box(0, .125, 0, 10.56, .07, .42, .01).box(0, -.125, 0, 10.56, .07, .42, .01).box(0, 0, 0, 10.56, .2, .1);
    for (let i = 0; i < 13; i++) k.box(-4.8 + i * .8, 0, 0, .03, .2, .4);
    k.skin('#d8481f').box(0, .12, 0, 1.0, .52, .56, .05).skin('#aeb5bb', 'metal');
    k.at([0, 0, 0], [0, Math.PI / 2], () => k.lathe(0, -.34, 0, [[.16, 0], [.16, .68], [.08, .72]], 16));
    k.skin('#ffb04a', 'glow').box(-.7, .22, 0, .12, .1, .2).box(.7, .22, 0, .12, .1, .2);
  },
  hammerArm(k) {
    k.skin('#b6bdc3', 'metal').tube([[0, -2.25, 0], [0, 2.25, 0]], .085, 12);
    k.skin('#d8481f', 'stripes').box(0, -1.2, 0, .23, 1.1, .23, .03);
    k.skin('#5d646b', 'metal').box(0, 2.1, 0, .23, .3, .23, .03).box(0, -2.0, 0, .23, .4, .23, .03);
  },
  hammer(k) {
    // Padded drum, 1.95 metres wide and 1.5 high.
    k.skin('#d8481f', 'vinyl').lathe(0, 0, 0, [[.80, -.75], [.93, -.70], [.975, -.58], [.975, -.26]], 30);
    k.skin('#efeadd', 'vinyl').lathe(0, 0, 0, [[.975, -.26], [.975, .26]], 30);
    k.skin('#d8481f', 'vinyl').lathe(0, 0, 0, [[.975, .26], [.975, .58], [.93, .70], [.80, .75]], 30);
    k.skin('#1c1e21', 'rubber').ring(0, 0, 0, [[.976, -.31], [.985, -.29], [.985, -.23], [.976, -.21]], 30).ring(0, 0, 0, [[.976, .21], [.985, .23], [.985, .29], [.976, .31]], 30);
    k.skin('#aeb5bb', 'metal').lathe(0, .75, 0, [[.42, 0], [.40, .05], [.16, .09], [.16, .2]], 18).lathe(0, -.752, 0, [[.4, 0], [.4, .004]], 18);
    for (let i = 0; i < 8; i++) k.lathe(.60 * Math.sin(i * Math.PI / 4), .748, .60 * Math.cos(i * Math.PI / 4), [[.04, 0], [.04, .025], [.02, .03]], 6);
  },
  // Unit length, stretched along the road by the physics. Height and depth
  // are in the numbers already.
  wall(k) {
    k.skin('#d8481f', 'stripes').box(0, 0, 0, 1, 1.52 / 1.8, .84);
    k.skin('#4a525a').box(0, .46, 0, 1, .08, 1).box(0, -.46, 0, 1, .08, 1);
    k.skin('#efeadd', 'vinyl').box(0, .16, 0, 1, .13, .87);
  },
  wallEnd(k) {
    k.skin('#1c1e21', 'rubber').box(0, 0, 0, .16, 1.8, .7, .04);
    k.skin('#ffb04a', 'glow').box(0, .42, .352, .07, .62, .006).box(0, .42, -.352, .07, .62, .006);
  },
  gate(k) {
    // Ten metre lifting beam.
    k.skin('#e8a51f', 'stripes').box(0, -.02, 0, 9.7, .74, .56, .04);
    k.skin('#4a525a').box(0, .46, 0, 10, .18, .7, .03).box(0, -.47, 0, 10, .16, .7, .03);
    for (let i = 0; i < 7; i++) k.box(-4.5 + i * 1.5, 0, 0, .09, .86, .62, .01);
    k.both(() => k.skin('#1c1e21', 'rubber').box(4.93, 0, 0, .14, 1.0, .68, .03));
    for (const z of [-1, 1]) for (const x of [-3.75, 0, 3.75])
      k.skin('#17191c').box(x, .0, z * .29, .5, .3, .06, .02).skin('#ffb04a', 'beacon').box(x, .0, z * .325, .4, .2, .015);
  },
  gateFrame(k) {
    k.both(() => {
      k.skin('#66707a').box(5.30, 2.5, .27, .34, 5.0, .1, .01).box(5.30, 2.5, -.27, .34, 5.0, .1, .01).box(5.43, 2.5, 0, .08, 5.0, .5);
      k.skin('#e8a51f', 'stripes').box(5.32, .62, 0, .40, 1.2, .68, .02);
      k.skin('#6f767c', 'concrete').box(5.32, .1, 0, .74, .2, 1.0, .03);
      k.skin('#aeb5bb', 'metal').tube([[5.30, .3, 0], [5.30, 4.9, 0]], .05, 8);
    });
    k.skin('#66707a').box(0, 5.02, 0, 11.2, .26, .5, .02).skin('#d8481f').box(4.7, 5.2, 0, .7, .3, .44, .04);
  },
  bollard(k) {
    k.skin('#c8ced3', 'metal').lathe(0, 0, 0, [[.43, 0], [.45, .02], [.45, 1.17], [.41, 1.25]], 24);
    k.skin('#d8481f', 'vinyl').ring(0, 0, 0, [[.452, .52], [.452, .92]], 24);
    k.skin('#efeadd', 'vinyl').ring(0, 0, 0, [[.453, .66], [.453, .78]], 24);
    k.skin('#ffb04a', 'beacon').lathe(0, 0, 0, [[.41, 1.25], [.40, 1.31], [.30, 1.35]], 24);
    k.skin('#2b2f35', 'metal').lathe(0, 1.349, 0, [[.29, 0], [.29, .001]], 16);
  },
  bollardWell(k) {
    k.skin('#30353b', 'metal').ring(0, 0, 0, [[.46, .004], [.47, .016], [.70, .016], [.72, .003]], 24);
    for (let i = 0; i < 8; i++) k.skin('#e8a51f').at([0, .018, 0], [i * Math.PI / 4], () => k.box(.585, 0, 0, .17, .004, .12));
  },
  bumper(k) {
    // Tyre stack in a belt, 2 metres wide and 1.4 high.
    for (let i = 0; i < 4; i++) {
      const y = -.7 + i * .35;
      k.skin('#191a1c', 'rubber').ring(0, y, 0, [[.86, .0], [.95, .02], [.995, .08], [1, .17], [.995, .27], [.95, .33], [.86, .35]], 34, { crease: .6 });
    }
    k.skin('#d8481f', 'vinyl').ring(0, 0, 0, [[1.0, -.36], [1.0, .36]], 34);
    for (let i = 0; i < 8; i++) k.skin('#efeadd', 'vinyl').ring(0, 0, 0, [[1.0004, -.34], [1.0004, .34]], 5, { from: i * Math.PI / 4, turn: Math.PI / 8 });
    k.skin('#2b2f35').lathe(0, .66, 0, [[.9, 0], [.86, .035]], 30).skin('#d8481f', 'vinyl').lathe(0, .69, 0, [[.55, 0], [.5, .008]], 24).skin('#ffb04a', 'glow').ring(0, .695, 0, [[.62, 0], [.7, .004]], 28);
  },
  trapdoor(k) {
    k.skin('#6d757c', 'plate').box(-2.48, 0, 0, 4.88, .32, 7.4).box(2.48, 0, 0, 4.88, .32, 7.4);
    k.skin('#e8a51f', 'stripes').box(0, .002, 3.62, 9.96, .318, .36).box(0, .002, -3.62, 9.96, .318, .36);
    k.skin('#2b2f35', 'metal').box(0, -.02, 0, .1, .28, 7.4);
    k.both(() => {
      for (let i = 0; i < 5; i++) k.skin('#9aa2a9', 'metal').box(4.8, .165, -2.8 + i * 1.4, .3, .01, .5);
      for (const z of [-3.62, 3.62]) k.skin('#ffb04a', 'beacon').box(4.6, .166, z, .34, .014, .22);
    });
  },
};
const pad = (w, d, colour, finish) => k => {
  k.skin(colour, finish).box(0, -.0325, 0, w - .5, .005, d - .5);
  k.skin('#e8a51f', 'stripes');
  for (const s of [-1, 1]) k.box(0, -.032, s * (d - .25) / 2, w, .006, .25).box(s * (w - .25) / 2, -.032, 0, .25, .006, d - .5);
};
draw.fan = pad(9.7, 6.8, '#4a5a5e', 'fan');
draw.jumpPad = pad(8, 4.5, '#50565c', 'jump');
draw.hazard = pad(9.6, 5.6, '#40444a', 'heat');

const flat = new Set(['fan', 'jumpPad', 'hazard']);
const lidded = { bollards: 1.35 };

// The camera shortens its boom at the box of a part, not at every bolt.
const local = new T.Ray(), back = new T.Matrix4(), hitAt = new T.Vector3();
function boxHit(caster, hits) {
  local.copy(caster.ray).applyMatrix4(back.copy(this.matrixWorld).invert());
  if (!local.intersectBox(this.geometry.boundingBox, hitAt)) return;
  hitAt.applyMatrix4(this.matrixWorld);
  const distance = caster.ray.origin.distanceTo(hitAt);
  if (distance >= caster.near && distance <= caster.far) hits.push({ distance, point: hitAt.clone(), object: this });
}

// One mesh per moving body, in the order the physics lists them.
export function obstacleMeshes(p, frame, parts) {
  const add = (name, material, parent = frame) => {
    const mesh = new T.Mesh(shape(p, name, draw[name]), material);
    parent.add(mesh);
    return mesh;
  };
  const meshes = parts.map((part, i) => {
    let name = part.kind;
    if (name === 'hammerFrame') name = i < 2 ? 'hammerPost' : 'hammerBeam';
    if (name === 'bollards') name = 'bollard';
    const mesh = add(name, partMaterial(p, 0, flat.has(part.kind)));
    mesh.raycast = boxHit;
    if (name === 'wall') mesh.userData.end = add('wallEnd', partMaterial(p));
    if (name === 'bollard') add('bollardWell', partMaterial(p)).position.set(part.x, 0, part.z);
    return mesh;
  });
  if (parts[0].kind === 'gate') add('gateFrame', partMaterial(p));
  return meshes;
}

export function poseObstacle(p, mesh, part) {
  mesh.position.set(part.x, part.y, part.z);
  mesh.rotation.set(0, part.yaw ?? 0, part.roll ?? 0);
  if (lidded[part.kind]) mesh.position.y = part.h - lidded[part.kind];
  if (part.kind === 'wall') {
    // A rubber edge closes the moving end next to the gap.
    const side = Math.sign(part.x) || 1, end = mesh.userData.end;
    mesh.scale.set(part.w, part.h, part.d);
    end.position.set(part.x - side * (part.w / 2 - .08), part.y, part.z);
  }
  mesh.material = partMaterial(p, part.warning ? 1 : part.active && part.kind !== 'gate' && part.kind !== 'trapdoor' ? 2 : 0, flat.has(part.kind));
}

// All gates of one colour share a draw. `poses` are matrices of their tiles.
export function archMeshes(p, accent, trim, poses) {
  const geometry = shape(p, 'arch/' + accent + trim, k => arch(k, accent, trim));
  const mesh = new T.InstancedMesh(geometry, partMaterial(p), poses.length);
  const at = new T.Vector3();
  poses.forEach((pose, i) => {
    mesh.setMatrixAt(i, pose);
    // Six floods on the beam light the road on both sides.
    for (const x of [-2.6, 2.6]) p.lamps.push([...at.set(x, 4.9, 0).applyMatrix4(pose), 1.6, 1.45, 1.25, 16]);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

// The lit boards with the names of all gates: one texture with a row per name
// and one mesh, read from both sides.
export function gateBoards(p, gates) {
  const labels = [...new Set(gates.map(gate => gate.label))];
  const position = [], uv = [], corner = new T.Vector3();
  for (const { label, pose } of gates) {
    const top = 1 - labels.indexOf(label) / labels.length, bottom = top - 1 / labels.length;
    for (const side of [-1, 1])
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        corner.set((u - .5) * 7.2 * side, GANTRY + (v - .5) * .6, .236 * side).applyMatrix4(pose);
        position.push(corner.x, corner.y, corner.z);
        uv.push(u, v ? top : bottom);
      }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const mesh = new T.Mesh(geometry, boardMaterial(p, labels));
  mesh.userData.ownsGeo = true;
  return mesh;
}

function boardMaterial(p, labels) {
  let material = p.materials.get('gate-boards');
  if (!material) {
    material = new T.MeshBasicMaterial();
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight *= mix(3.2, 1.7, climate.w);\n#include <opaque_fragment>');
    };
    p.materials.set('gate-boards', material);
  }
  const names = labels.join('|');
  if (material.userData.names === names) return material;
  material.userData.names = names;
  const w = 1024, row = Math.min(96, Math.floor(4096 / labels.length));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = row * labels.length;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, w, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(row * .854)}px Barlow, 'Arial Narrow', sans-serif`;
  ctx.letterSpacing = '14px';
  ctx.fillStyle = '#fff6e2';
  labels.forEach((label, i) => ctx.fillText(label, w / 2 + 7, (i + .5) * row + 5));
  // The gaps between the diodes of the board.
  ctx.fillStyle = 'rgba(0,0,0,.34)';
  for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 2, canvas.height);
  for (let y = 0; y < canvas.height; y += 6) ctx.fillRect(0, y, w, 2);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  p.textures.get('gate-boards')?.dispose();
  p.textures.set('gate-boards', texture);
  material.map = texture;
  return material;
}
