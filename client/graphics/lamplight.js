import * as T from 'three';
import { CELL } from '../../shared/physics.js';
import { air, darkMap, glowMaps } from './atmosphere.js';

// Every shop window, neon tube, street lamp and lava stream of a course adds
// to one small map seen from above. Road, ground, walls, plants and cars read
// it with a single lookup, so a street with a thousand lamps costs as much as
// one with none. The map holds light only. The clock decides how much shows.
const colour = new T.Color(), at = new T.Vector3(), step = new T.Vector3();
const axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()];

// A glowing box, from its instance matrix. Long tubes become a row of lamps.
export function glowingShape(lamps, matrix, paint, strength = 1) {
  matrix.extractBasis(...axes);
  const [short, middle, long] = [...axes].sort((a, b) => a.lengthSq() - b.lengthSq());
  const length = long.length(), area = Math.max(middle.length(), short.length()) * length;
  if (area < .02) return;
  colour.set(paint);
  const pieces = Math.min(60, Math.max(1, Math.ceil(length / 4)));
  const power = Math.min(area * .85 * strength, 46 * pieces) / pieces;
  at.setFromMatrixPosition(matrix);
  step.copy(long).divideScalar(pieces);
  for (let i = 0; i < pieces; i++) {
    const k = i - (pieces - 1) / 2;
    lamps.push([at.x + step.x * k, at.y + step.y * k, at.z + step.z * k, colour.r * power, colour.g * power, colour.b * power, 0]);
  }
}

export class Lamplight {
  area = [0, 0, 0, 0];
  tunnels = [0, 0, 0, 0];
  map = null;

  bake(lamps, tiles, tunnels, theme, light) {
    this.dispose();
    // Strips along both tunnel walls: colour, and 1 for the long metro strips.
    this.tunnels = theme === 'neon' ? [.62, 1, 1.12, 1] : theme === 'canyon' ? [1.25, .72, .36, 0] : [1.1, .95, .75, 0];
    if (!lamps.length || !tiles.length) return;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const { x, z } of tiles) {
      x0 = Math.min(x0, x * CELL); x1 = Math.max(x1, x * CELL);
      z0 = Math.min(z0, z * CELL); z1 = Math.max(z1, z * CELL);
    }
    const span = Math.max(x1 - x0, z1 - z0) + 130, cells = Math.min(light ? 224 : 384, Math.ceil(span / 1.4));
    x0 = (x0 + x1 - span) / 2;
    z0 = (z0 + z1 - span) / 2;
    const size = span / cells, sum = new Float32Array(cells * cells * 4);
    const covered = (x, y, z) => tunnels.some(t => Math.abs(x - t.x) < t.sizeX && Math.abs(z - t.z) < t.sizeZ && Math.abs(y - t.y) < 3.4);
    for (const [x, y, z, r, g, b, reach] of lamps) {
      if (covered(x, y, z)) continue;
      const power = Math.max(r, g, b), wide = Math.min(38, reach || 5 + 5.2 * Math.sqrt(power));
      const cx = (x - x0) / size - .5, cz = (z - z0) / size - .5, n = wide / size;
      for (let j = Math.max(0, Math.ceil(cz - n)); j <= Math.min(cells - 1, cz + n); j++)
        for (let i = Math.max(0, Math.ceil(cx - n)); i <= Math.min(cells - 1, cx + n); i++) {
          const d = ((i - cx) ** 2 + (j - cz) ** 2) * size * size, rim = 1 - d / (wide * wide);
          if (rim <= 0) continue;
          const share = rim * rim / (9 + d), k = (j * cells + i) * 4;
          sum[k] += r * share;
          sum[k + 1] += g * share;
          sum[k + 2] += b * share;
          sum[k + 3] += (r + g + b) * share * (y - 1.5);
        }
    }
    lamps.length = 0;
    const data = new Uint16Array(sum.length);
    for (let i = 0; i < sum.length; i++) data[i] = T.DataUtils.toHalfFloat(sum[i]);
    const map = new T.DataTexture(data, cells, cells, T.RGBAFormat, T.HalfFloatType);
    map.minFilter = map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    this.map = map;
    this.area = [x0, z0, 1 / span, 4.5];
  }

  // Several views can share a page. Each one brings its own lamps per draw.
  use() {
    glowMaps[0] = this.map ?? darkMap;
    air.glowArea.set(this.area);
    air.tunnelLight.set(this.tunnels);
  }

  dispose() {
    this.map?.dispose();
    this.map = null;
    this.area = [0, 0, 0, 0];
  }
}
