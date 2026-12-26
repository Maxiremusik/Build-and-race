import * as T from 'three';

// Fields of tufts around the eye: side of the square and spacing, in metres. All
// four overlap at the car. Further out one after the other thins away, so the
// meadow starts with a few tufts of a pixel or two and never in front of the car.
const near = [[56, .58], [100, .98]], far = [[170, 1.75], [260, 3]];

// A fixed set of blades wraps around the camera on the GPU and reads the ground
// under each one, so nothing is placed on the CPU.
export function makeTurf(p, terrain, verge, { tint = [1, 1, 1], steep = .34, low = -1e3, high = 1e3, density = .5, share = 1 } = {}) {
  const { w, h, step, x0, z0, heights } = terrain;
  const data = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([heights[i], verge[i], 0, 0], i * 4);
  const ground = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
  ground.needsUpdate = true;
  let seed = 7;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Three crossed blades each up close, a single one facing the eye beyond.
  function tufts(fields, angles) {
    const geometry = new T.InstancedBufferGeometry(), position = [], uv = [], index = [], seat = [], field = [];
    for (const angle of angles) {
      const x = Math.cos(angle) / 2, z = Math.sin(angle) / 2, k = position.length / 3;
      position.push(-x, 0, -z, x, 0, z, -x, 1, -z, x, 1, z);
      uv.push(0, 1, 1, 1, 0, 0, 1, 0);
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    // The slope below sets the real normal. Without the attribute Three.js would shade flat.
    geometry.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(position.length), 3));
    geometry.setIndex(index);
    for (const [side, step] of fields) {
      const cells = Math.floor(side / step);
      for (let i = 0; i < cells * cells; i++) {
        const [x, z, look, rank, chance, reach] = [random(), random(), random(), random(), random(), random()];
        if (chance > share) continue;
        seat.push((i % cells + x) * side / cells, (Math.floor(i / cells) + z) * side / cells, look, rank);
        // Every tuft ends at a distance of its own.
        field.push(side, side * (.17 + .32 * reach));
      }
    }
    geometry.setAttribute('seat', new T.InstancedBufferAttribute(new Float32Array(seat), 4));
    geometry.setAttribute('field', new T.InstancedBufferAttribute(new Float32Array(field), 2));
    geometry.instanceCount = seat.length / 4;
    return geometry;
  }
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaTest: .4 });
  material.alphaToCoverage = true;
  material.forceSinglePass = true;
  const leaves = p.store.image('plant-grass', { srgb: true, fill: () => [40, 60, 30, 0], wrap: T.ClampToEdgeWrapping });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, p.airUniforms(), {
      leaves, ground: { value: ground }, origin: { value: new T.Vector4(x0, z0, step, density) }, tint: { value: new T.Vector3(...tint) },
      limits: { value: new T.Vector3(steep, low, high) },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 seat;
      attribute vec2 field;       // side of its square, last distance
      uniform highp sampler2D ground;
      uniform vec4 origin;
      uniform vec3 limits;
      varying vec2 vBlade;
      varying vec3 vTuft;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <beginnormal_vertex>', `
        vec2 at = seat.xy + field.x * floor((cameraPosition.xz - seat.xy) / field.x + .5);
        vec2 grid = (at - origin.xy) / origin.z, cell = floor(grid), f = grid - cell;
        ivec2 c = ivec2(cell), size = textureSize(ground, 0);
        bool inside = all(greaterThanEqual(c, ivec2(0))) && all(lessThan(c, size - 1));
        vec4 a = texelFetch(ground, c, 0), b = texelFetch(ground, c + ivec2(1, 0), 0);
        vec4 d = texelFetch(ground, c + ivec2(0, 1), 0), e = texelFetch(ground, c + ivec2(1, 1), 0);
        bool lower = f.x + f.y <= 1.;
        vec4 here = lower ? a + (b - a) * f.x + (d - a) * f.y : e + (d - e) * (1. - f.x) + (b - e) * (1. - f.y);
        vec2 fall = (lower ? vec2(b.x - a.x, d.x - a.x) : vec2(e.x - d.x, e.x - b.x)) / origin.z;
        vec3 objectNormal = normalize(vec3(-fall.x, 1., -fall.y));
        float away = distance(cameraPosition.xz, at);
        // Patches: denser in hollows of a slow pattern, never on the shoulder.
        float patchy = .5 + .5 * sin(at.x * .19 + 2. * sin(at.y * .13)) * cos(at.y * .17 + 1.4 * sin(at.x * .11));
        float grow = step(1. - objectNormal.y, limits.x) * step(1.7 + 1.6 * seat.z, here.y) * step(limits.y, here.x) * step(here.x, limits.z)
          * step(seat.w, origin.w + .5 * patchy) * (1. - smoothstep(field.y * .62, field.y, away));
        float tall = grow * (.13 + .27 * seat.z * (.45 + patchy)) * smoothstep(1.7, 5.5, here.y + 2. * seat.z);
        // The fewer tufts are left, the wider they stand.
        float wide = 1. + smoothstep(12., 120., away) * 5.;
        float spin = field.x > ${near.at(-1)[0].toFixed(1)} ? atan(cameraPosition.x - at.x, cameraPosition.z - at.y) * -1. : seat.w * 40.;
        mat2 turn = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
        vBlade = vec2((floor(seat.z * 3.99) + uv.x * .96 + .02) / 4., uv.y);
        vTuft = vec3(uv.y, seat.z, 1. - .16 * smoothstep(12., 80., away));`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(at.x, here.x - .02, at.y);
        transformed.xz += turn * position.xz * (tall * 1.7 + .05) * wide;
        transformed.y += position.y * tall;
        transformed.xz += position.y * position.y * tall * .22 * vec2(sin(climate.z * 2.1 + at.x * .4), cos(climate.z * 1.7 + at.y * .5));
        if (!inside || tall < .02 || present.x < .5) transformed = vec3(0., -1e5, 0.);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D leaves;
      uniform vec3 tint;
      varying vec2 vBlade;
      varying vec3 vTuft;`)
      .replace('#include <map_fragment>', `
        vec4 blade = texture2D(leaves, vBlade);
        vec2 texels = vBlade * vec2(textureSize(leaves, 0));
        blade.a *= 1. + max(0., .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))))) * .3;
        // Blades take the colour of the meadow and only keep their own light and dark.
        float tone = mix(1.45, .72, vTuft.x) * clamp(.75 + dot(blade.rgb, vec3(.3, .6, .1)) * 3., .85, 1.25);
        // Far tufts sink into the colour of the ground they stand on.
        diffuseColor = vec4(tint * vTuft.z * tone * (.8 + .4 * vTuft.y) * (1. - .25 * climate.x), blade.a);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        // The scene has no hemisphere light, so Lambert gets sky and lamps here. Blades hide half the sky from each other.
        irradiance += skyIrradiance(airNormal) * mix(.5, .08, indoors) + lamplight(airPosition, airNormal, indoors);
        reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * (1. - vTuft.x) *
          (.25 + pow(max(0., dot(normalize(vAirRay), sunRay.xyz)), 4.) * vec3(1.1, 1.2, .5));`);
  };
  material.addEventListener('dispose', () => { ground.dispose(); p.store.release('image/plant-grass'); });
  const [mesh, rest] = [tufts(near, [.2, 1.25, 2.3]), tufts(far, [0])].map(geometry => {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = 'Turf';
    mesh.userData.ownsGeo = mesh.userData.keepsShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1.3;
    mesh.raycast = () => {};
    return mesh;
  });
  mesh.userData.ownsMat = true;
  mesh.add(rest);
  return mesh;
}
