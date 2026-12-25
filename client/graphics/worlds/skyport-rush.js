import * as T from 'three';
import { sea, floating } from './coast.js';
import { quay } from './quay.js';
import { airportForms, BAY } from './airport.js';
import { aircraftForms } from './aircraft.js';
import { seaForms } from './seamarks.js';
import { boatForms } from './boats.js';
import { sign } from './signs.js';

const white = '#f4f1e8', navy = '#17304a', gold = '#ffb943', yellow = '#d9a62c', half = Math.PI / 2;
// Three invented airlines, told apart by their tails.
const lune = '#d64a30', koralle = '#1b7f8b', cirra = '#27406e', liveries = [lune, koralle, cirra];

const jetAt = (b, paint, x, y, z, yaw) => b.levels(140, () => b.shape('jet', paint, x, y, z, 1, 1, 1, yaw), () => b.shape('jet-far', paint, x, y, z, 1, 1, 1, yaw));

// Flat paint on the apron, a little above it.
const stripe = (b, x, y, z, w, d, colour = yellow, yaw = 0) => b.box(colour, x, y + .02, z, w, .06, d, 'matte', yaw);

function terminal(b, x, y, z, yaw, bays) {
  b.site(x, y, z, yaw);
  for (let i = 0; i < bays; i++) {
    const dx = (i - (bays - 1) / 2) * BAY;
    b.levels(90, () => b.shape('hall', white, dx, 0, 0), () => b.shape('hall-far', white, dx, 0, 0));
    if (i % 2) b.lamp('#ffdca6', dx, 3.4, 20, 9, 18);
  }
  for (const s of [-1, 1]) b.shape(s > 0 ? 'gable-a' : 'gable-b', white, s * bays * BAY / 2, 0, 0);
  // Name on the roof edge, carried by struts.
  b.box(navy, 0, 20.4, 23.8, 33, 4.6, .4, 'metal');
  for (let k = -3; k <= 3; k++) b.beam('#8c969b', [k * 4.8, 17.6, 21.4], [k * 4.8, 21.4, 23.5], .22, .22, 'metal');
  sign(b, 'SKYPORT', '#ffffff', navy, 0, 20.4, 24.05, 32, 4.1, 0, true);
}

// A jet nose-in at a gate. The site stands at the wall of the pier.
function gate(b, i, { bridged = true } = {}) {
  const paint = liveries[i % 3];
  if (bridged) b.shape('bridge', white, 0, 0, 0);
  jetAt(b, paint, 0, 4.6, 25.2, Math.PI);
  b.detail(() => b.shape('gear', white, 0, 4.6, 25.2, 1, 1, 1, Math.PI), 200);
  stripe(b, 0, 0, 27, .26, 44);
  stripe(b, 0, 0, 9.4, 3, .3);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) stripe(b, s * 22.6, 0, 8 + k * 9, .2, 6, '#e9e6dc');
  b.detail(() => {
    b.shape('fueller', '#e8e4d8', 12.6, 0, 26, 1, 1, 1, .15);
    b.shape('baggage', paint, -9, 0, 38, 1, 1, 1, i);
    b.shape('stairs', i % 2 ? white : '#e0b13a', -4.4, 0, 37.4, 1, 1, 1, -half);
    b.shape('pushback', '#e0b13a', 8.6, 0, 9, 1, 1, 1, 2.6);
  });
}

function pier(b, x, y, z, yaw, bays) {
  b.site(x, y, z, yaw);
  for (let i = 0; i < bays; i++) {
    const dx = (i - (bays - 1) / 2) * BAY;
    b.levels(110, () => b.shape('concourse', white, dx, 0, 0), () => b.shape('concourse-far', white, dx, 0, 0));
  }
}

function floodlight(b, x, y, z, yaw, reach = 26) {
  b.site(x, y, z, yaw);
  b.shape('mast', white, 0, 0, 0);
  b.lamp('#fff0d2', 0, 9, 8, 24, reach);
}

function tower(b, x, z, height, base) {
  quay(b, x, z, 27, 27, base, 0, { wall: '#bdb8aa', floor: '#c9c3b4', rubble: .55, seen: 135 });
  b.site(x, base, z);
  b.box('#6d7a84', 0, 3.6, -1, 19, 7.2, 15, 'office');
  b.box(white, 0, 7.4, -1, 20, .5, 16, 'concrete');
  b.box('#ffdca6', 0, 3.2, 6.64, 6, .14, .1, 'light');
  b.box(white, 0, 3.5, 7.6, 8, .3, 2.6, 'concrete');
  b.shape('shaft', white, 0, 0, 0, 1, (height - base) / 10, 1);
  b.site(x, height, z);
  b.shape('control', white, 0, 0, 0);
  b.moving((node, t) => { node.rotation.y = t * 1.65; }, () => b.shape('radar', white, 0, 13.4, 0));
}

function shuttle(b) {
  b.site(-220, 5.6, -86);
  for (let z = -144; z <= 144; z += 18) {
    b.shape('track', white, 0, 0, z);
    b.shape('trackpost', white, 0, 0, z);
  }
  b.moving((node, t) => { node.position.z = 112 * Math.sin((t - 6) * .22); }, () => {
    for (let i = -2; i <= 2; i++) {
      const end = Math.abs(i) === 2, z = i * 13;
      b.shape(end ? 'traincar-end' : 'traincar', lune, 0, .1, z, 1, 1, 1, i < 0 ? Math.PI : 0);
      // The skirts of the car hide the running gear.
      b.box('#eceae2', 0, 1.7, z - Math.sign(i) * (end ? 1.2 : 0), 4.04, 4.4, end ? 10 : 12.6, 'windows');
    }
  });
}

function west(b) {
  quay(b, -286, -156, 140, 50, -.2, half, { finish: 'concrete', rubble: .55, seen: 135 });
  terminal(b, -287, -.2, -155, half, 13);
  quay(b, -306, -12, 148, 80, -.3, half, { wall: '#bdb8aa', floor: '#a8a8a2', finish: 'concrete', rubble: .55, seen: 135 });
  pier(b, -335, -.3, -12, half, 13);
  for (const [i, z] of [-59, -12, 35].entries()) {
    b.site(-328, -.3, z, half);
    gate(b, i);
  }
  for (const z of [-83, -35.5, 11.5, 59]) floodlight(b, -268.5, -.3, z, -half);
  b.site(-272, -.3, -12);
  for (const s of [-1, 1]) stripe(b, s * 3, 0, 0, .2, 146, '#e9e6dc');
  b.moving((node, t) => { node.position.z = 62 * Math.sin(t * .13); }, () => b.shape('shuttlebus', koralle, 0, 0, 0));
  tower(b, -194, 64, 38, -1.4);
}

function north(b) {
  // The hall stands on two lower storeys, level with the road that passes it.
  quay(b, 83, -279, 142, 54, 1.2, 0, { wall: '#bdb8aa', finish: 'concrete', rubble: .55, seen: 135 });
  b.site(83, 1.2, -278);
  for (let i = 0; i < 13; i++) b.shape('arrivals', white, (i - 6) * BAY, 0, 0);
  terminal(b, 83, 12, -278, 0, 13);
  quay(b, 217, -310, 122, 72, 1.2, 0, { wall: '#bdb8aa', floor: '#a8a8a2', finish: 'concrete', rubble: .55, seen: 135 });
  pier(b, 213, 1.2, -336, 0, 10);
  for (const [i, x] of [188, 236].entries()) {
    b.site(x, 1.2, -329);
    gate(b, i + 1);
  }
  for (const x of [162, 212, 262]) floodlight(b, x, 1.2, -277, Math.PI);
  tower(b, 60, -171, 53, -1.4);
}

// Apron and hangar in the cutting between the last two flyovers. Both upper
// roads and the lower checkpoint lane stay clear.
function cutting(b) {
  quay(b, -40, -164, 58, 56, 2.4, 0, { floor: '#a8a8a2', finish: 'concrete', rubble: .55, seen: 135 });
  quay(b, -43, -215, 64, 46, 2.3, 0, { floor: '#a8a8a2', finish: 'concrete', rubble: .55, seen: 135 });
  b.site(-40, 2.4, -216);
  b.levels(200, () => b.shape('hangar', white, 0, 0, 0), () => b.shape('hangar-far', white, 0, 0, 0));
  sign(b, 'HANGAR 3', '#f4f1e8', navy, 0, 13.4, 20.8, 13, 2);
  for (const x of [-12, 0, 12]) b.lamp('#ffeccc', x, 8, 12, 22, 24);
  b.site(-40, 2.4, -165);
  jetAt(b, lune, 0, 4.6, 0, 0);
  b.detail(() => {
    b.shape('gear', white, 0, 4.6, 0);
    b.shape('stairs', '#e0b13a', 4.4, 0, 12.3, 1, 1, 1, half);
    b.shape('fueller', '#e8e4d8', 12.4, 0, 1, 1, 1, 1, Math.PI - .12);
    b.shape('baggage', koralle, -9, 0, 15, 1, 1, 1, -.5);
    b.shape('pushback', '#e0b13a', -5, 0, 25, 1, 1, 1, 2.4);
  }, 200);
  stripe(b, 0, 0, 1, .26, 53);
  for (const s of [-1, 1]) stripe(b, s * 21.6, 0, 0, .3, 50, '#e9e6dc');
  for (const s of [-1, 1]) floodlight(b, -40 + s * 18, 2.4, -139, Math.PI + s * .5);

  // Service road below the loop.
  b.site(-31, 3, -99, half);
  b.box('#7e8286', 0, -8, 0, 12, 16, 190, 'concrete');
  b.box('#55595e', 0, -.02, 0, 10.6, .12, 189, 'paving');
  for (let z = -90; z <= 90; z += 9) stripe(b, 0, .05, z, .2, 4, '#e9e6dc');
  for (const s of [-1, 1]) {
    stripe(b, s * 5, .05, 0, .16, 189);
    b.box('#c9c6bb', s * 5.75, .36, 0, .34, .72, 190, 'concrete');
    for (let z = -84; z <= 84; z += 14) b.box('#3f7bff', s * 5.75, .84, z, .16, .22, .16, 'light');
    b.moving((node, t) => {
      node.position.set(2.6 * s, .1, 84 * Math.sin(t * .16 + s));
      node.rotation.y = Math.cos(t * .16 + s) < 0 ? Math.PI : 0;
    }, () => b.shape(s > 0 ? 'shuttlebus' : 'baggage', s > 0 ? koralle : lune, 0, 0, s > 0 ? 0 : 5));
  }
}

function flights(b) {
  // The first crossing is low over the start straight. Climb before the
  // upper deck. Both ends of the loop are beyond the coastal backdrop.
  b.site(0, 0, -40, half);
  b.moving((node, time) => {
    const x = ((time + 8) % 36) * 44 - 900;
    node.position.set(0, 17 + Math.max(0, x + 230) * .155, x);
    node.rotation.x = -.155 * T.MathUtils.smoothstep(x, -270, -190);
  }, () => b.shape('jet', lune, 0, 0, 0));

  // A low pass along the ocean runway, pulling up over the far threshold.
  b.site(315, 0, 0, Math.PI);
  b.moving((node, time) => {
    const distance = ((time + 20) % 42) * 44 - 924;
    node.position.set(0, 9 + Math.max(0, Math.abs(distance) - 125) * .12, distance);
    node.rotation.x = -.12 * Math.sign(distance) * T.MathUtils.smoothstep(Math.abs(distance), 95, 155);
    node.rotation.z = .12 * Math.sin(time * .45);
  }, () => b.shape('jet', koralle, 0, 0, 0));
}

function runway(b) {
  quay(b, 315, 0, 68, 590, 0, 0, { wall: '#a9a59a', floor: '#8d8f8d', finish: 'concrete', rubble: .55, seen: 135 });
  b.site(315, 0, 0);
  b.box('#44484d', 0, -.02, 0, 46, .1, 584, 'paving');
  for (const s of [-1, 1]) {
    stripe(b, s * 21.6, .04, 0, .9, 580, '#e9e6dc');
    for (let z = -280; z <= 280; z += 28) b.box(z % 56 ? '#fff2d6' : gold, s * 25, .24, z, .3, .42, .3, 'light');
    for (let k = 0; k < 6; k++) for (const end of [-1, 1]) stripe(b, s * (3 + k * 3.2), .04, end * 268, 1.7, 26, '#e9e6dc');
    for (const end of [-1, 1]) for (const [z, n] of [[190, 3], [150, 2], [110, 1]]) for (let k = 0; k < n; k++) stripe(b, s * (6 + k * 2.4), .04, end * z, 1.5, 18, '#e9e6dc');
    for (const end of [-1, 1]) stripe(b, s * 8, .04, end * 215, 5, 40, '#e9e6dc');
  }
  for (let z = -170; z <= 170; z += 34) stripe(b, 0, .04, z, .9, 20, '#e9e6dc');
  // Approach lights on trestles run out to sea at both ends.
  for (const end of [-1, 1]) for (let k = 0; k < 7; k++) {
    const z = end * (312 + k * 24);
    b.box('#8a8f90', 0, sea + 5, z, 1.1, 12, 1.1, 'concrete');
    b.box('#b9bcb8', 0, -.2, z, 11 - k, .3, .6, 'metal');
    for (const x of [-4, -2, 0, 2, 4]) if (Math.abs(x) < 5.4 - k * .5) b.box('#fff2d6', x, .1, z, .4, .3, .4, 'light');
  }
  // Hangars beyond it, with traffic waiting on the taxiway.
  quay(b, 398, -62, 94, 288, .1, 0, { wall: '#a9a59a', floor: '#a8a8a2', finish: 'concrete', rubble: .55, seen: 135 });
  for (const [i, z] of [-166, -100, -34, 32].entries()) {
    b.site(418, .1, z, -half);
    b.levels(200, () => b.shape('hangar', [white, '#c6d3d6', white, '#e3cfb4'][i], 0, 0, 0), () => b.shape('hangar-far', [white, '#c6d3d6', white, '#e3cfb4'][i], 0, 0, 0));
    if (i % 2) jetAt(b, liveries[i % 3], 0, 4.6, 8, 0);
    b.lamp('#ffeccc', 0, 8, 14, 30, 30);
  }
  for (const [i, z] of [-133, -67, -1].entries()) {
    b.site(372, .1, z, 0);
    jetAt(b, liveries[(i + 1) % 3], 0, 4.6, 0, 0);
    b.detail(() => b.shape('gear', white, 0, 4.6, 0), 200);
  }
  b.site(362, .1, -60);
  stripe(b, 10, 0, 0, .3, 280);
}

function reefBridge(b) {
  b.site(36, 6, 240, half);
  for (const z of [-67, 67]) {
    for (const s of [-1, 1]) b.shape('pylon', white, 0, 0, z, 1, 1, 1, s > 0 ? 0 : Math.PI);
    b.box('#c9c4b8', 0, -4.6, z, 20, 2, 3.4, 'concrete');
  }
  for (let i = -9; i < 9; i++) for (const s of [-1, 1]) b.shape('edgebeam', white, s * 8, 0, i * 14 + 7, 1, 1, 1, s > 0 ? 0 : Math.PI);
  for (let z = -112; z <= 112; z += 28) for (const s of [-1, 1]) {
    if (Math.abs(Math.abs(z) - 67) < 6) continue;
    b.shape('beacon', white, s * 8.9, -.1, z, 1, 1, 1, s > 0 ? 0 : Math.PI);
    b.lamp('#ffe3b8', s * 7.2, 5.4, z, 8, 16);
  }
}

// A wave of illuminated ribs traces the straight between the two diagonals.
function lightGallery(b) {
  b.site(-12, 18, 48, half);
  for (const k of [0, 1, 2]) for (const part of ['left', 'crown', 'right']) b.shape(`ribs-${part}${k}`, white, 0, 0, k * 30);
  for (let i = 0; i < 15; i += 2) for (const s of [-1, 1]) b.lamp(i % 4 ? '#58f8ff' : gold, s * 7.6, 3, i * 6, 5, 12);
}

function approach(b, x, y, z, yaw, count) {
  b.site(x, y, z, yaw);
  // A pair of running lights leads the driver towards the next opening.
  b.moving((node, t) => { node.position.z = (t * 31) % (count * 10 - 3) - 3.5; }, () => {
    for (const s of [-1, 1]) b.box(white, 6.8 * s, 12.36, 0, .3, .3, 2.4, 'light');
  });
  for (const s of [-1, 1]) b.box('#d3d5d1', 6.8 * s, 12.7, (count - 1) * 5, .36, .4, count * 10, 'metal');
  for (let i = 0; i < count; i++) {
    const hue = i % 3 ? 'aqua' : 'gold';
    b.shape('beam-' + hue, white, 0, 0, i * 10);
    for (const s of [-1, 1]) {
      b.shape('leg-' + hue, white, 0, 0, i * 10, 1, 1, 1, s > 0 ? 0 : Math.PI);
      b.lamp(i % 3 ? '#58f8ff' : gold, s * 7.4, 4, i * 10, 5, 12);
    }
  }
}

function offshore(b) {
  for (let i = 0; i < 8; i++) {
    b.site(-265 + i * 75, sea, 340 + 24 * Math.sin(i), Math.PI + .38);
    b.shape('turbine', white, 0, 0, 0);
    b.moving((node, t) => {
      node.position.set(0, 64, 5);
      node.rotation.z = i * 2.37 + t * (.66 + i * .014);
    }, () => b.shape('rotor', white, 0, 0, 0));
  }
  for (let i = 0; i < 3; i++) {
    b.site(0, sea, 288 + 12 * i, half);
    b.moving((node, t) => {
      node.position.z = (t * (19 + i) + 250 - 31 * i) % 1600 - 800;
      node.position.y = .45 + .21 * Math.sin(t * 3 + i);
      node.rotation.x = -.06 + .042 * Math.cos(t * 3 + i);
    }, () => b.shape('racer', [lune, gold, koralle][i], 0, 0, 0));
    b.moving((node, t) => { node.position.set(0, .06, (t * (19 + i) + 250 - 31 * i) % 1600 - 800); }, () => b.shape('wake', white, 0, 0, 0));
  }
  const boat = (kind, x, z, yaw, paint) => {
    b.site(x, sea - .12, z, yaw);
    floating(b, x + z, () => b.shape(kind, paint, 0, 0, 0, 1.1, 1.1, 1.1), kind === 'yacht' ? .6 : 1);
  };
  for (const [i, [x, z]] of [[-60, 96], [22, 150], [96, 128], [-20, 196], [150, 178]].entries()) boat(i % 2 ? 'sloop' : 'yacht', x, z, i * 1.9 + .4, i % 3 ? '#f6f4ec' : navy);
  for (const [i, [x, z]] of [[-172, 220], [-60, 300], [130, 300], [270, 262], [-250, 180], [160, -60], [128, -150]].entries()) boat('sloop', x, z, i * 1.3, i % 2 ? '#f6f4ec' : koralle);
  for (let i = 0; i < 9; i++) {
    b.site(-150 + i * 52, sea, 276 + (i % 2) * 34);
    floating(b, i, () => b.shape('buoy', i % 2 ? '#d5402c' : '#2f8a57', 0, 0, 0), 1.6);
  }
}

// Outcrops in the surf, and stacks where the road turns.
function reef(b) {
  for (const [x, z, h] of [[-292, 118, 17], [-276, 150, 11], [-168, 232, 13], [-150, 268, 9], [252, 214, 19], [268, 180, 11], [246, 256, 14], [146, 10, 8], [130, -30, 12], [152, -96, 10], [-118, 72, 10], [-96, 86, 7], [120, -188, 13], [196, -92, 9], [34, -8, 7]]) {
    if (!b.clear(x, z, h * 1.3)) continue;
    b.site(x, sea + h * .30, z, h);
    b.shape('boulder' + Math.round(h) % 4, '#9c8f80', 0, 0, 0, h * 1.1, h, h * .9, 0, 0, 0, 'stone');
    b.shape('boulder' + (Math.round(h) + 1) % 4, '#94887a', h * .55, -h * .24, h * .2, h * .8, h * .6, h * .8, 1, 0, 0, 'stone');
    b.shape('boulder' + (Math.round(h) + 2) % 4, '#94887a', -h * .5, -h * .3, -h * .3, h * .7, h * .4, h * .6, 2, 0, 0, 'stone');
    if (h > 10) for (let k = 0; k < 3; k++) b.plant('bush', x + k * 2 - 2, sea + h * .74, z + k - 1, 2.2, { variants: 4 });
  }
  for (let i = 0; i < 260; i++) {
    const x = b.random() * 580 - 300, z = b.random() * 560 - 280, y = b.ground(x, z), size = 1.6 + 5.2 * b.random() ** 2;
    if (y > sea + 1.6 || y < sea - 1 || !b.clear(x, z, size + 3)) continue;
    b.site(x, sea + size * .12, z, b.random() * 6.28);
    b.detail(() => b.shape('boulder' + i % 4, '#9c8f80', 0, 0, 0, size * 1.3, size * .8, size, 0, .1, .1, 'stone'), 135);
  }
}

function greenery(b) {
  const built = (x, z) => b.shores.some(s => {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), u = (x - s.x) * c - (z - s.z) * n, v = (x - s.x) * n + (z - s.z) * c;
    return Math.abs(u) < s.w / 2 + .6 && Math.abs(v) < s.d / 2 + .6;
  });
  for (let i = 0; i < 900; i++) {
    const x = b.random() * 580 - 300, z = b.random() * 560 - 290, y = b.ground(x, z);
    if (y < sea + 2.4 || !b.clear(x, z, 2.4) || built(x, z) || Math.abs(x + 220) < 4 && z < 74) continue;
    if (i % 6) b.plant('bush', x, y - .05, z, .7 + 1.2 * b.random(), { variants: 4 });
    else if (b.clear(x, z, 8) && Math.abs(x + 220) > 7) b.plant('palm', x, y - .1, z, 7 + 5 * b.random(), { variants: 2 });
  }
  // A row of palms in front of the arrivals road.
  for (let z = -218; z < -88; z += 10.6) b.plant('palm', -256.6, b.ground(-256.6, z) - .1, z, 7.6 + 2 * b.random(), { variants: 2 });
}

export function skyportRush(b) {
  airportForms(b);
  aircraftForms(b, ['jet', 'jet-far', 'gear', 'fueller', 'baggage', 'shuttlebus', 'stairs', 'pushback']);
  seaForms(b, ['turbine', 'rotor', 'buoy', 'racer', 'wake']);
  boatForms(b, ['yacht', 'sloop']);
  west(b);
  north(b);
  cutting(b);
  shuttle(b);
  flights(b);
  runway(b);
  reefBridge(b);
  lightGallery(b);
  approach(b, 158, 18, 0, half, 6);
  approach(b, -84, 15, -73, Math.PI, 4);
  approach(b, -84, 15, -136, Math.PI, 5);
  offshore(b);
  reef(b);
  greenery(b);
}
