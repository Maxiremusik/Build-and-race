import { sea, floating } from './coast.js';
import { quay } from './quay.js';
import { harbourForms, holds } from './harbour.js';
import { airportForms } from './airport.js';
import { resortForms } from './resort.js';
import { seaForms } from './seamarks.js';
import { sign } from './signs.js';

const white = '#f1ede2', orange = '#d9582b', blue = '#2f6a86', yellow = '#d79a2e', ink = '#1f3340', sodium = '#ffc27a';
const paints = ['#b5482f', '#2c6f80', '#c99236', '#41608c', '#8f3a30', '#b8b09a', '#3f7a58'];
const quarter = Math.PI / 2, top = sea + 4;
const stone = { wall: '#989486', floor: '#8f8c80', foot: '#6d6757', rock: '#8a8172', finish: 'concrete', rubble: .5, seen: 95 };

// Every large form has a plain twin of the same outline for the distance.
const far = (b, metres, name, paint, ...place) => b.levels(b.p.store?.light ? metres * .6 : metres, () => b.shape(name, paint, ...place), () => b.shape(name + '-far', paint, ...place));
const crane = (b, x, z, colour) => far(b, 105, 'crane', colour, x, 0, z);

function floodlight(b, x, y, z, yaw) {
  far(b, 60, 'mast', white, x, y, z, 1, 1, 1, yaw);
  b.lamp(sodium, x + 7 * Math.sin(yaw), y + 7, z + 7 * Math.cos(yaw), 26, 26);
}

// A quay with two cranes over its edge and the yard behind them.
function terminal(b, x, z, yaw, colour, seed) {
  quay(b, x, z, 76, 38, top, yaw, stone);
  b.site(x, top, z, yaw);
  b.detail(() => { for (let i = 0; i < 6; i++) b.shape('berth', white, (i - 2.5) * 12.6, 0, 19.2); }, 105);
  for (const [i, dx] of [-22, 14].entries()) {
    crane(b, dx, 9, colour);
    for (const s of [-1, 1]) sign(b, 'TIDAL PORT', '#ffffff', ink, dx + s * 3.3, 28.6, -4.6, 9, 1.7, s * quarter);
    const out = 14 + 9 * ((seed + i) % 3);
    b.moving((node, t) => { node.position.z = out + 8 * Math.sin(t * .21 + seed + i * 2); }, () => {
      far(b, 90, 'hoist', white, dx, 0, 9);
      b.shape('container', paints[(seed + i * 3) % 7], dx, 9.3, 9);
    });
  }
  // Rows of boxes with lanes between them. The near ones show their doors.
  const height = (i, row) => i < 0 || i > 10 || row < 0 || row > 3 ? 0 : (i * 7 + row * 5 + seed * 3) % 5;
  for (let row = 0; row < 4; row++) for (let i = 0; i < 11; i++) {
    const layers = height(i, row), dx = (i - 5) * 6.5 + (i > 5 ? 1.2 : -1.2);
    for (let k = 0; k < layers; k++) {
      // Leave out what the neighbours hide on all sides.
      if (k < layers - 1 && Math.min(height(i - 1, row), height(i + 1, row), height(i, row - 1), height(i, row + 1)) > k) continue;
      const paint = paints[(i * 3 + row * 2 + k * 5 + seed) % 7], y = 1.38 + k * 2.76, dz = -16.6 + row * 3.1;
      far(b, 42, 'container', paint, dx, y, dz);
    }
  }
  far(b, 60, 'stacker', seed % 2 ? yellow : orange, seed % 2 ? 7 : -13, 0, -11.9);
  for (const s of [-1, 1]) floodlight(b, s * 35, 0, -1, s < 0 ? .5 : -.5);
}

function ship(b, x, z, yaw, colour, name, load, afloat = false) {
  b.site(x, sea, z, yaw);
  const draw = () => {
    far(b, 125, 'freighter', colour, 0, 0, 0);
    b.shape('cargo' + load, white, 0, holds.deck, holds.from + (holds.rows - 1) / 2 * holds.step);
  };
  if (afloat) return floating(b, z, draw, .21);
  draw();
  for (const s of [-1, 1]) sign(b, name, white, colour, s * 8.52, 3.95, 5, 25, 2.5, s * quarter, false, { kind: 'letters', power: .06 });
}

function silos(b, x, z, yaw, paint = '#c9c7bb') {
  quay(b, x, z, 68, 24, top, yaw, stone);
  b.site(x, top, z, yaw);
  far(b, 110, 'silo', paint, 0, 0, 0);
  b.detail(() => { for (let i = 0; i < 5; i++) b.shape('berth', white, (i - 2) * 12.6, 0, 12.2); }, 105);
  for (const dx of [-20, 6]) b.lamp(sodium, dx, 4, 8, 14, 18);
}

function tanks(b, x, z, yaw) {
  quay(b, x, z, 72, 28, top, yaw, stone);
  b.site(x, top, z, yaw);
  for (const [i, dx] of [-23, 0, 23].entries()) far(b, 90, 'tank', ['#d8d5c8', '#c7d0cf', '#d8d5c8'][i], dx, 0, -2, 1, 1 + .12 * (i % 2), 1, i * 1.3);
  b.box('#a19d90', 0, .5, 12.6, 71, 1, .4, 'concrete');
  floodlight(b, -11.5, 0, 9, .2);
  floodlight(b, 11.5, 0, 9, -.2);
}

function shed(b, x, y, z, yaw, wall, name) {
  b.site(x, y, z, yaw);
  far(b, 120, 'shed', wall, 0, 0, 0);
  sign(b, name, white, ink, 0, 7.3, 10.42, 9.6, 1.3);
  for (const dx of [-12, 0, 12]) b.lamp(sodium, dx, 5, 14, 9, 14);
}

function docks(b) {
  terminal(b, -290, -64, quarter, orange, 0);
  terminal(b, -56, 87, Math.PI, orange, 1);
  terminal(b, 168, -60, -quarter, blue, 2);
  terminal(b, 272, 49, -quarter, orange, 3);
  terminal(b, 69, -194, 0, blue, 4);
  terminal(b, -43, 257, Math.PI, yellow, 5);
  ship(b, -58, 57.4, -quarter, '#1d4257', 'ORCA LINE', 0);
  ship(b, 138.6, -64, 0, '#a8402c', 'NORDSTRAND', 1);
  ship(b, 242.6, 49, Math.PI, '#24573f', 'KELP CARRIERS', 0);
  ship(b, 69, -164.6, quarter, '#1d4257', 'ORCA LINE', 1);
  ship(b, -43, 227.6, -quarter, '#7d3340', 'MERIDIAN BAY', 1);
  ship(b, 69, 143, -quarter, '#a8402c', 'NORDSTRAND', 0, true);

  silos(b, -212, 83, Math.PI);
  silos(b, 6, -53, 0, '#cfc6ae');
  silos(b, -165, 250, Math.PI, '#cfc6ae');
  silos(b, 150, -236, 0);
  tanks(b, -168, -186, -quarter);
  tanks(b, 156, 252, Math.PI);

  quay(b, -60, -60, 46, 30, top, 0, stone);
  shed(b, -60, top, -63, 0, '#a8674c', 'SPEICHER 3');
  quay(b, -160, 46, 44, 26, top, Math.PI, stone);
  shed(b, -160, top, 47, Math.PI, '#8f5a48', 'ZOLLHOF');
  quay(b, 172, 172, 46, 30, top, -quarter, stone);
  shed(b, 175, top, 172, -quarter, '#a8674c', 'KAI 7');
}

// Long outer quays close the basin on all four sides.
function basin(b) {
  for (const [side, x, z, yaw, length, colour, hue] of [[0, -20, -352, 0, 300, orange, '#24573f'], [1, 392, -50, -quarter, 250, blue, '#a8402c'], [2, 30, 372, Math.PI, 290, yellow, '#1d4257'], [3, -404, 90, quarter, 240, orange, '#7d3340']]) {
    quay(b, x, z, length, 62, top, yaw, { ...stone, rubble: 0 });
    b.site(x, top, z, yaw);
    const count = Math.round(length / 80);
    for (let i = 0; i < count; i++) {
      const dx = (i - (count - 1) / 2) * 74;
      b.shape('crane-far', i % 2 ? colour : white, dx, 0, 21);
      b.shape('shed-far', i % 2 ? '#a8674c' : '#8f5a48', dx + 30, 0, -18);
      for (const k of b.p.store?.light ? [0, 2] : [0, 1, 2]) b.shape('pile' + (i + k) % 2, white, dx - 22 + k * 20.6, 0, 1 - 15 * (k % 2));
      b.shape('mast-far', white, dx + 37, 0, 8, 1, 1.2, 1);
    }
    b.shape('silo-far', '#c9c7bb', -length / 2 + 38, 0, -20, 1, 1.15, 1);
    b.site(x + 40.4 * Math.sin(yaw), sea, z + 40.4 * Math.cos(yaw), yaw + quarter);
    b.shape('freighter-far', hue, 0, 0, side % 2 ? 30 : -44);
    b.shape('cargo' + side % 2, white, 0, holds.deck, (side % 2 ? 30 : -44) + holds.from + (holds.rows - 1) / 2 * holds.step);
  }
}

function viaduct(b) {
  // Hammerheads meet the underside of the deck. The lower crossing at z = 0
  // sits between two of them, with the full track width and camera boom free.
  const bent = (x, z, y, along) => {
    b.site(x, y, z, along ? quarter : 0);
    const kind = y > 11 ? 'bent-high' : 'bent-low', reach = kind === 'bent-high' ? 25.6 : 19.6;
    far(b, 85, kind, white, 0, 0, 0, 1, (y - sea) / reach, 1);
  };
  for (const z of [-84, -52, -15, 15, 50, 84, 146]) bent(-108, z, 14.6);
  for (const x of [-68, -35, 0, 30]) bent(x, 192, 14.6, true);
  for (const x of [24, 58, 94, 113, 144]) bent(x, 108, 14.6, true);
  for (const x of [-24, 12, 48, 84, 120, 156, 184]) bent(x, -120, 8.6, true);
  for (const z of [-76, -40, -4, 32, 68]) bent(216, z, 8.6);
  for (const z of [84, 138]) bent(132, z, 5.6);
  bent(0, 60, 11.6);
  bent(-72, -120, 14.6, true);

  // Cable bridge over the fairway.
  b.site(-108, 15, 115.6, 0);
  b.shape('pylonbeam', white, 0, 0, 0);
  for (const s of [-1, 1]) {
    b.shape('pylon', white, 0, 0, 0, 1, 1, 1, s > 0 ? 0 : Math.PI);
    for (let i = 0; i < 6; i++) b.shape('girderbeam', white, s * 10.6, 0, (i - 2.5) * 13, 1, 1, 1, s > 0 ? 0 : Math.PI);
    for (const z of [-26, 0, 26]) b.lamp(sodium, s * 7.4, 4, z, 7, 14);
  }
}

function pilotage(b) {
  quay(b, 128, -149, 30, 17, top, 0, { ...stone, finish: 'paving' });
  b.site(128, top, -150);
  b.shape('pilots', white, 0, 0, 0);
  for (let i = -1; i < 2; i++) b.shape('berth', white, i * 9.4, 0, 9.9, .78);
  b.lamp(sodium, -2, 4, 7, 16, 18);
  b.site(174, sea + 3.4, -158, .8);
  b.shape('lighthouse', white, 0, 0, 0);
  b.lamp('#ffe7b0', 0, 12, 0, 10, 20);
  b.site(0, 0, 0);
  for (let i = 0; i < 11; i++) {
    const a = i * .571, r = 7 + 2.5 * (i % 2);
    b.shape('boulder' + i % 4, '#8a8172', 174 + Math.sin(a) * r, sea + .5, -158 + Math.cos(a) * r, 10, 8, 9, a * 3, 0, 0, 'stone');
  }
  // Moles with their lights.
  for (const [x, z, length, yaw, hue] of [[288, -158, 84, .42, '#ff4a3a'], [252, 196, 70, -.5, '#46ff8c'], [-300, 34, 60, .2, '#46ff8c'], [-262, -262, 60, -.7, '#ff4a3a']]) {
    quay(b, x, z, length, 6.4, sea + 2.6, yaw, { ...stone, rubble: 0 });
    b.site(x, sea + 2.6, z, yaw);
    b.shape('molelight', hue, length / 2 - 2.6, 0, 0);
    for (let u = -length / 2; u < length / 2; u += 6) for (const s of [-1, 1]) b.detail(() => b.shape('dolosse', white, u, -2.4, s * 5, 1.15, 1.15, 1.15, u * 1.7 + s), 130);
  }
}

function traffic(b) {
  const tug = (x, z, yaw, paint) => {
    b.site(x, sea, z, yaw);
    floating(b, x + z, () => far(b, 70, 'tug', paint, 0, 0, 0));
  };
  tug(-262, -128, 0, orange);
  tug(-262, -8, .1, blue);
  tug(96, 62, 1.2, orange);
  tug(112, -139, quarter, yellow);
  tug(34, -88, -1.2, blue);
  tug(180, 16, .4, orange);
  tug(-10, 146, 2.5, blue);
  tug(-150, 160, .8, yellow);
  // One on its round through the outer basin.
  b.site(-40, sea, -262);
  b.moving((node, t) => {
    const a = t * .075;
    node.position.set(Math.sin(a) * 120, .1 * Math.sin(t * 1.4), Math.cos(a) * 24);
    node.rotation.y = Math.atan2(Math.cos(a) * 120, -Math.sin(a) * 24);
  }, () => {
    far(b, 70, 'tug', orange, 0, 0, 0);
    b.shape('wake', white, 0, .06, -5, .9, 1, .8);
  });
  for (const [i, [x, z]] of [[-200, 48], [-186, 140], [20, 128], [62, 72], [190, -20], [240, 140], [116, -100], [30, -84], [-60, -100], [260, -110], [-60, 150], [-150, -120]].entries()) {
    b.site(x, sea, z);
    floating(b, i, () => b.shape('buoy', i % 2 ? '#c8402b' : '#2f8a57', 0, 0, 0), 1.6);
  }
}

// Concrete blocks and rocks protect the causeway. Scrub grows above them.
function banks(b) {
  const built = (x, z) => b.shores.some(s => {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    return Math.abs((x - s.x) * c - (z - s.z) * n) < s.w / 2 + 2 && Math.abs((x - s.x) * n + (z - s.z) * c) < s.d / 2 + 2;
  });
  for (let x = -262; x < 170; x += 6) for (let z = -240; z < 90; z += 6) {
    const px = x + 3 * b.random(), pz = z + 3 * b.random(), y = b.ground(px, pz);
    if (y < sea - .6 || y > sea + 2 || !b.clear(px, pz, 7) || built(px, pz)) continue;
    b.site(px, sea, pz, b.random() * 6.28);
    if (b.random() < .5) b.detail(() => b.shape('dolosse', white, 0, .3, 0, 1, 1, 1, 0, .1), 90);
    else b.detail(() => b.shape('boulder' + Math.floor(b.random() * 4), '#8a8172', 0, .4, 0, 5 + 2 * b.random(), 3.4, 4.6, 0, .1, .1, 'stone'), 80);
  }
  for (let i = 0; i < 900; i++) {
    const x = b.random() * 430 - 262, z = b.random() * 330 - 240, y = b.ground(x, z);
    if (y < sea + 3.2 || !b.clear(x, z, 2.4) || built(x, z)) continue;
    b.plant('bush', x, y - .05, z, .5 + 1.1 * b.random() ** 2, { variants: 4, warm: .5 });
  }
}

export function tidalViaduct(b) {
  harbourForms(b);
  airportForms(b, ['mast']);
  resortForms(b, ['lighthouse']);
  seaForms(b, ['buoy', 'wake']);
  viaduct(b);
  docks(b);
  basin(b);
  pilotage(b);
  traffic(b);
  banks(b);
}
