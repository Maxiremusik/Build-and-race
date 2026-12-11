import * as T from 'three';
import { randomSource } from './primitives.js';

const presets = {
  clear:    { cloud: 0, rain: 0, wet: 0, mist: 0 },
  overcast: { cloud: 0.78, rain: 0, wet: 0, mist: 0.25 },
  rain:     { cloud: 1, rain: 1, wet: 1, mist: 0.55 },
  fog:      { cloud: 0.68, rain: 0, wet: 0.28, mist: 1 },
};
const phase = { coast: 0, canyon: 74, neon: 44 };
const { smoothstep } = T.MathUtils;

// Only the presentation clock advances this cycle. Rain arrives after the
// cloud front, and the road takes longer to dry than the air does to clear.
export function weatherAt(mode, theme, seconds) {
  if (Object.hasOwn(presets, mode)) return presets[mode];
  const t = (seconds + phase[theme]) % 108;
  const interval = (a, b, c, d) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
  const rain = interval(23, 36, 52, 64);
  return {
    cloud: interval(4, 29, 59, 92),
    rain,
    wet: interval(23, 39, 62, 100),
    mist: 0.48 * rain + 0.68 * interval(52, 69, 72, 92),
  };
}

// A seamless octave texture shared by sky, paint and road. Bake smooth
// gradients once per viewport instead of hashing every pixel each frame.
export function weatherNoise(p) {
  if (p.textures.has('weather')) return p.textures.get('weather');
  const size = 256, pixels = new Uint8Array(size * size * 4);
  const rng = randomSource(9741);
  const grid = Float32Array.from({ length: size * size }, rng);
  function noise(x, y, period) {
    const i = Math.floor(x), j = Math.floor(y);
    const u = smoothstep(x - i, 0, 1), v = smoothstep(y - j, 0, 1);
    const a = i % period, b = (i + 1) % period;
    const c = (j % period) * size, d = ((j + 1) % period) * size;
    return (grid[a + c] * (1 - u) + grid[b + c] * u) * (1 - v)
      + (grid[a + d] * (1 - u) + grid[b + d] * u) * v;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      let sum = 0;
      for (let n = 8, weight = 0.5; n <= size; n *= 2, weight *= 0.5)
        sum += noise(x * n / size, y * n / size, n) * weight;
      pixels[i * 4] = Math.round(255 * sum);
      pixels[i * 4 + 1] = Math.round(255 * noise(x / 4, y / 4, 64));
      pixels[i * 4 + 2] = Math.round(255 * grid[i]);
      pixels[i * 4 + 3] = 255;
    }
  }
  const texture = new T.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  p.textures.set('weather', texture);
  return texture;
}
