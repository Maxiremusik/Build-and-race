import { tr } from '../i18n.js';
import * as T from 'three';

const panelInk = '#11191e';
const white = '#f5f8f5';
const muted = '#abc1c6';
const amber = '#ffac5d';
const mint = '#83ead5';
const EDGE = '#577177';

// These planes sit in the car in metres. Their matrices never follow the user's head.
function display(mount, name, pixels, width, position, angle = 0) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = pixels;
  const ctx = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const geometry = new T.PlaneGeometry(width, width * canvas.height / canvas.width);
  const material = new T.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false, fog: false,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.rotation.y = angle;
  mesh.renderOrder = 4;
  mesh.visible = false;
  mount.add(mesh);
  return { canvas, ctx, texture, mesh };
}

function plate(ctx, w, h, cut = 12) {
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.moveTo(2, 2);
  ctx.lineTo(w - cut, 2);
  ctx.lineTo(w - 2, cut);
  ctx.lineTo(w - 2, h - 2);
  ctx.lineTo(cut, h - 2);
  ctx.lineTo(2, h - cut);
  ctx.closePath();
  ctx.fillStyle = panelInk;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = EDGE;
  ctx.stroke();
}

function label(ctx, value, x, y, font, color = white, maxWidth = Infinity) {
  const text = String(value ?? '');
  if (!text) return;
  ctx.fillStyle = color;
  ctx.font = font;
  // An ellipsis keeps long driver/track names legible at the same text size.
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let end = text.length - 1;
  while (end > 0 && ctx.measureText(text.slice(0, end) + '…').width > maxWidth) end--;
  ctx.fillText(text.slice(0, end) + '…', x, y);
}

const letters = (size) => '700 ' + size + 'px Barlow, Arial, sans-serif';
const digits = (size) => '700 ' + size + 'px Condensed, Arial, sans-serif';
const tach = (size) => 'italic 800 ' + size + 'px Display, Arial, sans-serif';

function paintInstruments(panel, state) {
  const { ctx } = panel;
  plate(ctx, 880, 174);
  ctx.fillStyle = amber;
  ctx.fillRect(5, 8, 7, 147);
  const pedals = state.pedals;
  label(ctx, Math.round(Math.abs(state.speed || 0)), 30, pedals ? 78 : 100, tach(pedals ? 76 : 90), white, 170);
  label(ctx, 'KM/H', 33, pedals ? 104 : 141, letters(22), amber);
  if (pedals) {
    // Feedback sits below the speedometer: left hand brake, right hand gas.
    for (const [key, title, x, color] of [['brake', tr('BREMSE'), 28, amber], ['gas', 'GAS', 119, mint]]) {
      const missing = state.missingPedal === key || state.missingPedal === 'both';
      label(ctx, missing ? title + ' !' : title, x, 134, letters(19), missing ? amber : white);
      ctx.fillStyle = '#3b5057';
      ctx.fillRect(x, 144, 74, 11);
      const fill = Math.round(Math.max(0, Math.min(1, pedals[key] || 0)) * 74);
      if (fill) {
        ctx.fillStyle = color;
        ctx.fillRect(x, 144, fill, 11);
      }
    }
  }
  for (const x of [209, 492, 667]) {
    ctx.fillStyle = '#31444a';
    ctx.fillRect(x, 23, 2, 84);
  }
  const columns = [
    [232, 250, tr('ZEIT'), state.time],
    [516, 134, 'CHECKPOINT', state.checkpoint],
    [687, 168, state.positionLabel || 'POSITION', state.position],
  ];
  for (const [x, width, descriptor, value] of columns) {
    label(ctx, descriptor, x, 49, letters(19), muted, width);
    label(ctx, value || '–', x, 98, digits(44), white, width);
  }
  ctx.fillStyle = '#26353b';
  ctx.fillRect(232, 116, 623, 2);
  label(ctx, state.round, 232, 151, letters(23), white, 306);
  // Connection can be a latency, a local session, or the actual reconnect status.
  label(ctx, state.connection, 555, 151, letters(23), mint, 296);
  panel.texture.needsUpdate = true;
}

function paintNavigation(panel, state) {
  const { ctx } = panel;
  plate(ctx, 396, 302);
  ctx.fillStyle = mint;
  ctx.fillRect(6, 17, 4, 25);
  label(ctx, state.sector || tr('STRECKE'), 20, 38, letters(25), white, 246);
  ctx.textAlign = 'right';
  label(ctx, state.distance, 373, 38, digits(25), mint, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#26353b';
  ctx.fillRect(19, 54, 355, 2);
  const hands = state.inputMode === 'hands';
  const timing = [state.ghostTime, state.sectorTime].filter(Boolean);
  const bottom = hands ? 255 : 295;
  const mapHeight = bottom - 58 - timing.length * 26;
  const mapWidth = Math.min(341, mapHeight * 1.49);
  if (state.map) ctx.drawImage(state.map, (396 - mapWidth) / 2, 57, mapWidth, mapHeight);
  for (let i = 0; i < timing.length; i++)
    label(ctx, timing[i], 20, 57 + mapHeight + 25 * (i + 1), letters(21), mint, 355);
  if (hands) {
    const holding = state.menuProgress > 0;
    ctx.fillStyle = '#3b5057';
    ctx.fillRect(20, 258, 355, holding ? 5 : 2);
    if (holding) {
      ctx.fillStyle = amber;
      ctx.fillRect(20, 258, 355 * state.menuProgress, 5);
    }
    const note = handRecovery()[state.missingPedal] || tr('Menü · Daumen + Mittelfinger links');
    label(ctx, note, 20, 287, letters(21), holding || state.missingPedal ? amber : muted, 355);
  }
  panel.texture.needsUpdate = true;
}

const handRecovery = () => ({
  gas: tr('Gas · rechte Finger kurz öffnen'),
  brake: tr('Bremse · linke Finger kurz öffnen'),
  both: tr('Beide Hände kurz öffnen'),
});

function buttonRow(ctx, x, y, width, height, text, selected) {
  ctx.fillStyle = selected ? amber : '#203037';
  ctx.fillRect(x, y, width, height);
  const color = selected ? '#162025' : white;
  if (selected) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + height / 2 - 7);
    ctx.lineTo(x + 22, y + height / 2);
    ctx.lineTo(x + 14, y + height / 2 + 7);
    ctx.fill();
  }
  label(ctx, text, x + 34, y + height / 2 + 10, letters(29), color, width - 47);
}

const drivingHelp = () => [
  [tr('Linker Stick'), tr('Lenken')],
  [tr('L-Griff halten'), tr('Mit beiden Händen lenken')],
  [tr('Rechter Trigger'), tr('Gas')],
  [tr('Linker Trigger'), tr('Bremsen / zurück')],
  [tr('Rechter Griff'), tr('Driften')],
  ['A', 'Respawn'],
  ['X', tr('Sitz zentrieren')],
  ['B', tr('Menü / zurück')],
];

const handHelp = () => [
  [tr('Lenken'), tr('Beide Hände neigen')],
  [tr('Gas'), tr('Rechter Zeigefinger')],
  [tr('Bremsen'), tr('Linker Zeigefinger')],
  [tr('Handbremse'), tr('Rechter Mittelfinger')],
  [tr('Menü halten'), tr('Linker Mittelfinger')],
];

function paintMenu(panel, menu, selected, inputMode) {
  const { ctx } = panel;
  plate(ctx, 1024, 664, 27);
  ctx.fillStyle = amber;
  ctx.fillRect(36, 32, 54, 6);
  label(ctx, menu.title, 34, 94, tach(61), white, 938);
  label(ctx, menu.subtitle, 37, 136, letters(27), muted, 950);
  ctx.fillStyle = EDGE;
  ctx.fillRect(36, 159, 948, 2);
  const rows = menu.rows || [];
  const actionX = rows.length ? 635 : 36;
  const actionWidth = rows.length ? 349 : 442;
  const actions = menu.actions || [];
  const rowStep = Math.min(65, Math.floor(402 / Math.max(1, actions.length)));
  actions.forEach((action, i) => {
    buttonRow(ctx, actionX, 180 + i * rowStep, actionWidth, rowStep - 6, action.label, i === selected);
  });
  if (rows.length) {
    const table = typeof rows[0] === 'object';
    const top = table ? 212 : 182;
    if (table) {
      for (const [x, heading] of [[52, tr('PL.')], [119, tr('FAHRER')],
        [372, menu.title === tr('Gesamtwertung') ? tr('SIEGE') : tr('ZEIT')], [540, tr('PKT.')]])
        label(ctx, heading, x, 197, letters(20), muted);
    }
    const step = Math.min(52, Math.floor((587 - top) / rows.length));
    rows.forEach((text, i) => {
      const y = top + i * step;
      ctx.fillStyle = i % 2 ? panelInk : '#1e2b31';
      ctx.fillRect(36, y, 578, step - 2);
      const baseline = y + step / 2 + 9;
      if (table) {
        if (text.own) {
          ctx.fillStyle = mint;
          ctx.fillRect(36, y, 5, step - 2);
        }
        label(ctx, text.place, 52, baseline, digits(27), white, 63);
        label(ctx, text.name, 119, baseline, letters(26), text.own ? mint : white, 235);
        label(ctx, text.value, 372, baseline, digits(27), white, 157);
        label(ctx, text.points, 540, baseline, digits(27), white, 62);
      } else label(ctx, text, 53, baseline, letters(27), white, 550);
    });
  } else if (inputMode === 'hands') {
    label(ctx, tr('HANDSTEUERUNG'), 516, 209, letters(25), mint);
    label(ctx, tr('Daumen und Finger zusammenführen'), 516, 252, letters(25), white, 470);
    handHelp().forEach(([action, gesture], i) => {
      const y = 311 + i * 53;
      label(ctx, action, 516, y, letters(25), muted, 164);
      label(ctx, gesture, 690, y, letters(26), white, 296);
    });
    label(ctx, tr('Controller nutzen · Taste kurz drücken'), 516, 575, letters(22), mint, 470);
  } else if (inputMode === 'none') {
    label(ctx, tr('EINGABE VERBINDEN'), 516, 209, letters(25), mint);
    label(ctx, tr('Zeige beide Hände oder nimm'), 516, 270, letters(28), white, 463);
    label(ctx, tr('deine Touch-Controller auf.'), 516, 310, letters(28), white, 463);
  } else {
    label(ctx, 'TOUCH-CONTROLLER', 516, 209, letters(25), mint);
    drivingHelp().forEach(([key, action], i) => {
      const y = 249 + i * (menu.handTracking ? 40 : 45);
      label(ctx, key, 516, y, letters(24), white, 200);
      label(ctx, action, 726, y, letters(24), muted, 261);
    });
    if (menu.handTracking)
      label(ctx, tr('Hände nutzen · Controller ablegen'), 516, 575, letters(22), mint, 470);
  }
  ctx.fillStyle = '#2b3d43';
  ctx.fillRect(36, 597, 948, 2);
  if (inputMode === 'hands') {
    label(ctx, tr('Links Daumen + Zeigefinger · Weiter'), 38, 638, letters(26), white, 458);
    label(ctx, tr('Rechts Daumen + Zeigefinger · OK'), 518, 638, letters(26), amber, 456);
  } else if (inputMode !== 'none') {
    label(ctx, tr('Linker Stick  ↑ ↓    Auswahl'), 38, 638, letters(26), white);
    label(ctx, tr('A    Bestätigen'), 627, 638, letters(26), amber, 344);
  }
  panel.texture.needsUpdate = true;
}

function paintSignal(panel, countdown, message, inputMode) {
  const { ctx } = panel;
  ctx.clearRect(0, 0, 768, 144);
  ctx.save();
  ctx.textAlign = 'center';
  if (countdown && inputMode === 'hands' && message.includes('\n')) {
    const [title, detail] = message.split('\n');
    plate(ctx, 163, 144, 16);
    label(ctx, countdown, 81, 108, tach(82), countdown.startsWith(tr('LOS')) ? mint : amber, 139);
    ctx.translate(174, 0);
    plate(ctx, 594, 144, 16);
    label(ctx, title, 297, 61, letters(30), white, 562);
    label(ctx, detail, 297, 106, letters(25), mint, 562);
  } else if (countdown) {
    ctx.translate(240, 0);
    plate(ctx, 288, 144, 16);
    label(ctx, countdown, 144, 111, tach(104), countdown.startsWith(tr('LOS')) ? mint : amber, 251);
  } else {
    plate(ctx, 768, 144, 16);
    ctx.font = letters(40);
    if (message.includes('\n')) {
      const [title, detail] = message.split('\n');
      label(ctx, title, 384, 62, letters(39), white, 708);
      label(ctx, detail, 384, 111, letters(33), mint, 708);
    } else if (ctx.measureText(message).width <= 708) {
      label(ctx, message, 384, 88, letters(40), white);
    } else {
      const words = message.split(/\s+/);
      ctx.font = letters(33);
      let line = words.shift() || '';
      while (words.length && ctx.measureText(line + ' ' + words[0]).width <= 708)
        line += ' ' + words.shift();
      label(ctx, line, 384, 66, letters(33), white, 708);
      label(ctx, words.join(' '), 384, 109, letters(33), white, 708);
    }
  }
  ctx.restore();
  panel.texture.needsUpdate = true;
}

export class XRCockpitHUD {
  constructor(mount) {
    // The physical dials start about 70 cm ahead of the driver's eyes.
    // Keep the digital instruments in front of them at the same viewing angle.
    this.instruments = display(mount, tr('VR Instrumente'), [880, 174], 0.39, [0, -0.106, -0.65]);
    this.navigation = display(mount, tr('VR Streckenmonitor'), [396, 302], 0.230, [0.416, -0.150, -0.864], -0.34);
    this.dialog = display(mount, tr('VR Rennmenü'), [1024, 664], 0.95, [0, 0.075, -1.17]);
    this.signal = display(mount, tr('VR Rennsignal'), [768, 144], 1.02, [0, 0.32, -1.88]);
    this.selected = 0;
    this.menu = null;
    this.nextTelemetry = -Infinity;
    this.nextMap = -Infinity;
    this.key = '';
    this.menuPaint = '';
    this.lastSignal = '';
    this.lastMode = null;
    this.holdStep = 0;
  }
  update(state, now = performance.now()) {
    const menu = state.menu || null;
    const key = menu ? [menu.title, ...(menu.actions || []).map(action => action.id)].join('\u001f') : '';
    if (key !== this.key) this.selected = 0;
    this.key = key;
    this.menu = menu;
    this.dialog.mesh.visible = Boolean(menu);
    this.instruments.mesh.visible = !menu;
    this.navigation.mesh.visible = !menu && Boolean(state.map);
    const count = String(state.countdown ?? '');
    const message = String(state.message || '');
    const modeChanged = this.lastMode !== state.inputMode;
    this.lastMode = state.inputMode;
    this.signal.mesh.visible = !menu && Boolean(count || message);
    if (menu) {
      const content = JSON.stringify([menu.title, menu.subtitle, menu.rows, menu.actions, menu.handTracking, this.selected, state.inputMode]);
      if (content !== this.menuPaint) {
        paintMenu(this.dialog, menu, this.selected, state.inputMode);
        this.menuPaint = content;
      }
      return;
    }
    const status = count + '\u001f' + message;
    if (this.signal.mesh.visible && (modeChanged || status !== this.lastSignal)) {
      paintSignal(this.signal, count, message, state.inputMode);
    }
    this.lastSignal = status;
    // Telemetry is sampled, while the stereo position of each panel updates at headset refresh.
    if (modeChanged || now >= this.nextTelemetry) {
      paintInstruments(this.instruments, state);
      this.nextTelemetry = now + 125;
    }
    const holdStep = Math.round((state.menuProgress || 0) * 5);
    if (this.navigation.mesh.visible && (modeChanged || now >= this.nextMap || this.holdStep !== holdStep)) {
      paintNavigation(this.navigation, state);
      this.nextMap = now + 250;
      this.holdStep = holdStep;
    }
  }
  move(direction) {
    const count = this.menu?.actions?.length || 0;
    if (!count || !direction) return;
    this.selected = (this.selected + Math.sign(direction) + count) % count;
  }
  selectedAction() {
    return this.menu?.actions?.[this.selected]?.id ?? null;
  }
  dispose() {
    for (const panel of [this.instruments, this.navigation, this.dialog, this.signal]) {
      panel.mesh.removeFromParent();
      panel.mesh.geometry.dispose();
      panel.mesh.material.dispose();
      panel.texture.dispose();
      panel.canvas.width = panel.canvas.height = 1;
    }
    this.menu = null;
  }
}
