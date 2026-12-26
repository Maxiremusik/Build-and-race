// Mean reflectance of each photographed layer. It fills the placeholder while
// the file loads and lets a shader tint a layer to any wanted colour.
const means = {
  grass: [.0931, .1248, .0284], moss: [.107, .1195, .0273], drygrass: [.3419, .2384, .0976], forest: [.0976, .0666, .0369],
  gravel: [.2307, .2086, .1714], granite: [.1812, .1746, .1384], cliff: [.2705, .1946, .1329], strata: [.3419, .0976, .0369],
  basalt: [.0319, .0273, .0284], snow: [.7606, .8148, .8797], sand: [.5974, .4452, .2462], redearth: [.3813, .1221, .0452],
  ash: [.0513, .0423, .0423], concrete: [.3135, .2999, .2703], screed: [.1746, .1752, .171], brick: [.1548, .0996, .0831],
  plaster: [.6104, .5776, .5149], planks: [.2086, .117, .0648], corrugated: [.3516, .361, .3612], tiles: [.3105, .0864, .0269],
  slate: [.1747, .1746, .1878], paving: [.2382, .227, .205], asphalt: [.0685, .0685, .0722], cracked: [.0802, .0823, .0865],
};
const common = ['asphalt', 'cracked', 'gravel', 'concrete', 'plaster', 'planks', 'corrugated', 'paving'];
const sets = {
  coast: ['grass', 'forest', 'sand', 'granite', 'redearth', 'tiles'],
  canyon: ['redearth', 'strata', 'sand', 'drygrass', 'cliff', 'slate'],
  neon: ['screed', 'brick', 'forest', 'granite', 'grass', 'slate'],
  'summit-run': ['grass', 'moss', 'forest', 'granite', 'cliff', 'snow', 'slate', 'redearth'],
  'palm-sprint': ['grass', 'forest', 'sand', 'cliff', 'redearth', 'tiles', 'drygrass'],
  'tidal-viaduct': ['grass', 'forest', 'sand', 'granite', 'redearth', 'tiles', 'brick'],
  'midnight-express': ['screed', 'brick', 'forest', 'granite', 'grass', 'slate', 'redearth'],
  'redrock-rally': ['redearth', 'strata', 'sand', 'drygrass', 'cliff', 'slate'],
  'caldera-rift': ['basalt', 'ash', 'cliff', 'redearth', 'slate', 'strata'],
};
const byte = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));

export const layerNames = (theme, mapId) => [...common, ...(sets[mapId] ?? sets[theme] ?? sets.coast)];

// All photographed surfaces of one course in two texture arrays, so buildings,
// ground and road share the same two texture units.
export function layerStack(p, theme, mapId) {
  const place = sets[mapId] ? mapId : theme, key = 'layers/' + place;
  p.stacks ??= new Map();
  if (p.stacks.has(key)) return p.stacks.get(key);
  const names = layerNames(theme, mapId);
  const mean = new Float32Array(names.flatMap(name => means[name]));
  const load = (kind, srgb, fill) => p.store?.array(key + kind, names.map(name => name + kind), { srgb, fill }) ?? { value: null };
  const stack = {
    key: place, names, count: names.length,
    layer: name => Math.max(0, names.indexOf(name)),
    uniforms: {
      layerColour: load('.c', true, name => [...means[name.slice(0, -2)].map(byte), 128]),
      layerSurface: load('.s', false, () => [128, 128, 218, 255]),
      layerMean: { value: mean },
    },
  };
  p.stacks.set(key, stack);
  return stack;
}
// Only the current course keeps its textures on the GPU.
export function releaseStacks(p, keep) {
  for (const [key, stack] of p.stacks ?? []) {
    if (stack === keep) continue;
    for (const kind of ['.c', '.s']) p.store?.release(key + kind);
    for (const [name, material] of p.materials) if (material.userData.stack === stack) {
      material.dispose();
      p.materials.delete(name);
    }
    p.stacks.delete(key);
  }
}

export const layerCode = count => `
  uniform highp sampler2DArray layerColour, layerSurface;
  uniform vec3 layerMean[${count}];
  struct Skin { vec3 albedo; vec3 normal; float height, rough, cavity; };
  Skin readSkin(int layer, vec2 uv, vec2 dx, vec2 dy, vec3 n, vec3 t, vec3 b, float bump) {
    #ifdef LEAN
      // One mip level between the long and the short side of the footprint.
      // Phones pay for explicit gradients several times over.
      float level = .25 * log2(max(dot(dx, dx) * dot(dy, dy), 1e-14)) + log2(float(textureSize(layerColour, 0).x));
      vec4 c = textureLod(layerColour, vec3(uv, float(layer)), level);
      if (level > 3.2) return Skin(c.rgb, n, c.a, .86, 1.);
      vec4 s = textureLod(layerSurface, vec3(uv, float(layer)), level);
    #else
      vec4 c = texture(layerColour, vec3(uv, float(layer)));
      vec4 s = texture(layerSurface, vec3(uv, float(layer)));
    #endif
    vec2 tilt = (s.xy * 255. - 128.) / 127. * bump;
    return Skin(c.rgb, normalize(n + t * tilt.x + b * tilt.y), c.a, s.z, s.w);
  }
  Skin mixSkin(Skin a, Skin b, float w) {
    return Skin(mix(a.albedo, b.albedo, w), normalize(mix(a.normal, b.normal, w)), mix(a.height, b.height, w),
      mix(a.rough, b.rough, w), mix(a.cavity, b.cavity, w));
  }
  // Metres in, projected along the strongest axis of the normal. All four pixels
  // of a block take the same axis, so the mip level holds where it changes.
  // Explicit gradients would do as well, but cost half of the whole frame.
  Skin skinAt(int layer, vec3 p, vec3 dx, vec3 dy, vec3 n, float scale, float bump) {
    p *= scale; dx *= scale; dy *= scale;
    #ifdef LEAN
      vec3 a = abs(n);
    #else
      vec2 odd = mod(floor(gl_FragCoord.xy), 2.) - .5;
      vec3 a = abs(n - dFdx(n) * odd.x - dFdy(n) * odd.y);
    #endif
    if (a.y >= max(a.x, a.z)) return readSkin(layer, p.xz, dx.xz, dy.xz, n, vec3(1., 0., 0.), vec3(0., 0., 1.), bump);
    #ifdef LEAN
      float side = step(a.z, a.x);
    #else
      // Both side views blend at the corners of a rock, or its layers would break off there.
      float side = smoothstep(-.12, .12, a.x - a.z);
    #endif
    Skin skin = Skin(vec3(0.), n, 0., 0., 0.);
    if (side < 1.) skin = readSkin(layer, p.xy, dx.xy, dy.xy, n, vec3(1., 0., 0.), vec3(0., 1., 0.), bump);
    if (side > 0.) {
      Skin other = readSkin(layer, p.zy, dx.zy, dy.zy, n, vec3(0., 0., 1.), vec3(0., 1., 0.), bump);
      if (side < 1.) return mixSkin(skin, other, side);
      return other;
    }
    return skin;
  }
  // Height decides who shows first, so gravel sinks into grass instead of fading.
  float heightMix(float w, float below, float above) {
    return clamp((w * 1.5 - .25 + (above - below) * .55 - .25) * 2.6 + .5 * w, 0., 1.) * step(.001, w);
  }`;
