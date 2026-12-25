import * as T from 'three';
import { loadModel, partGeometry } from './assets.js';
import { weatherNoise } from './weather.js';

// Car models come from tools/assets/cars.py, one file per car. Vertex colours
// carry the finish: rgb plus a code in alpha (1 paint, .5 lamp, .75 display),
// and `tone` holds roughness, metalness, lacquer and baked occlusion.
// Vehicle space is in metres, with the nose along +Z.

// Until a file arrives, and wherever there is no loader, plain hulls stand in.
// [z, widest half-width, sill height, shoulder height, crown half-width]
export const CAR_BODIES = {
  sport: [
    [-2.11, 0.85, 0.32, 0.73, 0.77], [-1.87, 1.04, 0.31, 0.87, 0.88],
    [-1.34, 1.09, 0.30, 0.96, 0.84], [-0.84, 1.03, 0.30, 0.88, 0.86], [-0.28, 0.96, 0.30, 0.81, 0.85],
    [0.57, 0.98, 0.29, 0.80, 0.84], [1.23, 1.07, 0.28, 0.79, 0.72], [1.67, 1.03, 0.28, 0.72, 0.72],
    [1.94, 0.95, 0.29, 0.65, 0.75], [2.12, 0.84, 0.30, 0.60, 0.71],
  ],
  rally: [
    [-1.86, 0.91, 0.40, 0.90, 0.83], [-1.70, 0.99, 0.36, 0.97, 0.89], [-1.16, 1.05, 0.35, 1.01, 0.91],
    [-0.64, 0.97, 0.36, 0.99, 0.89], [0.49, 0.97, 0.36, 0.97, 0.88], [1.18, 1.04, 0.35, 0.96, 0.90],
    [1.59, 1.0, 0.36, 0.90, 0.86], [1.86, 0.90, 0.39, 0.83, 0.83],
  ],
  muscle: [
    [-2.17, 0.95, 0.39, 0.83, 0.90], [-1.87, 1.04, 0.34, 0.93, 0.98], [-1.41, 1.07, 0.32, 1.00, 0.97],
    [-0.81, 1.01, 0.32, 0.94, 0.93], [0.39, 0.96, 0.33, 0.89, 0.89], [1.36, 1.04, 0.33, 0.94, 0.93],
    [1.92, 1.01, 0.34, 0.91, 0.95], [2.19, 0.94, 0.37, 0.82, 0.90],
  ],
  buggy: [
    [-1.53, 0.56, 0.43, 0.71, 0.48], [-1.07, 0.67, 0.39, 0.78, 0.53], [-0.72, 0.65, 0.36, 0.55, 0.55],
    [0.45, 0.61, 0.34, 0.52, 0.49], [0.86, 0.64, 0.39, 0.69, 0.52], [1.27, 0.57, 0.41, 0.73, 0.47],
    [1.56, 0.45, 0.46, 0.65, 0.41],
  ],
  kart: [
    [-1.48, 0.55, 0.29, 0.47, 0.50], [-1.13, 0.54, 0.24, 0.43, 0.43], [-0.65, 0.48, 0.23, 0.37, 0.42],
    [0.43, 0.43, 0.22, 0.34, 0.38], [0.88, 0.35, 0.23, 0.53, 0.28], [1.30, 0.29, 0.25, 0.47, 0.24],
    [1.56, 0.25, 0.29, 0.41, 0.20],
  ],
};

export const CAR_CANOPIES = {
  sport: [
    [-1.41, 0.79, 0.80, 0.85, 0.73], [-1.08, 0.83, 0.82, 1.08, 0.72], [-0.61, 0.82, 0.82, 1.39, 0.64],
    [-0.30, 0.82, 0.81, 1.44, 0.64], [0.13, 0.80, 0.80, 1.40, 0.61], [0.71, 0.80, 0.78, 0.98, 0.71],
    [1.01, 0.78, 0.75, 0.80, 0.75],
  ],
  rally: [
    [-1.65, 0.89, 0.93, 1.03, 0.84], [-1.46, 0.87, 0.95, 1.50, 0.75], [-1.25, 0.85, 0.97, 1.65, 0.73],
    [-0.51, 0.85, 0.97, 1.69, 0.72], [0.12, 0.84, 0.95, 1.63, 0.68], [0.88, 0.84, 0.91, 0.97, 0.79],
  ],
  muscle: [
    [-1.59, 0.86, 0.90, 0.95, 0.82], [-1.26, 0.86, 0.92, 1.08, 0.76], [-0.69, 0.84, 0.92, 1.41, 0.65],
    [-0.46, 0.83, 0.91, 1.45, 0.65], [0.12, 0.82, 0.89, 1.43, 0.65], [0.94, 0.83, 0.86, 0.94, 0.80],
  ],
};


// Collects flat-shaded triangles with a finish.
class Hull {
  constructor() {
    this.position = [];
    this.color = [];
    this.tone = [];
    this.tint = new T.Color();
  }
  finish(color, code = 0, rough = .5, metal = 0, coat = 0) {
    this.now = [...this.tint.set(color).toArray(), code];
    this.look = [rough, metal, coat, 1];
  }
  emit(...points) {
    for (const point of points) {
      this.position.push(...point);
      this.color.push(...this.now);
      this.tone.push(...this.look);
    }
  }
  stations(sections) {
    let previous;
    for (const [z, width, sill, shoulder, top] of sections) {
      const crease = Math.max(sill, shoulder - 0.08);
      const ring = [[width, sill, z], [width, crease, z], [top, shoulder, z],
        [-top, shoulder, z], [-width, crease, z], [-width, sill, z]];
      if (previous)
        for (let j = 0; j < ring.length; j++) {
          const k = (j + 1) % ring.length;
          this.emit(previous[j], previous[k], ring[k], previous[j], ring[k], ring[j]);
        }
      if (!previous || z === sections.at(-1)[0])
        for (let j = 1; j < ring.length - 1; j++)
          this.emit(ring[0], ring[previous ? j : j + 1], ring[previous ? j + 1 : j]);
      previous = ring;
    }
  }
  add(geometry, matrix) {
    const { position } = geometry.attributes, v = new T.Vector3(), index = geometry.index;
    for (let i = 0; i < (index?.count ?? position.count); i++)
      this.emit(v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix).toArray());
  }
  build() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.color, 4));
    geometry.setAttribute('tone', new T.Float32BufferAttribute(this.tone, 4));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function standIn(p, model, part, layout, lamps) {
  const hull = new Hull(), [spacing, track, radius] = layout, canopy = CAR_CANOPIES[model];
  if (part === 'body' || part === 'far') {
    hull.finish('#ffffff', 1, .4, 0, 1);
    hull.stations(CAR_BODIES[model]);
  }
  if (canopy && (part === 'glass' || part === 'far')) {
    hull.finish('#16222a', 0, .1);
    hull.stations(canopy);
  }
  const wheel = p.transform(0, 0, 0, 2 * radius, .30, 2 * radius, 0, 0, Math.PI / 2);
  if (part === 'wheel') {
    hull.finish('#1b1d20', 0, .8);
    hull.add(p.geometry('pole'), wheel);
  }
  if (part === 'far') {
    hull.finish('#1b1d20', 0, .8);
    for (const sx of [-1, 1]) for (const z of [-spacing, spacing])
      hull.add(p.geometry('pole'), new T.Matrix4().makeTranslation(sx * track, radius, z).multiply(wheel));
  }
  if (part === 'tail' || part === 'far') {
    hull.finish('#aa2232', .25, .3);
    for (const sx of [-1, 1])
      hull.add(p.geometry('box'), p.transform(sx * lamps.x, lamps.rearY, lamps.rear - .06, model === 'kart' || model === 'buggy' ? .22 : .45, .09, .04));
  }
  if (part === 'driver') {
    hull.finish('#262b33', 0, .8);
    hull.emit([0, .5, -.3], [.01, .5, -.3], [0, .51, -.3]);
  }
  return hull.build();
}

const kits = new WeakMap();
// Geometry of one car model, shared by every rig in a viewport.
export function carKit(p, model, layout, lamps) {
  if (!kits.has(p)) kits.set(p, new Map());
  const cars = kits.get(p);
  if (cars.has(model)) return cars.get(model);
  const kit = {
    version: 0,
    has: name => Boolean(kit.parts?.some(part => part.name === name)),
    geometry(name, lean = false) {
      const light = name === 'body' ? 'lean' : name + '-lean', wanted = lean && kit.has(light) ? light : name;
      const key = 'car/' + model + '/' + wanted + '/' + kit.version;
      if (!p.geometries.has(key)) {
        const part = kit.parts?.find(part => part.name === wanted);
        const geometry = part ? partGeometry(part) : standIn(p, model, name, layout, lamps);
        geometry.computeBoundingSphere();
        p.geometries.set(key, geometry);
      }
      return p.geometries.get(key);
    },
  };
  cars.set(model, kit);
  p.store?.track(loadModel('car-' + model).then(({ parts }) => {
    kit.parts = parts;
    kit.version++;
  }));
  return kit;
}

const vertexHead = `#include <common>
  attribute vec4 tone;
  varying vec4 vTone;
  varying vec3 vPanel;`;
const vertexBody = `#include <begin_vertex>
  vTone = tone;
  vPanel = position;`;

// Lacquer, trim, metal, lamps and interior in one draw call.
export function carMaterial(p, color) {
  const key = 'car/' + color;
  if (p.materials.has(key)) return p.materials.get(key);
  const lean = !p.store || p.store.light;
  const material = new (lean ? T.MeshStandardMaterial : T.MeshPhysicalMaterial)({
    color, vertexColors: true, roughness: 1, metalness: 1, ...(lean ? {} : { clearcoat: 1, clearcoatRoughness: .035 }),
  });
  p.carLamps ??= { value: 1 };
  material.customProgramCacheKey = () => 'car' + lean;
  material.onBeforeCompile = shader => {
    shader.uniforms.lampLevel = p.carLamps;
    shader.uniforms.grain = { value: weatherNoise(p) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', vertexHead).replace('#include <begin_vertex>', vertexBody);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        #define SKY_OCCLUSION mix(1., vTone.w, .92)
        uniform float lampLevel;
        uniform sampler2D grain;
        varying vec4 vTone;
        varying vec3 vPanel;`)
      .replace('#include <color_fragment>', `
        float code = vColor.a;
        bool painted = code > .85;
        vec3 streaks = texture2D(grain, vec2(vPanel.z * .55 + vPanel.x * .3, vPanel.y * .8)).rgb;
        // Road film gathers low on the sides and behind the wheels.
        float film = smoothstep(.62, .16, vPanel.y + .28 * streaks.r) * .55 * (1. - climate.x * .6);
        vec3 flake = texture2D(grain, vec2(vPanel.z + vPanel.y * .37, vPanel.x + vPanel.y * .61) * 9.).rgb;
        diffuseColor = vec4(painted ? diffuse * (.93 + .14 * flake.b) : vColor.rgb, 1.);
        if (code < .2 || painted) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .092, .078), film * .62);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(painted ? .40 : vTone.x, .85, film);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = (painted ? .38 : vTone.y) * (1. - film);')
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          // Rain beads on lacquer. The outline of each drop bends the reflection.
          if (climate.x > .02 && vTone.z > .5) {
            vec2 at = abs(airWay.y) > .6 ? vPanel.xz : abs(airWay.x) > .5 ? vPanel.zy : vPanel.xy;
            vec2 texel = vec2(1. / 256., 0.);
            float here = texture2D(grain, at * .42).b;
            vec2 slope = vec2(texture2D(grain, at * .42 + texel.xy).b, texture2D(grain, at * .42 + texel.yx).b) - here;
            clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz * climate.x * .35 * smoothstep(9., 3., length(vViewPosition)));
          }
        #endif`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 airWay = inverseTransformDirection(normal, viewMatrix);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = vTone.z * (1. - film);
        #endif`)
      .replace('#include <emissivemap_fragment>', `
        if (code > .4 && code < .6) totalEmissiveRadiance += vColor.rgb * lampLevel;
        if (code > .65 && code < .85) totalEmissiveRadiance += vColor.rgb * .6;`);
    if (lean) shader.fragmentShader = shader.fragmentShader.replace('float roughnessFactor = mix(painted ? .40', 'float roughnessFactor = mix(painted ? .20');
  };
  p.materials.set(key, material);
  return material;
}

// Tinted panes and clear lamp covers. Reflections keep their full strength
// however thin the tint is.
export function glassMaterial(p) {
  if (p.materials.has('car-glass')) return p.materials.get('car-glass');
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .05, metalness: 0, transparent: true, depthWrite: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: weatherNoise(p) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', vertexHead).replace('#include <begin_vertex>', vertexBody);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D grain;\nvarying vec4 vTone;\nvarying vec3 vPanel;')
      .replace('#include <color_fragment>', 'float cover = vColor.a > .5 ? .04 : .62;\ndiffuseColor = vec4(vColor.a > .5 ? vec3(0.) : vColor.rgb, 1.);')
      .replace('#include <opaque_fragment>', `
        vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        if (climate.x > .02) shine *= 1. + climate.x * smoothstep(.72, .9, texture2D(grain, vec2(vPanel.x + vPanel.z * .3, vPanel.y - vPanel.z * .2) * .9).b);
        float veil = clamp(cover + max(shine.r, max(shine.g, shine.b)) * .55, 0., 1.);
        outgoingLight = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * cover / veil + shine / veil;
        diffuseColor.a = veil;
        #include <opaque_fragment>`);
  };
  p.materials.set('car-glass', material);
  return material;
}

// One smooth, see-through skin. A depth pass first keeps the inside hidden.
export function ghostMaterials(p) {
  if (!p.materials.has('car-ghost')) {
    p.materials.set('car-ghost-depth', new T.MeshBasicMaterial({ colorWrite: false }));
    const material = new T.MeshLambertMaterial({ color: '#54e3e1', transparent: true, opacity: .24, depthWrite: false, fog: true });
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.);
        outgoingLight = diffuse * (.55 + 1.6 * edge) * mix(.8, 1.2, climate.w);
        diffuseColor.a = opacity + .5 * edge;
        #include <opaque_fragment>`).replace('#include <common>', '#include <common>\nvarying vec3 vViewPosition;');
    };
    p.materials.set('car-ghost', material);
  }
  return { depth: p.materials.get('car-ghost-depth'), skin: p.materials.get('car-ghost') };
}
