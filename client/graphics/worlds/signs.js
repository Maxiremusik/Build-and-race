import * as T from 'three';

// Stroke paths keep the kana legible on systems without Japanese fonts.
const strokes = {
  'ラ': ['M22 18H78 M13 42H86 Q80 78 39 89'],
  'ー': ['M12 50H88'], 'ン': ['M17 21L41 36 M18 84Q66 78 85 23'],
  'メ': ['M21 30L79 75 M72 14Q62 62 17 86'],
  'ス': ['M20 20H72Q58 64 12 83 M53 52L87 84'],
  'シ': ['M21 16L42 27 M13 41L34 51 M23 84Q61 82 85 26'],
  'カ': ['M15 34H81L75 78Q75 90 52 82 M45 14Q42 66 16 84'],
  'フ': ['M16 23H82Q77 71 31 86'], 'ェ': ['M29 39H72 M50 40V77 M21 77H80'],
};

function paint(ctx, { text, ink, paper, vertical }, row) {
  ctx.save();
  ctx.translate(0, 128 * row);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.font = '900 86px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!vertical && !strokes[text[0]]) ctx.fillText(text, 256, 69, 453);
  else for (const [i, glyph] of [...text].entries()) {
    ctx.save();
    ctx.translate(256 + (i - (text.length - 1) / 2) * Math.min(113, 464 / text.length), 64);
    if (vertical && glyph !== 'ー') ctx.rotate(-Math.PI / 2);
    if (strokes[glyph]) {
      ctx.translate(-50, -50);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      for (const path of strokes[glyph]) ctx.stroke(new Path2D(path));
    } else ctx.fillText(glyph, 0, 5, 90);
    ctx.restore();
  }
  ctx.restore();
}

// One atlas and one draw for all signs on a course, including the animated
// light sweep. Repeated shop names reuse their row.
export function sign(b, text, ink, paper, x, y, z, w, h, yaw = 0, animated = false) {
  b.signs ??= [];
  const matrix = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  b.signs.push({ text, ink, paper, w, h, vertical: h > w, animated, matrix: matrix.premultiply(b.frame.matrix) });
}

export function buildSigns(b) {
  if (!b.signs) return;
  const rows = new Map(), positions = [], uv = [], scan = [];
  for (const panel of b.signs) {
    const { text, ink, paper, w, h, vertical, animated, matrix } = panel;
    const key = [text, ink, paper, vertical].join('/');
    if (!rows.has(key)) rows.set(key, { panel, row: rows.size });
    const { row } = rows.get(key);
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const v = new T.Vector3((s - .5) * w, (t - .5) * h, 0).applyMatrix4(matrix);
      positions.push(v.x, v.y, v.z);
      uv.push(vertical ? 1 - t : s, row + (vertical ? 1 - s : 1 - t));
      scan.push(animated ? row + s + .22 * t : -1);
    }
  }
  for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i] / rows.size;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('scan', new T.Float32BufferAttribute(scan, 1));
  let texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = rows.size * 64;
    const ctx = canvas.getContext('2d');
    ctx.scale(.5, .5);
    for (const { panel, row } of rows.values()) paint(ctx, panel, row);
    texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
  }
  // Printed panels take the daylight and carry their own lamps after dark.
  const mat = new T.MeshStandardMaterial({ map: texture ?? null, roughness: .42 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float scan; varying float vScan;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vScan = scan;');
    shader.fragmentShader = 'varying float vScan;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `
        float backlight = mix(1.35, .16, climate.w);
        if (vScan >= 0.) backlight *= .8 + 1.1 * smoothstep(.73, .94, fract(vScan * .43 - climate.z * .28));
        totalEmissiveRadiance += diffuseColor.rgb * backlight;
        diffuseColor.rgb *= .8;`);
  };
  mat.addEventListener('dispose', () => texture?.dispose());
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Signs';
  if (!geo.attributes.normal) geo.computeVertexNormals();
  mesh.userData.ownsMat = mesh.userData.ownsGeo = true;
  b.group.add(mesh);
}
