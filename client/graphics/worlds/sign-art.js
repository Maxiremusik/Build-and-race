import { strokes } from './glyphs.js';

// Everything printed or glowing on a sign, painted into its own rectangle of
// the shared atlas. Sizes are pixels, so letters keep their shape on any board.
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(Math.min(255, v * k))).join()})`;
};
const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`;
};

function glyphRun(ctx, text, w, h, vertical, draw) {
  const glyphs = [...text], n = glyphs.length;
  const cell = vertical ? Math.min(w * .86, h * .94 / n) : Math.min(h * .80, w * .92 / n);
  glyphs.forEach((glyph, i) => {
    const step = (i - (n - 1) / 2) * cell * (vertical ? 1.0 : 1.02);
    ctx.save();
    ctx.translate(w / 2 + (vertical ? 0 : step), h / 2 + (vertical ? step : 0));
    if (vertical && glyph === 'ー') ctx.rotate(Math.PI / 2);
    draw(glyph, cell);
    ctx.restore();
  });
}

// Runs the pen over the whole text. Letters without strokes use the font.
function write(ctx, text, w, h, vertical, weight, tube = false) {
  const drawn = [...text].some(glyph => strokes[glyph]);
  if (!vertical && !drawn) {
    const size = h * .74;
    ctx.font = `900 ${size}px Barlow, 'Arial Narrow', sans-serif`;
    ctx.save();
    ctx.translate(w / 2, h * .53);
    const wide = ctx.measureText(text).width;
    if (wide > w * .92) ctx.scale(w * .92 / wide, 1);
    if (tube) ctx.strokeText(text, 0, 0); else ctx.fillText(text, 0, 0);
    ctx.restore();
    return;
  }
  glyphRun(ctx, text, w, h, vertical, (glyph, cell) => {
    if (glyph === ' ') return;
    if (strokes[glyph]) {
      const k = cell * .86 / 100, line = ctx.lineWidth;
      ctx.scale(k, k);
      ctx.translate(-50, -50);
      if (!tube) ctx.lineWidth = weight; else ctx.lineWidth = line / k;
      ctx.stroke(new Path2D(strokes[glyph]));
    } else {
      ctx.font = `900 ${cell * .92}px Barlow, sans-serif`;
      if (tube) ctx.strokeText(glyph, 0, cell * .04); else ctx.fillText(glyph, 0, cell * .04);
    }
  });
}

const painters = {
  // Letters painted straight onto a hull or a wall of the same colour.
  letters(ctx, w, h, { text, ink, paper, vertical }) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    // Weathered paint is a little darker than a clean board.
    ctx.fillStyle = 'rgba(0, 0, 0, .09)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = ink;
    write(ctx, text, w, h, vertical, 13);
  },
  // Painted board with a border line.
  plate(ctx, w, h, { text, ink, paper, vertical }) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    const edge = Math.min(w, h) * .07;
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineWidth = Math.max(1.5, edge * .42);
    ctx.strokeRect(edge, edge, w - 2 * edge, h - 2 * edge);
    ctx.translate(edge, edge);
    write(ctx, text, w - 2 * edge, h - 2 * edge, vertical, 9);
  },
  // Translucent box with tubes behind it: bright in the middle, dark letters.
  box(ctx, w, h, { text, ink, paper, vertical }) {
    const long = vertical ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, 0, h);
    for (const [at, k] of [[0, .62], [.22, 1], [.78, 1], [1, .62]]) long.addColorStop(at, shade(paper, k));
    ctx.fillStyle = long;
    ctx.fillRect(0, 0, w, h);
    const edge = Math.min(w, h) * .055;
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineWidth = Math.max(1.5, edge * .5);
    ctx.strokeRect(edge, edge, w - 2 * edge, h - 2 * edge);
    ctx.translate(edge, edge);
    write(ctx, text, w - 2 * edge, h - 2 * edge, vertical, 13);
  },
  // Bent glass tubes in front of a dark panel. The glow is painted, the
  // brightness beyond white comes from the material.
  tube(ctx, w, h, { text, ink, paper, vertical }) {
    ctx.fillStyle = shade(paper, .16);
    ctx.fillRect(0, 0, w, h);
    const small = Math.min(w, h), edge = small * .08, thick = Math.max(1.6, small * .030);
    const pass = () => {
      ctx.beginPath();
      ctx.roundRect(edge, edge, w - 2 * edge, h - 2 * edge, small * .1);
      ctx.stroke();
      ctx.save();
      ctx.translate(edge, edge);
      write(ctx, text, w - 2 * edge, h - 2 * edge, vertical, 0, true);
      ctx.restore();
    };
    for (const [width, colour] of [[9, alpha(ink, .07)], [5.5, alpha(ink, .13)], [3, alpha(ink, .40)], [1.35, ink]]) {
      ctx.lineWidth = thick * width;
      ctx.strokeStyle = colour;
      pass();
    }
    ctx.lineWidth = thick * .55;
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    pass();
  },
  menu(ctx, w, h, { ink, paper, seed }) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, w, h * .16);
    const rows = 7, dish = ['#c4472d', '#d8912f', '#6d8a3a', '#8a4a2c'];
    for (let i = 0; i < rows; i++) {
      const y = h * (.24 + i * .105);
      ctx.fillStyle = '#2c2622';
      ctx.fillRect(w * .08, y, w * (.30 + .18 * ((i * 7 + seed) % 5) / 5), h * .035);
      ctx.fillRect(w * .78, y, w * .14, h * .035);
      if (i % 3 === 0) {
        ctx.fillStyle = dish[(i + seed) % 4];
        ctx.beginPath();
        ctx.arc(w * .64, y + h * .02, h * .045, 0, 7);
        ctx.fill();
      }
    }
  },
  // Four invented posters: sunset, record, noodle bowl, tower at night.
  poster(ctx, w, h, { ink, paper, seed }) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ctx.strokeStyle = ink;
    const kind = seed % 4;
    if (kind === 0) {
      ctx.beginPath();
      ctx.arc(w / 2, h * .42, w * .32, 0, 7);
      ctx.fill();
      ctx.fillStyle = paper;
      for (let i = 0; i < 5; i++) ctx.fillRect(0, h * (.42 + i * .055), w, h * (.008 + i * .005));
    } else if (kind === 1) {
      for (const [r, c] of [[.38, ink], [.30, paper], [.26, ink], [.10, paper], [.03, ink]]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(w * .5, h * .40, w * r, 0, 7);
        ctx.fill();
      }
    } else if (kind === 2) {
      ctx.save();
      ctx.translate(w * .12, h * .14);
      ctx.scale(w * .0076, w * .0076);
      ctx.lineWidth = 8;
      ctx.stroke(new Path2D(strokes['♨']));
      ctx.restore();
    } else {
      for (let i = 0; i < 5; i++) ctx.fillRect(w * (.1 + i * .17), h * (.60 - .13 * ((i * 3 + seed) % 4)), w * .12, h * .5);
      ctx.beginPath();
      ctx.arc(w * .74, h * .16, w * .09, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = ink;
    ctx.fillRect(w * .12, h * .84, w * .76, h * .045);
    ctx.fillRect(w * .12, h * .91, w * .46, h * .025);
  },
  // Departures with amber dots on black.
  board(ctx, w, h, { text, ink, paper }) {
    ctx.fillStyle = '#07090c';
    ctx.fillRect(0, 0, w, h);
    const rows = text.split('\n'), pitch = h / (rows.length + .3);
    ctx.textAlign = 'left';
    rows.forEach((row, i) => {
      const y = pitch * (i + .65), cells = row.split('|');
      ctx.font = `700 ${pitch * .62}px Barlow, sans-serif`;
      ctx.fillStyle = i ? ink : paper;
      ctx.fillText(cells[0], w * .03, y, w * .18);
      ctx.fillText(cells[1] ?? '', w * .24, y, w * .52);
      ctx.fillText(cells[2] ?? '', w * .84, y, w * .13);
    });
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.4);
  },
  clock(ctx, w, h, { ink, paper }) {
    ctx.fillStyle = '#0d1116';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.arc(0, 0, w * .48, 0, 7);
    ctx.fill();
    ctx.fillStyle = ink;
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillRect(-w * .014, -w * .44, w * .028, w * (i % 3 === 2 ? .11 : .06));
    }
    ctx.save();
    ctx.rotate(.21);
    ctx.fillRect(-w * .022, -w * .27, w * .044, w * .32);
    ctx.restore();
    ctx.rotate(2.6);
    ctx.fillRect(-w * .015, -w * .39, w * .03, w * .46);
  },
};

export function paintSign(ctx, w, h, panel) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  painters[panel.kind](ctx, w, h, panel);
  ctx.restore();
}
