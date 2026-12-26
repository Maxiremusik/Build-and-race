import * as T from 'three';
import { loadModel, partGeometry } from './assets.js';

const FRAMES = 8;
// How a card has to be lit to match the branch model it turns into: the normal
// (to its sides, with its height, up, to the eye) and the tint, also for the
// small textures of the light version. Fitted to renders of both under many suns,
// checked by tests/browser/plant_light.py. Without this a tree changes its light
// in front of the driver.
const cards = {
  palm: { crown: [2.1, 0, .3, .15], tint: [.91, .91, 1.03], lean: [.78, .76, .99] },
  fir: { crown: [2.1, 0, .9, .25], tint: [.91, .92, .96], lean: [.74, .69, .77] },
  bush: { crown: [2.1, 0, .2, .15], tint: [.92, .97, 1.03], lean: [.73, .76, .72] },
  quiver: { crown: [2.1, 0, .2, .15], tint: [.69, .77, .90], lean: [.60, .64, .73] },
};
const plain = { crown: [2.1, .5, .1, .65], tint: [1, 1, 1], lean: [1, 1, 1] };
const vertexCommon = `
  attribute vec4 place, look;   // position + height, variant + yaw + brightness + warmth
  varying vec2 vLeafA, vLeafB;
  varying vec4 vLeaf;           // blend of both views, leaf or bark, fade, warmth
  varying vec3 vShade;
  uniform vec2 frameAt[${FRAMES * 4}];
  uniform vec4 frameSize[4];
  uniform vec4 range;           // near model until, blend width, wind, last distance
  uniform vec4 crown;           // normal of a card: to its sides, with its height, up, to the eye
  uniform vec3 cardTint;
  vec2 swayOf(vec3 at, float up) {
    float t = climate.z, phase = at.x * .13 + at.z * .11;
    return vec2(sin(t * 1.35 + phase) + .4 * sin(t * 3.1 + phase * 2.3), .6 * cos(t * 1.1 + phase * 1.4)) *
      range.z * place.w * up * up;
  }`;
// One card per tree, facing the eye (or the sun for shadows), showing the two
// photographed directions closest to that view.
const farVertex = `
  #ifdef SUN_VIEW
    vec3 toEye = sunRay.xyz;
  #else
    vec3 toEye = cameraPosition - place.xyz;
  #endif
  float away = length(toEye.xz), top = place.w;
  vec2 dir = toEye.xz / max(away, .001);
  int kind = int(look.x);
  vec4 size = frameSize[kind];
  float turn = fract((atan(dir.x, dir.y) - look.y) / 6.2831853) * ${FRAMES}.;
  int first = int(floor(turn));
  vec2 corner = vec2(position.x + .5, 1. - position.y) * size.zw;
  vLeafA = frameAt[kind * ${FRAMES} + first % ${FRAMES}] + corner;
  vLeafB = frameAt[kind * ${FRAMES} + (first + 1) % ${FRAMES}] + corner;
  float distance3 = length(toEye), fade = 1.;
  #ifndef SUN_VIEW
    // The mirror pass has no near models, so there the cards stay complete.
    // They are complete halfway through the blend. Only then the card goes, so
    // no plant is ever seen through.
    if (present.x > .5) fade = smoothstep(range.x - range.y, range.x - range.y * .5, distance3);
    fade *= 1. - smoothstep(range.w * .93, range.w, distance3);
  #endif
  vLeaf = vec4(smoothstep(.25, .75, fract(turn)), 1., fade, look.w);
  vec3 side = vec3(dir.y, 0., -dir.x);
  vShade = look.z * cardTint;
  objectNormal = normalize(side * position.x * crown.x + vec3(0., position.y * crown.y + crown.z, 0.) + vec3(dir.x, 0., dir.y) * crown.w);
  vec3 leafAt = place.xyz + side * position.x * 2. * size.x / size.y * top + vec3(0., position.y * top, 0.);
  leafAt.xz += swayOf(place.xyz, position.y);
  if (fade <= .0) leafAt = vec3(0., -1e5, 0.);
`;
const nearVertex = `
  float yawSin = sin(look.y), yawCos = cos(look.y);
  mat3 turnTree = mat3(yawCos, 0., -yawSin, 0., 1., 0., yawSin, 0., yawCos);
  float grow = place.w / partHeight;
  objectNormal = turnTree * normal;
  vec3 leafAt = place.xyz + turnTree * (position * grow);
  float up = position.y / partHeight;
  leafAt.xz += swayOf(place.xyz, up);
  leafAt += leaf * objectNormal * .012 * place.w * sin(climate.z * 4.2 + position.x * 5. + position.z * 7.) * up * step(.001, range.z);
  vLeafA = vLeafB = uv;
  vLeaf = vec4(0., leaf, 1. - smoothstep(range.x - range.y * .5, range.x, length(cameraPosition - place.xyz)), look.w);
  vShade = vec3(look.z);
  if (present.x < .5) leafAt = vec3(0., -1e5, 0.);
`;
const fragmentCommon = `
  uniform sampler2D leaves;
  varying vec2 vLeafA, vLeafB;
  varying vec4 vLeaf;
  varying vec3 vShade;
  vec4 foliage() {
    vec4 a = texture2D(leaves, vLeafA);
    if (vLeaf.x > .004) a = mix(a, texture2D(leaves, vLeafB), vLeaf.x);
    // Small mip levels average thin twigs away. Give that coverage back.
    vec2 texels = vLeafA * vec2(textureSize(leaves, 0));
    float level = .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))));
    a.a *= 1. + max(0., level) * .28;
    return a;
  }`;

function leafMaterial(uniforms, far, light) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaTest: .42 });
  material.alphaToCoverage = true;
  material.forceSinglePass = true;
  material.defines = { [far ? 'FAR_VIEW' : 'NEAR_VIEW']: 1, BEAM_SHARE: .16 };
  if (light) material.defines.LEAN = 1;
  material.customProgramCacheKey = () => 'flora' + far + !!light;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertexCommon + (far ? '' : '\nattribute float leaf; uniform float partHeight;'))
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal;\n' + (far ? farVertex : nearVertex))
      .replace('#include <begin_vertex>', 'vec3 transformed = leafAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + fragmentCommon)
      .replace('#include <map_fragment>', `
        vec4 leafColour = foliage();
        // Dither the short overlap between near model and card.
        float grid = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        if (vLeaf.z < .999 && grid > vLeaf.z) discard;
        leafColour.rgb = leafColour.rgb * 1.25 + vec3(.010, .016, .006);
        diffuseColor = vec4(leafColour.rgb * vShade * mix(vec3(1.), vec3(1.32, 1.02, .55), vLeaf.w), leafColour.a);
        diffuseColor.rgb *= 1. - .22 * climate.x;`)
      // Leaves have no front: both sides take the same rounded crown normal.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        // Sunlight wraps around soft crowns and shines through from behind.
        {
          float facing = dot(airNormal, sunRay.xyz);
          float wrap = max(0., (facing + .45) / 1.45) * .75 - max(0., facing) * .55;
          float through = pow(max(0., dot(normalize(vAirRay), sunRay.xyz)), 5.) * .9;
          reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb *
            vLeaf.y * (wrap + through * vec3(1.15, 1.25, .5));
          // Lambert gets neither sky nor lamps from the scene, which has no
          // hemisphere light. It scatters between the twigs, so undersides are
          // never black, and the crown hides a part of the sky from itself.
          irradiance += (skyIrradiance(airNormal) + skyIrradiance(vec3(0., 1., 0.))) * mix(.40, .07, indoors) +
            .8 * lamplight(airPosition, airNormal, indoors);
        }`);
  };
  return material;
}

function shadowMaterial(uniforms, sunView) {
  const material = new T.MeshDepthMaterial({ side: T.DoubleSide });
  material.defines = { SUN_VIEW: 1 };
  material.customProgramCacheKey = () => 'flora-shadow' + sunView;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { sunRay: uniforms.sunRay, climate: uniforms.climate, present: uniforms.present });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertexCommon)
      .replace('#include <begin_vertex>', 'vec3 objectNormal;\n' + farVertex + '\nvec3 transformed = leafAt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + fragmentCommon)
      .replace('#include <alphatest_fragment>', 'if (foliage().a < .4) discard;');
  };
  return material;
}

// All plants of one kind. Cards cover the whole course in a single draw, and
// the few closest plants swap to branch models. Shadows always use the cards.
class Species {
  constructor(p, kind, plants, { light = false, still = false, near = light ? 45 : 90, last = 900, shadows = true } = {}) {
    this.plants = plants;
    this.near = near;
    const { crown, tint, lean } = cards[kind] ?? plain;
    this.uniforms = {
      ...p.airUniforms(),
      leaves: p.store ? p.store.image('plant-' + kind, { srgb: true, fill: () => [40, 60, 30, 0], wrap: T.ClampToEdgeWrapping }) : { value: null },
      frameAt: { value: new Float32Array(FRAMES * 8) },
      frameSize: { value: Array.from({ length: 4 }, () => new T.Vector4(1, 1, 1, 1)) },
      range: { value: new T.Vector4(near, Math.max(9, near * .22), still ? 0 : .012, last) },
      crown: { value: new T.Vector4(...crown) },
      cardTint: { value: new T.Vector3(...light ? lean : tint) },
    };
    this.group = new T.Group();
    this.group.name = 'Plants ' + kind;
    const place = new Float32Array(plants.length * 4), look = new Float32Array(plants.length * 4);
    plants.forEach((q, i) => {
      place.set([q.x, q.y, q.z, q.height], i * 4);
      look.set([q.variant, q.yaw, q.shade, q.warm], i * 4);
    });
    this.place = place;
    this.look = look;
    const card = new T.InstancedBufferGeometry();
    card.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3));
    card.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    card.setIndex([0, 1, 2, 1, 3, 2]);
    card.setAttribute('place', new T.InstancedBufferAttribute(place, 4));
    card.setAttribute('look', new T.InstancedBufferAttribute(look, 4));
    card.instanceCount = plants.length;
    this.far = this.add(card, leafMaterial(this.uniforms, true, light));
    this.far.visible = false;
    if (shadows) {
      this.far.castShadow = true;
      this.far.customDepthMaterial = shadowMaterial(this.uniforms);
      this.far.addEventListener('removed', () => this.far.customDepthMaterial.dispose());
    }
    this.models = [];
    this.light = light;
    this.eye = new T.Vector3(Infinity, 0, 0);
    p.store?.track(loadModel('plant-' + kind).then(({ parts }) => this.fill(parts)));
  }

  add(geometry, material) {
    const mesh = new T.Mesh(geometry, material);
    mesh.userData.ownsGeo = mesh.userData.ownsMat = mesh.userData.keepsShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1.2;
    mesh.raycast = () => {};
    this.group.add(mesh);
    return mesh;
  }

  fill(parts) {
    if (!this.group.parent) return;
    for (const part of parts) {
      if (part.name === 'far') {
        part.extras.variants.forEach((v, k) => {
          this.uniforms.frameSize.value[k].set(v.half, v.height, v.width, v.tall);
          v.at.forEach(([x, y], i) => this.uniforms.frameAt.value.set([x, y], (k * FRAMES + i) * 2));
        });
        continue;
      }
      const variant = +part.name.slice(4), models = parts.length - 1;
      // Room for every plant of this shape, so none is missing in a dense spot.
      const max = Math.max(1, this.plants.filter(q => q.variant % models === variant).length);
      const base = partGeometry(part), geometry = new T.InstancedBufferGeometry();
      geometry.setIndex(base.index);
      for (const [name, attribute] of Object.entries(base.attributes)) geometry.setAttribute(name, attribute);
      for (const name of ['place', 'look'])
        geometry.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage));
      geometry.instanceCount = 0;
      const mesh = this.add(geometry, leafMaterial({ ...this.uniforms, partHeight: { value: part.extras.height } }, false, this.light));
      mesh.visible = false;
      this.models.push({ variant, mesh, geometry });
    }
    this.far.visible = true;
    this.eye.x = Infinity;
  }

  update(eye) {
    if (!this.models.length || this.eye.distanceToSquared(eye) < 16) return;
    this.eye.copy(eye);
    const reach = (this.near + 5) ** 2;
    for (const { variant, mesh, geometry } of this.models) {
      const { place, look } = geometry.attributes;
      let n = 0;
      for (let i = 0; i < this.plants.length; i++) {
        const q = this.plants[i];
        // Kinds without a model of their own borrow the shape of another one.
        if (q.variant % this.models.length !== variant) continue;
        if ((q.x - eye.x) ** 2 + (q.y - eye.y) ** 2 + (q.z - eye.z) ** 2 > reach) continue;
        place.array.set(this.place.subarray(i * 4, i * 4 + 4), n * 4);
        look.array.set(this.look.subarray(i * 4, i * 4 + 4), n * 4);
        n++;
      }
      geometry.instanceCount = n;
      mesh.visible = n > 0;
      place.needsUpdate = look.needsUpdate = true;
    }
  }
}

export class Flora {
  constructor(p, options = {}) {
    this.p = p;
    this.options = { light: !!p.store?.light, ...options };
    this.group = new T.Group();
    this.group.name = 'Flora';
    this.kinds = new Map();
    this.species = [];
  }
  plant(kind, x, y, z, height, { variant = 0, yaw = 0, shade = 1, warm = 0 } = {}) {
    if (!this.kinds.has(kind)) this.kinds.set(kind, []);
    this.kinds.get(kind).push({ x, y, z, height, variant, yaw, shade, warm });
  }
  build() {
    for (const [kind, plants] of this.kinds) {
      const small = kind === 'bush';
      const species = new Species(this.p, kind, plants, {
        ...this.options, ...small && { near: this.options.light ? 40 : 60, last: this.options.light ? 180 : 340 } });
      this.species.push(species);
      this.group.add(species.group);
    }
    return this.group;
  }
  update(eye) {
    for (const species of this.species) species.update(eye);
  }
}
