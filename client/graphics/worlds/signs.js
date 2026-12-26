import * as T from 'three';
import { paintSign } from './sign-art.js';

// One atlas and one draw for all signs on a course, including the animated
// light sweep. Equal boards share their picture. `kind` picks the painter,
// `power` how bright the board shines after dark.
export function sign(b, text, ink, paper, x, y, z, w, h, yaw = 0, animated = false, { kind = 'plate', power = 1.35, seed = 0, tilt = 0 } = {}) {
  b.signs ??= [];
  const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, yaw, 0, 'YXZ')).setPosition(x, y, z);
  b.signs.push({ text, ink, paper, w, h, kind, power, seed, vertical: h > w, animated, matrix: matrix.premultiply(b.frame.matrix) });
}

// Shelves of equal height, tallest first. Returns the height of the sheet.
function pack(cells, wide, metre) {
  let x = 0, y = 0, shelf = 0;
  for (const cell of cells) {
    const most = Math.min(1, wide * .5 / (Math.max(cell.panel.w, cell.panel.h) * metre));
    cell.w = Math.max(16, Math.round(cell.panel.w * metre * most));
    cell.h = Math.max(16, Math.round(cell.panel.h * metre * most));
  }
  for (const cell of [...cells].sort((a, b) => b.h - a.h)) {
    if (x + cell.w + 4 > wide) { x = 0; y += shelf; shelf = 0; }
    Object.assign(cell, { x: x + 2, y: y + 2 });
    x += cell.w + 4;
    shelf = Math.max(shelf, cell.h + 4);
  }
  return y + shelf;
}

export function buildSigns(b) {
  if (!b.signs) return;
  const cells = new Map(), positions = [], uv = [], scan = [];
  for (const panel of b.signs) {
    const { kind, text, ink, paper, w, h, seed } = panel;
    panel.key = [kind, text, ink, paper, seed, (w / h).toFixed(1)].join('/');
    const same = cells.get(panel.key);
    if (!same || same.panel.w < w) cells.set(panel.key, { panel });
  }
  const wide = b.p.store?.light ? 1024 : 2048;
  let metre = b.p.store?.light ? 40 : 84, tall = pack([...cells.values()], wide, metre);
  while (tall > wide) tall = pack([...cells.values()], wide, metre *= .88);
  tall = Math.max(4, Math.ceil(tall / 4) * 4);
  [...cells.values()].forEach((cell, i) => { cell.phase = i; });
  for (const { key, w, h, animated, matrix, power } of b.signs) {
    const cell = cells.get(key);
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const v = new T.Vector3((s - .5) * w, (t - .5) * h, 0).applyMatrix4(matrix);
      positions.push(v.x, v.y, v.z);
      uv.push((cell.x + s * cell.w) / wide, 1 - (cell.y + (1 - t) * cell.h) / tall);
      scan.push(animated ? cell.phase + s + .22 * t : -1, power, s, t);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('scan', new T.Float32BufferAttribute(scan, 4));
  geo.computeVertexNormals();
  let texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = wide;
    canvas.height = tall;
    const ctx = canvas.getContext('2d');
    for (const { panel, x, y, w, h } of cells.values()) {
      ctx.save();
      ctx.translate(x, y);
      paintSign(ctx, w, h, panel);
      ctx.restore();
    }
    texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.premultiplyAlpha = true;
  }
  // Printed panels take the daylight and carry their own lamps after dark.
  // Bare letters blend with the hull. A hard cut would break thin strokes apart.
  const bare = b.signs.some(({ kind }) => kind === 'letters');
  const mat = new T.MeshStandardMaterial({ map: texture ?? null, roughness: .42, transparent: bare, alphaTest: bare ? .04 : 0 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 scan; varying vec4 vScan;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vScan = scan;');
    shader.fragmentShader = 'varying vec4 vScan;\n' + shader.fragmentShader
      // Lettering smaller than the screen can hold is read from a softer level.
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec2 texel = fwidth(vMapUv) * vec2(textureSize(map, 0));
          float tiny = max(texel.x, texel.y);
          diffuseColor *= texture2D(map, vMapUv, .5 * smoothstep(1., 2.5, tiny));
          // Letters painted on a hull have nothing behind them.
          diffuseColor.rgb /= pow(max(diffuseColor.a, .01), 2.2);
        #else
          float tiny = 1.;
        #endif`)
      // Lit from within. The glare of the headlights must not bleach the lettering.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.directSpecular *= .15;')
      .replace('#include <emissivemap_fragment>', `
        float backlight = vScan.y * mix(1., .12, climate.w);
        if (vScan.x >= 0.) backlight *= .8 + 1.1 * smoothstep(.73, .94, fract(vScan.x * .43 - climate.z * .28));
        // A board fades into its dark housing over the last two pixels, so a bright
        // edge glides across the screen instead of jumping.
        vec2 rim = min(vScan.zw, 1. - vScan.zw) / max(fwidth(vScan.zw), vec2(1e-5));
        // Squared, because the tone curve lifts the dim half of the ramp.
        float edge = clamp(.4 * min(rim.x, rim.y), 0., 1.);
        diffuseColor.rgb *= edge * edge;
        backlight *= mix(1., .55, smoothstep(1.2, 4., tiny));
        totalEmissiveRadiance += diffuseColor.rgb * backlight;
        diffuseColor.rgb *= .8;`);
  };
  mat.addEventListener('dispose', () => texture?.dispose());
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Signs';
  mesh.userData.ownsMat = mesh.userData.ownsGeo = true;
  b.group.add(mesh);
}
