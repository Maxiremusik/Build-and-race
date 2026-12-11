// Vehicle space is in metres, with the nose along +Z. These stations describe
// the design surfaces independently of the common driving and collision hull.
import * as T from 'three';
import { Batch } from './primitives.js';
import { weatherNoise } from './weather.js';

const dark = '#202833', carbon = '#30383e', alloy = '#b1b9b9', ivory = '#f3e8ca';
const point = (x, y, z) => new T.Vector3(x, y, z);

// [z, widest half-width, sill height, shoulder height, crown half-width]
export const CAR_BODIES = {
  sport: [
    [-2.11, 0.85, 0.32, 0.73, 0.77], [-1.87, 1.04, 0.31, 0.87, 0.88],
    [-1.34, 1.09, 0.30, 0.96, 0.84], [-0.84, 1.03, 0.30, 0.88, 0.86], [-0.28, 0.96, 0.30, 0.81, 0.85],
    [0.57, 0.98, 0.29, 0.80, 0.84], [1.23, 1.07, 0.28, 0.79, 0.72], [1.67, 1.03, 0.28, 0.72, 0.72],
    [1.94, 0.95, 0.29, 0.65, 0.75], [2.12, 0.84, 0.30, 0.60, 0.71],
  ],
  rally: [
    [-1.86, 0.91, 0.40, 0.90, 0.83], [-1.70, 0.99, 0.36, 0.97, 0.89], [-1.16, 1.05, 0.35, 1.01, 0.91],
    [-0.64, 0.97, 0.36, 0.99, 0.89], [0.49, 0.97, 0.36, 0.97, 0.88], [1.18, 1.04, 0.35, 0.96, 0.90],
    [1.59, 1.0, 0.36, 0.90, 0.86], [1.86, 0.90, 0.39, 0.83, 0.83],
  ],
  muscle: [
    [-2.17, 0.95, 0.39, 0.83, 0.90], [-1.87, 1.04, 0.34, 0.93, 0.98], [-1.41, 1.07, 0.32, 1.00, 0.97],
    [-0.81, 1.01, 0.32, 0.94, 0.93], [0.39, 0.96, 0.33, 0.89, 0.89], [1.36, 1.04, 0.33, 0.94, 0.93],
    [1.92, 1.01, 0.34, 0.91, 0.95], [2.19, 0.94, 0.37, 0.82, 0.90],
  ],
  buggy: [
    [-1.53, 0.56, 0.43, 0.71, 0.48], [-1.07, 0.67, 0.39, 0.78, 0.53], [-0.72, 0.65, 0.36, 0.55, 0.55],
    [0.45, 0.61, 0.34, 0.52, 0.49], [0.86, 0.64, 0.39, 0.69, 0.52], [1.27, 0.57, 0.41, 0.73, 0.47],
    [1.56, 0.45, 0.46, 0.65, 0.41],
  ],
  kart: [
    [-1.48, 0.55, 0.29, 0.47, 0.50], [-1.13, 0.54, 0.24, 0.43, 0.43], [-0.65, 0.48, 0.23, 0.37, 0.42],
    [0.43, 0.43, 0.22, 0.34, 0.38], [0.88, 0.35, 0.23, 0.53, 0.28], [1.30, 0.29, 0.25, 0.47, 0.24],
    [1.56, 0.25, 0.29, 0.41, 0.20],
  ],
};

export const CAR_CANOPIES = {
  sport: [
    [-1.41, 0.79, 0.80, 0.85, 0.73], [-1.08, 0.83, 0.82, 1.08, 0.72], [-0.61, 0.82, 0.82, 1.39, 0.64],
    [-0.30, 0.82, 0.81, 1.44, 0.64], [0.13, 0.80, 0.80, 1.40, 0.61], [0.71, 0.80, 0.78, 0.98, 0.71],
    [1.01, 0.78, 0.75, 0.80, 0.75],
  ],
  rally: [
    [-1.65, 0.89, 0.93, 1.03, 0.84], [-1.46, 0.87, 0.95, 1.50, 0.75], [-1.25, 0.85, 0.97, 1.65, 0.73],
    [-0.51, 0.85, 0.97, 1.69, 0.72], [0.12, 0.84, 0.95, 1.63, 0.68], [0.88, 0.84, 0.91, 0.97, 0.79],
  ],
  muscle: [
    [-1.59, 0.86, 0.90, 0.95, 0.82], [-1.26, 0.86, 0.92, 1.08, 0.76], [-0.69, 0.84, 0.92, 1.41, 0.65],
    [-0.46, 0.83, 0.91, 1.45, 0.65], [0.12, 0.82, 0.89, 1.43, 0.65], [0.94, 0.83, 0.86, 0.94, 0.80],
  ],
};

// Follow the tyre with the lower fender seam. The centreline of the bonnet
// stays on its original station while the rounded haunch rises over the axle.
function withArches(stations, spacing, radius) {
  const opening = radius + 0.052;
  const cuts = new Set(stations.map(([z]) => z));
  for (const axle of [-spacing, spacing]) {
    for (let i = 0; i <= 12; i++)
      cuts.add(axle + opening * Math.cos(Math.PI * i / 12));
  }
  return [...cuts].sort((a, b) => a - b).map(z => {
    const right = stations.findIndex(station => station[0] >= z);
    const a = stations[Math.max(0, right - 1)], b = stations[right];
    const t = a === b ? 0 : (z - a[0]) / (b[0] - a[0]);
    const row = a.map((value, i) => value + t * (b[i] - value));
    const distance = Math.abs(Math.abs(z) - spacing);
    const sill = distance < opening - 1e-6
      ? Math.max(row[2], radius + Math.sqrt(opening ** 2 - distance ** 2))
      : row[2];
    return [z, row[1], sill, Math.max(row[3], sill + 0.057), row[4], row[3], row[2]];
  });
}

// Clear lacquer and glazing catch a moving sky highlight at grazing angles.
// Each viewport shares one set of sky uniforms across all five bodies.
function coachwork(p, color, kind) {
  const material = p.mat(color, kind).clone();
  material.flatShading = false;
  p.skyReflection ??= {
    skyTop: { value: new T.Color() },
    skyEdge: { value: new T.Color() },
    skyNoise: { value: weatherNoise(p) },
    skyTime: { value: 0 },
    skyWet: { value: 0 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, p.skyReflection);
    shader.uniforms.glazing = { value: kind === 'glass' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 panel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npanel = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D skyNoise;
        uniform vec3 skyTop, skyEdge;
        uniform float skyTime, skyWet;
        uniform bool glazing;
        varying vec3 panel;`)
      .replace('#include <opaque_fragment>', `
        vec3 viewRay = normalize(vViewPosition);
        vec3 ray = inverseTransformDirection(reflect(-viewRay, normal), viewMatrix);
        float rim = pow(1. - clamp(dot(normal, viewRay), 0., 1.), 3.);
        vec2 uv = ray.xz * .17 / (.1 + max(ray.y, 0.)) + vec2(.0027,.0013) * skyTime;
        float cloud = smoothstep(.34, .65, texture2D(skyNoise, uv).r);
        vec3 reflected = mix(skyEdge, skyTop, smoothstep(.0, .65, ray.y));
        reflected = mix(reflected, skyEdge, cloud * .78);
        float sky = smoothstep(-.1, .09, ray.y);
        float gloss = (glazing ? .32 : .035) + .52 * rim + skyWet * .09;
        outgoingLight += reflected * gloss * sky;
        if (glazing && panel.z < -.55) {
          float demister = abs(fract(panel.y * 14.) - .5);
          float width = max(fwidth(panel.y) * 7., .01);
          float wire = 1. - smoothstep(.0, width + .035, demister);
          outgoingLight *= .96 - .34 * wire;
        }
        if (skyWet > .0) {
          vec2 surfaceUV = vec2(panel.x + panel.z * .19, panel.z - panel.y);
          vec3 beads = texture2D(skyNoise, surfaceUV * .4).rgb;
          outgoingLight += skyWet * smoothstep(.74, .95, beads.b) * (skyEdge + .18) * .24;
        }
        #include <opaque_fragment>`);
  };
  return material;
}

export function shell(group, p, sections, color, kind = 'metal') {
  const positions = [], indices = [];
  const glass = kind === 'glass';
  const rings = sections.map(([z, w, low, shoulder, top, crown = shoulder, floor]) => {
    const h = shoulder - low, seam = Math.min(0.056, h * 0.18);
    // The glazing narrows continuously from beltline to roof. The painted
    // panels have a rolled sill, a shoulder crease and a shallow centre crown.
    const side = glass ? [
      [w * 0.97, low], [w, low + 0.012], [w * 0.87 + top * 0.13, low + h * 0.20],
      [w * 0.45 + top * 0.55, low + h * 0.66], [top, shoulder - 0.017], [top * 0.84, shoulder],
    ] : [
      [w * 0.89, low], [w * 0.968, low + seam * 0.30], [w, low + seam],
      [w, shoulder - seam], [w * 0.56 + top * 0.44, shoulder], [top * 0.85, crown],
    ];
    // Close the wheel housing inboard of the tyre. Only the outer fender
    // rises over the axle; the underfloor continues below the bonnet.
    if (floor !== undefined) side.unshift([w * 0.72, floor], [w * 0.74, low]);
    const outline = [
      ...side, [0, crown + 0.012], ...side.slice().reverse().map(([x, y]) => [-x, y]),
    ];
    return outline.map(([x, y]) => [x, y, z]);
  });
  const count = rings[0].length;
  rings.forEach((ring, i) => {
    for (const vertex of ring) positions.push(...vertex);
    if (!i) return;
    for (let j = 0; j < count; j++) {
      const a = (i - 1) * count + j, b = (i - 1) * count + (j + 1) % count;
      indices.push(a, b, b + count, a, b + count, a + count);
    }
  });
  const end = (rings.length - 1) * count;
  for (let j = 1; j < count - 1; j++) indices.push(0, j + 1, j, end, end + j, end + j + 1);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const key = color + '/coachwork/' + kind;
  if (!p.materials.has(key)) p.materials.set(key, coachwork(p, color, kind));
  const mesh = new T.Mesh(geometry, p.materials.get(key));
  mesh.userData.ownsGeo = true;
  group.add(mesh);
  if (glass) group.userData.exteriorGlass = mesh;
  if (kind === 'metal' && !group.userData.bodyShell)
    group.userData.bodyShell = { mesh, sections, color };
}

function greenhouse(g, p, b, model, color) {
  const canopy = CAR_CANOPIES[model], rally = model === 'rally';
  shell(g, p, canopy, '#293e4c', 'glass');
  const roof = canopy.slice(2, 5).map(([z, , , y, w]) => [z, w + 0.025, y - 0.012, y + 0.029, w - 0.02]);
  shell(g, p, roof, rally ? ivory : color);
  for (const s of [-1, 1]) {
    const at = (row, top) => point(s * (top ? row[4] : row[1]), top ? row[3] : row[2] + 0.018, row[0]);
    const front = canopy.length - 1;
    b.beam(color, at(canopy[4], true), at(canopy[front], false), 0.055, 0.055);
    b.beam(color, at(canopy[2], true), at(canopy[0], false), rally ? 0.095 : 0.13, 0.065);
    b.beam(dark, at(canopy[3], true), at(canopy[3], false), rally ? 0.09 : 0.055, 0.048);
    for (let i = 1; i < canopy.length; i++)
      b.beam(model === 'muscle' ? alloy : dark, at(canopy[i - 1], false), at(canopy[i], false), 0.025, 0.024);
    // Trace the stamped door against the changing width of each body.
    const sidePoint = (z, y) => {
      const stations = CAR_BODIES[model];
      const next = stations.findIndex(row => row[0] > z);
      const a = stations[next - 1], b = stations[next];
      const t = (z - a[0]) / (b[0] - a[0]);
      return point(s * (a[1] + t * (b[1] - a[1]) + 0.002), y, z);
    };
    const frontEdge = rally ? 0.52 : 0.60, backEdge = rally ? -0.43 : -0.63;
    const edgeHeight = model === 'sport' ? 0.76 : 0.88;
    const door = [[frontEdge, edgeHeight], [frontEdge - 0.04, 0.54], [frontEdge - 0.13, 0.44],
      [backEdge + 0.15, 0.45], [backEdge, 0.56], [backEdge - 0.025, edgeHeight]];
    for (let i = 1; i < door.length; i++)
      b.beam('#454246', sidePoint(...door[i - 1]), sidePoint(...door[i]), 0.010, 0.010);
    const handle = sidePoint(backEdge + 0.17, edgeHeight - 0.035);
    b.add('box', model === 'muscle' ? alloy : dark, handle.x, handle.y, handle.z, 0.022, 0.029, 0.13);
    b.beam(dark, point(s * 0.86, 0.92, 0.51), point(s * 0.975, 1.00, 0.47), 0.035, 0.048);
    b.add('box', color, s * 1.01, 1.013, 0.46, 0.18, 0.095, 0.19, 0, s * 0.12, 0, 'metal');
    b.add('box', alloy, s * 1.012, 1.015, 0.36, 0.143, 0.066, 0.014);
  }
}

function sportsDetails(b, color) {
  // Two flying buttresses frame the louvred engine cover under a rear blade.
  for (const s of [-1, 1]) {
    b.beam(color, point(s * 0.65, 1.375, -0.63), point(s * 0.87, 0.90, -1.62), 0.12, 0.084, 'box', 'metal');
    b.add('box', dark, s * 1.014, 0.54, -0.50, 0.057, 0.19, 0.63, -0.14, 0, -s * 0.07);
    b.beam(carbon, point(s * 0.996, 0.33, 0.73), point(s * 1.05, 0.40, -0.78), 0.088, 0.075);
    b.beam(carbon, point(s * 0.51, 0.80, -1.84), point(s * 0.54, 0.99, -2.04), 0.049, 0.075);
    b.add('box', color, s * 0.99, 1.03, -2.03, 0.039, 0.11, 0.29, 0.12, 0, 0, 'metal');
    b.add('disc', alloy, s * 0.53, 0.414, -2.12, 0.16, 0.15, 0.16, Math.PI / 2);
    b.add('disc', dark, s * 0.53, 0.414, -2.201, 0.125, 0.02, 0.125, Math.PI / 2);
  }
  // Extraction vents follow the bonnet slope; the raised outer shoulders
  // keep their own highlights above the front wheels.
  for (const side of [-1, 1]) {
    b.add('box', dark, side * 0.42, 0.774, 1.42, 0.175, 0.020, 0.32, 0.163);
    for (let i = 0; i < 3; i++)
      b.add('box', carbon, side * 0.42, 0.797 - 0.014 * i, 1.34 + 0.081 * i,
        0.18, 0.018, 0.018, 0.16);
    b.add('box', dark, side * 0.66, 0.399, 2.12, 0.23, 0.078, 0.039);
  }
  b.add('box', carbon, 0, 1.008, -2.025, 1.98, 0.041, 0.24, 0.09);
  for (let i = 0; i < 5; i++)
    b.add('box', carbon, 0, 0.950 - i * 0.015, -1.47 - i * 0.083, 0.95, 0.029, 0.052, -0.19);
  b.add('box', dark, 0, 0.485, 2.125, 1.02, 0.14, 0.039);
  b.add('box', carbon, 0, 0.294, 2.04, 1.76, 0.049, 0.28, -0.04);
  b.add('box', dark, 0, 0.505, -2.12, 1.48, 0.14, 0.032);
  for (const x of [-0.71, -0.33, 0, 0.33, 0.71])
    b.add('box', carbon, x, 0.319, -1.99, 0.024, 0.15, 0.38, -0.18);
}

function rallyDetails(b, color) {
  b.add('box', ivory, 0, 1.61, -1.53, 1.65, 0.063, 0.27, -0.12);
  b.add('box', dark, 0, 1.721, -0.48, 0.46, 0.10, 0.34, -0.05);
  b.add('box', carbon, 0, 1.729, -0.298, 0.39, 0.048, 0.022);
  b.add('box', dark, 0, 0.637, 1.86, 1.57, 0.17, 0.036);
  for (let i = 0; i < 3; i++)
    b.add('box', carbon, 0, 0.585 + i * 0.050, 1.883, 1.47, 0.014, 0.014);
  b.add('box', alloy, 0, 0.39, 1.76, 1.19, 0.07, 0.29, -0.12);
  b.add('box', dark, 0, 0.59, -1.866, 1.66, 0.16, 0.059);
  b.add('box', ivory, 0, 0.635, -1.90, 0.43, 0.11, 0.019);
  for (const s of [-1, 1]) {
    for (const z of [-1.17, 1.17]) {
      // Flat black arch extensions and flexible flaps on the gravel car.
      for (let i = 0; i < 10; i++) {
        const edge = a => point(s * 1.045, 0.41 + 0.485 * Math.sin(a), z + 0.485 * Math.cos(a));
        b.beam(carbon, edge(Math.PI * i / 10), edge(Math.PI * (i + 1) / 10), 0.066, 0.082);
      }
      b.add('box', dark, s * 1.02, 0.30, z - 0.48, 0.28, 0.32, 0.038, -0.12);
    }
    b.add('box', ivory, s * 0.987, 0.68, -0.10, 0.022, 0.33, 1.12);
    b.add('box', dark, s * 1.002, 0.67, -0.07, 0.017, 0.24, 0.13, -0.24);
    b.add('box', dark, s * 1.002, 0.67, 0.10, 0.017, 0.24, 0.047, -0.24);
    b.add('box', color, s * 0.99, 0.40, -0.07, 0.087, 0.074, 1.30, 0, 0, 0, 'metal');
    b.add('box', dark, s * 0.43, 0.955, 1.24, 0.28, 0.023, 0.25, 0.10);
  }
}

function muscleDetails(b, color) {
  b.add('box', dark, 0, 0.754, 2.189, 1.68, 0.18, 0.05);
  for (let i = 0; i < 4; i++) b.add('box', alloy, 0, 0.69 + i * 0.04, 2.224, 1.30, 0.011, 0.015);
  b.add('box', alloy, 0, 0.48, 2.16, 1.89, 0.080, 0.16, 0, 0, 0, 'metal');
  b.add('box', alloy, 0, 0.50, -2.15, 1.89, 0.075, 0.15, 0, 0, 0, 'metal');
  b.add('box', dark, 0, 0.744, -2.17, 1.82, 0.19, 0.034);
  b.add('box', color, 0, 0.902, -2.08, 1.88, 0.075, 0.23, 0.22, 0, 0, 'metal');
  for (const s of [-1, 1]) {
    b.add('box', dark, s * 0.29, 0.952, 1.42, 0.16, 0.028, 0.74, 0.027);
    b.add('box', dark, s * 0.29, 0.925, 1.87, 0.16, 0.022, 0.18, 0.115);
    b.add('box', alloy, s * 0.955, 0.415, -0.17, 0.04, 0.046, 1.74);
    for (let i = 0; i < 3; i++) b.add('box', dark, s * 0.995, 0.729, 0.59 + i * 0.07, 0.039, 0.15, 0.027, -0.28);
    b.add('disc', carbon, s * 0.68, 0.374, -2.13, 0.14, 0.21, 0.14, Math.PI / 2);
  }
}

function openCockpit(b, model) {
  const buggy = model === 'buggy';
  for (const s of [-1, 1]) {
    b.add('box', dark, s * 0.24, buggy ? 0.76 : 0.52, -0.49, 0.09, 0.32, 0.43, -0.37, 0, s * 0.15);
    // Both open cars expose their wishbones; the upright is inboard of the wheel.
    for (const end of [-1, 1]) {
      const hubZ = end * (buggy ? 1.20 : 1.00), y = buggy ? 0.45 : 0.31, outer = buggy ? 1.04 : 0.91;
      for (const dz of [-0.23, 0.23])
        b.beam(alloy, point(s * 0.43, y - 0.028, hubZ + dz), point(s * outer, y, hubZ), 0.047, 0.047, 'pole');
      if (buggy)
        b.beam('#d49244', point(s * 0.57, y + 0.29, hubZ - 0.10), point(s * 0.99, y + 0.025, hubZ), 0.10, 0.10, 'pole');
    }
  }
  b.add('box', dark, 0, buggy ? 0.61 : 0.44, -0.33, 0.50, 0.15, 0.61, -0.13);
  b.add('box', carbon, 0, buggy ? 0.79 : 0.56, -0.64, 0.50, 0.48, 0.12, -0.28);
}

function buggyDetails(g, b, color, rig) {
  openCockpit(b, 'buggy');
  const bronze = '#cca978';
  for (const s of [-1, 1]) {
    b.add('box', color, s * 0.70, 0.52, -0.12, 0.15, 0.19, 1.33, -0.05, 0, 0, 'metal');
    const toe = point(s * 0.63, 0.59, 0.91), front = point(s * 0.56, 1.58, 0.31);
    const rear = point(s * 0.60, 1.61, -0.55), heel = point(s * 0.69, 0.63, -1.17);
    for (const [a, c] of [[toe, front], [front, rear], [rear, heel], [heel, toe], [toe, rear]])
      b.beam(bronze, a, c, 0.065, 0.065, 'pole');
    b.beam(carbon, point(s * 0.46, 0.65, 1.49), point(s * 0.67, 0.44, 1.35), 0.072, 0.072, 'pole');
    b.add('box', dark, s * 0.48, 0.64, -1.50, 0.29, 0.13, 0.075);
  }
  b.beam(bronze, point(-0.60, 1.61, -0.55), point(0.60, 1.61, -0.55), 0.071, 0.071, 'pole');
  b.add('box', color, 0, 1.626, -0.12, 1.23, 0.048, 0.98, 0.035, 0, 0, 'metal');
  const spare = new T.Mesh(rig.userData.tyres.geometry, rig.userData.tyres.material);
  spare.scale.setScalar(0.82);
  spare.position.set(0, 1.02, -1.21);
  spare.rotation.set(-0.86, 0, Math.PI / 2);
  g.add(spare);
  for (const side of [-1, 1]) {
    b.beam('#966335', point(side * 0.30, 1.09, -1.28), point(side * 0.08, 1.23, -1.22), 0.041, 0.025);
    b.add('box', '#bd7848', side * 0.115, 0.835, -0.53, 0.055, 0.39, 0.020, -0.28);
    b.beam(bronze, point(side * 0.62, 0.48, 1.45), point(side * 0.45, 0.49, 1.65), 0.061, 0.061, 'pole');
  }
  b.add('box', carbon, 0, 0.48, 1.55, 1.10, 0.072, 0.12);
}

function kartDetails(g, p, b, color, rig) {
  openCockpit(b, 'kart');
  // Wide curled nose, rear crash bar, side-mounted finned engine and silencer.
  shell(g, p, [[1.19, 0.72, 0.31, 0.42, 0.64], [1.40, 0.87, 0.29, 0.48, 0.74], [1.56, 0.77, 0.31, 0.44, 0.67]], color);
  b.add('box', carbon, 0, 0.409, -1.48, 1.72, 0.14, 0.11);
  for (const s of [-1, 1]) {
    const pod = new T.Group();
    pod.position.x = s * 0.72;
    g.add(pod);
    shell(pod, p, [
      [-0.72, 0.095, 0.31, 0.47, 0.083], [-0.53, 0.154, 0.27, 0.52, 0.141],
      [0.28, 0.172, 0.27, 0.48, 0.159], [0.50, 0.108, 0.31, 0.41, 0.091],
    ], color);
    b.beam(ivory, point(s * 0.874, 0.38, -0.52), point(s * 0.895, 0.37, 0.28), 0.023, 0.026);
    b.beam(alloy, point(s * 0.66, 0.34, -1.11), point(s * 0.69, 0.42, -1.48), 0.054, 0.054, 'pole');
    b.beam(dark, point(s * 0.73, 0.346, 0.51), point(s * 0.79, 0.39, -0.59), 0.06, 0.06, 'pole');
  }
  b.add('box', dark, 0.52, 0.57, -0.88, 0.37, 0.31, 0.40);
  for (let i = 0; i < 5; i++) b.add('box', alloy, 0.52, 0.612 + i * 0.038, -0.88, 0.40, 0.017, 0.42);
  b.add('disc', carbon, -0.43, 0.64, -0.97, 0.20, 0.56, 0.20, Math.PI / 2);
  const driver = new Batch(p);
  if (!p.geometries.has('kart-helmet'))
    p.geometries.set('kart-helmet', new T.SphereGeometry(0.5, 20, 14));
  driver.add('kart-helmet', '#313b45', 0, 0.69, -0.32, 0.40, 0.43, 0.25, -0.24);
  for (const side of [-1, 1]) {
    const knee = point(side * 0.21, 0.58, 0.18);
    driver.beam('#313b45', point(side * 0.12, 0.52, -0.31), knee, 0.15, 0.15, 'pole');
    driver.beam('#28313a', knee, point(side * 0.22, 0.40, 0.71), 0.12, 0.12, 'pole');
    const shoulder = point(side * 0.155, 0.80, -0.27);
    const elbow = point(side * 0.225, 0.64, 0.08);
    driver.beam('#424952', shoulder, elbow, 0.105, 0.105, 'pole');
    driver.beam('#343b43', elbow, point(side * 0.145, 0.70, 0.50), 0.089, 0.089, 'pole');
    driver.add('kart-helmet', dark, side * 0.145, 0.70, 0.50, 0.103, 0.099, 0.12);
  }
  driver.add('kart-helmet', ivory, 0, 1.035, -0.29, 0.44, 0.44, 0.48);
  driver.add('kart-helmet', '#293945', 0, 1.054, -0.203, 0.435, 0.167, 0.38);
  driver.add('kart-helmet', color, 0, 1.125, -0.181, 0.39, 0.052, 0.29);
  rig.userData.driverHelmet = driver.build();
  g.add(rig.userData.driverHelmet);
}

export function buildExterior(g, p, b, model, color, rig) {
  const stations = CAR_BODIES[model], canopy = CAR_CANOPIES[model];
  const [firstWheel] = rig.userData.wheels;
  const sections = canopy ? withArches(stations, rig.userData.wheelbase / 2, firstWheel.radius) : stations;
  shell(g, p, sections, color);
  if (canopy) {
    b.add('box', carbon, 0, 0.37, 0, 1.54, 0.12, 3.18);
    greenhouse(g, p, b, model, color);
  }
  if (model === 'sport') sportsDetails(b, color);
  if (model === 'rally') rallyDetails(b, color);
  if (model === 'muscle') muscleDetails(b, color);
  if (model === 'buggy') buggyDetails(g, b, color, rig);
  if (model === 'kart') kartDetails(g, p, b, color, rig);
}
