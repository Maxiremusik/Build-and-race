import * as T from 'three';

export function carShadow(p) {
  const key = 'tyre-shadow';
  if (!p.materials.has(key)) {
    // Darkest under the floor pan, fading out along the outline of the car.
    const size = 64, data = new Uint8Array(size * size * 4);
    for (let j = 0, i = 0; j < size; j++) for (let k = 0; k < size; k++, i += 4) {
      const x = Math.max(0, Math.abs((k + .5) / size * 2 - 1) * 1.68 - .62), z = Math.max(0, Math.abs((j + .5) / size * 2 - 1) * 2.63 - 1.62);
      data.set([3, 4, 6, 205 * T.MathUtils.smoothstep(1 - Math.hypot(x, z) / .95, 0, 1)], i);
    }
    const tex = new T.DataTexture(data, size, size);
    tex.magFilter = tex.minFilter = T.LinearFilter;
    tex.needsUpdate = true;
    p.textures.set(key, tex);
    p.materials.set(
      key,
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      })
    );
  }
  return p.materials.get(key);
}
