import * as T from 'three';
import { waterSurface } from './finishes.js';
import { Batch, randomSource } from './primitives.js';

export const WORLDS = {
  coast: {
    zenith: '#3487b0',
    horizon: '#c5e6df',
    sun: '#ffe2a3',
    fog: '#a4ccc9',
    ground: '#37b7b1',
    ambient: '#d9f5fc',
    bounce: '#8e8373',
    key: '#ffdab4',
    road: '#454a56',
    stripe: '#ffd447',
    edge: '#ede9cf',
    trim: '#076e79',
  },
  neon: {
    zenith: '#0e152b',
    horizon: '#565174',
    sun: '#e8cfe8',
    fog: '#41445d',
    ground: '#29283b',
    ambient: '#bac8ff',
    bounce: '#574668',
    key: '#d3c7ff',
    road: '#343949',
    stripe: '#6deee4',
    edge: '#a3c6d7',
    trim: '#3bb4c4',
  },
  canyon: {
    zenith: '#8e939e',
    horizon: '#f2be90',
    sun: '#fff0ba',
    fog: '#d6ad92',
    ground: '#c98057',
    ambient: '#ffebd6',
    bounce: '#956e6e',
    key: '#ffcf92',
    road: '#514b4d',
    stripe: '#ffca68',
    edge: '#f9e4c6',
    trim: '#9c4d35',
  },
};
const sunDir = new T.Vector3(-0.6, 0.25, 0.72).normalize();
function sky(p, t, night) {
  const geo = new T.SphereGeometry(1350, 28, 16);
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      top: { value: new T.Color(t.zenith) },
      horizon: { value: new T.Color(t.horizon) },
      sun: { value: new T.Color(t.sun) },
      dir: { value: sunDir },
      night: { value: night ? 1 : 0 },
    },
    vertexShader:
      'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,horizon,sun,dir; uniform float night;varying vec3 v;
    float hash(vec2 p){return fract(sin(dot(p,vec2(42.2,91.7)))*43758.545);}
    void main(){vec3 n=normalize(v);float a=max(n.y,0.);vec3 col=mix(horizon,top,smoothstep(-.05,.86,a));float s=max(dot(n,dir),0.);
    col+=sun*pow(s,44.)*(.24-.15*night);col=mix(col,sun*(1.15+.35*night),smoothstep(.9982,.9989,s));
    vec2 grid=n.xz/max(.05,a)*145.;float star=step(.996,hash(floor(grid)))*(1.-smoothstep(.02,.24,length(fract(grid)-.5)));col+=night*star*smoothstep(.1,.45,a)*.65;
    vec2 p=n.xz/max(.045,a+.06);float cb=sin(p.x*.67+sin(p.y*2.4)*.8)+sin(p.x*.33+p.y*.7)+sin(p.y*5.+p.x*1.44)*.36;
    float cloud=smoothstep(1.46,2.06,cb)*smoothstep(.015,.11,a)*(1.-smoothstep(.32,.75,a))*(1.-night);
    col=mix(col,mix(horizon,vec3(.91,.86,.76),.68),cloud*.65);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  mesh.userData.ownsGeo = true;
  mesh.userData.ownsMat = true;
  return mesh;
}
function palm(b, x, y, z, height, angle) {
  const ax = Math.cos(angle) * height * 0.14,
    az = Math.sin(angle) * height * 0.14;
  const base = new T.Vector3(x, y, z),
    middle = new T.Vector3(x + ax * 0.62, y + height * 0.54, z + az * 0.62),
    crown = new T.Vector3(x + ax, y + height, z + az);
  b.beam('#9b7151', base, middle, height * 0.068, height * 0.068, 'taper');
  b.beam('#be8a60', middle, crown, height * 0.048, height * 0.048, 'taper');
  for (let i = 0; i < 9; i++) {
    const a = angle + (i * Math.PI * 2) / 9,
      len = height * (i % 2 ? 0.63 : 0.5);
    b.add(
      'leaf',
      i % 2 ? '#427d56' : '#61945c',
      crown.x,
      crown.y,
      crown.z,
      len,
      len,
      len,
      0.12,
      a,
      i % 2 ? 0.1 : -0.1
    );
  }
}
function island(b, x, y, z, r, tall, rnd) {
  b.add(
    'rock',
    '#d6b981',
    x,
    y - 0.1,
    z,
    r * 2,
    3.7,
    r * 1.12,
    0.01,
    0.21,
    0.03
  );
  b.add(
    'rock',
    '#7e9c69',
    x,
    y + 0.58,
    z,
    r * 1.56,
    3.3,
    r * 0.92,
    0,
    0.29,
    0.03
  );
  for (let i = 0; i < Math.ceil(r * 0.5); i++) {
    const xx = x + (rnd() - 0.5) * r * 1.5,
      zz = z + (rnd() - 0.5) * r * 0.7;
    b.add(
      'rock',
      i % 2 ? '#798b81' : '#a4aa97',
      xx,
      y + 0.83,
      zz,
      1 + rnd() * 2.9,
      1 + rnd() * 1.9,
      1 + rnd() * 2.5,
      rnd(),
      rnd(),
      rnd() * 0.4
    );
  }
  for (let i = 0; i < (tall ? 9 : 3); i++)
    palm(
      b,
      x + (rnd() - 0.5) * r,
      y + 1.2,
      z + (rnd() - 0.5) * r * 0.7,
      tall ? 9 + rnd() * 11 : 4 + rnd() * 2.3,
      rnd() * 6.28
    );
}
function mesa(b, x, y, z, r, height, rnd) {
  const a = rnd() * 2,
    w = r * (1.25 + rnd() * 0.4),
    d = r * (0.8 + rnd() * 0.3);
  const colors = [
    '#9b5c49',
    '#b06a4c',
    '#cd8356',
    '#a65f47',
    '#c38358',
    '#d09466',
  ];
  let current = y;
  for (let i = 0; i < 6; i++) {
    const hh = height * [0.21, 0.22, 0.12, 0.09, 0.24, 0.12][i];
    b.add(
      'taper',
      colors[i],
      x,
      current + hh * 0.5,
      z,
      w * (1 - i * 0.085),
      hh * 1.02,
      d * (1 - i * 0.085),
      0,
      a,
      0
    );
    current += hh;
    x += (rnd() - 0.5) * r * 0.05;
  }
}
function tower(b, x, y, z, w, d, h, rnd, near = false) {
  const col = ['#373b50', '#3c4059', '#4a4660', '#39455a'][
    Math.floor(rnd() * 4)
  ];
  b.add('box', col, x, y + h * 0.5, z, w, h, d);
  b.add('box', '#494b64', x, y + h + 0.4, z, w * 0.82, 0.8, d * 0.82);
  const glow = rnd() > 0.55 ? '#6dced4' : '#ce80b2';
  const count = Math.min(16, Math.floor(h / 4));
  for (let floor = 0; floor < count; floor++) {
    for (let side = -1; side <= 1; side += 2) {
      const yy = y + ((floor + 0.6) * h) / count;
      if (rnd() > 0.21)
        b.add(
          'box',
          floor % 5 === 0 ? glow : '#857f9c',
          x,
          yy,
          z + (side * (d + 0.05)) / 2,
          w * 0.82,
          0.26,
          0.07,
          0,
          0,
          0,
          'unlit'
        );
      if (!near && rnd() > 0.5)
        b.add(
          'box',
          '#888b9d',
          x + (side * (w + 0.05)) / 2,
          yy,
          z,
          0.06,
          0.25,
          d * 0.7,
          0,
          0,
          0,
          'unlit'
        );
    }
  }
  if (!near && rnd() > 0.45) {
    const side = rnd() > 0.5 ? 1 : -1;
    b.add(
      'box',
      glow,
      x + side * (w * 0.5 - 0.35),
      y + h * 0.59,
      z - d * 0.5 - 0.1,
      0.68,
      h * 0.73,
      0.17,
      0,
      0,
      0,
      'unlit'
    );
    b.add(
      'box',
      glow,
      x,
      y + h * 0.94,
      z - d * 0.5 - 0.1,
      w * 0.93,
      0.7,
      0.17,
      0,
      0,
      0,
      'unlit'
    );
  }
  if (!near && rnd() > 0.5) {
    b.add('pole', '#857f91', x, y + h + 3, z, 0.45, 6, 0.45);
    b.add(
      'rock',
      '#f9959a',
      x,
      y + h + 6,
      z,
      0.65,
      0.65,
      0.65,
      0,
      0,
      0,
      'unlit'
    );
  }
}
export function makeScenery(p, theme) {
  const t = WORLDS[theme] ?? WORLDS.coast,
    night = theme === 'neon',
    canyon = theme === 'canyon';
  const group = new T.Group(),
    b = new Batch(p),
    rnd = randomSource(39527);
  const dome = sky(p, t, night);
  group.add(dome);
  const level = night ? -33 : canyon ? -15 : -11;
  if (theme === 'coast') group.add(waterSurface(t));
  else b.add('plane', t.ground, 0, level, 0, 2400, 1, 2400);
  // Silhouettes outside the legal grid and sunken scenery below the lowest deck.
  for (let i = 0; i < 52; i++) {
    const a = i * 2.399963,
      r = 625 + rnd() * 170,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    if (night) {
      tower(
        b,
        x,
        level,
        z,
        17 + rnd() * 26,
        16 + rnd() * 29,
        43 + rnd() * 110,
        rnd
      );
    } else if (canyon) {
      mesa(b, x, level, z, 60 + rnd() * 130, 27 + rnd() * 95, rnd);
    } else {
      b.add(
        'rock',
        i % 2 ? '#739a9b' : '#84a5a0',
        x,
        level - 4,
        z,
        130 + rnd() * 140,
        33 + rnd() * 80,
        100 + rnd() * 110,
        0.04,
        rnd() * 2,
        0.06
      );
      if (i % 3 === 0) island(b, x * 0.98, level + 3, z * 0.98, 32, true, rnd);
    }
  }
  if (night) {
    for (let x = -6; x <= 6; x++)
      for (let z = -6; z <= 6; z++) {
        if ((x + z) % 3 === 0) continue;
        tower(
          b,
          x * 42 + 16,
          level,
          z * 42 + 14,
          12 + rnd() * 15,
          8 + rnd() * 19,
          10 + rnd() * 20,
          rnd,
          true
        );
      }
  } else if (canyon) {
    for (let i = 0; i < 90; i++) {
      const x = (rnd() - 0.5) * 620,
        z = (rnd() - 0.5) * 620;
      if (i % 4 === 0) mesa(b, x, level, z, 8 + rnd() * 21, 6 + rnd() * 7, rnd);
      else
        b.add(
          'rock',
          i % 2 ? '#bc7957' : '#d89c72',
          x,
          level,
          z,
          8 + rnd() * 18,
          2 + rnd() * 6,
          5 + rnd() * 14,
          0.05,
          rnd() * 5,
          0.1
        );
    }
  } else {
    for (const [x, z, r] of [
      [-25, 26, 14],
      [30, 60, 18],
      [-36, 94, 16],
      [44, -24, 13],
    ])
      island(b, x, level + 0.2, z, r, false, rnd);
    for (let i = 0; i < 55; i++)
      island(
        b,
        (rnd() - 0.5) * 620,
        level + 0.1,
        (rnd() - 0.5) * 620,
        6 + rnd() * 14,
        false,
        rnd
      );
    for (let i = 0; i < 930; i++) {
      const x = (rnd() - 0.5) * 725,
        z = (rnd() - 0.5) * 725;
      b.add(
        'plane',
        i % 7 === 0 ? '#95d7cb' : i % 3 === 0 ? '#53c3bc' : '#42b9b6',
        x,
        level + 0.045,
        z,
        1.3 + rnd() * 8,
        1,
        0.08 + rnd() * 0.28,
        0,
        -0.19,
        0
      );
    }
    // Subtle streaks further out describe the horizon without transparent layers.
    for (let i = 0; i < 120; i++) {
      const a = rnd() * 6.28,
        r = 360 + rnd() * 400;
      b.add(
        'plane',
        '#93c9bd',
        Math.cos(a) * r,
        level + 0.08,
        Math.sin(a) * r,
        4 + rnd() * 15,
        1,
        0.35
      );
    }
  }
  group.add(b.build());
  return { group, dome, level };
}
export function makeGarage(p) {
  const g = new T.Group(),
    b = new Batch(p);
  b.add('plane', '#30343d', 0, -0.08, 0, 70, 1, 70);
  b.add('disc', '#424750', 0, -0.09, 0, 6.1, 0.16, 6.1);
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    b.add(
      'box',
      i % 4 === 0 ? '#f9a045' : '#676d75',
      Math.sin(a) * 2.9,
      0.01,
      Math.cos(a) * 2.9,
      0.04,
      0.015,
      i % 4 === 0 ? 0.19 : 0.09,
      0,
      a,
      0
    );
  }
  for (const side of [-1, 1]) {
    b.add('box', '#30363c', 0, 5.0, side * 11, 26, 10, 0.4);
    b.add('box', '#3c424b', side * 12, 5.0, 0, 0.4, 10, 23);
    b.add('box', '#50565c', 0, 0.6, side * 10.75, 26, 0.07, 0.1);
    for (let i = -5; i <= 5; i++) {
      b.add('box', '#373e43', i * 2.1, 3.4, side * 10.76, 0.04, 7, 0.04);
      if (i % 3 === 0)
        b.add(
          'box',
          '#adb8bb',
          i * 2.1,
          2.45,
          side * 10.69,
          3.6,
          0.1,
          0.05,
          0,
          0,
          0,
          'unlit'
        );
    }
  }
  b.add('box', '#d7e2d5', 0, 2.35, 10.8, 30, 0.08, 0.1, 0, 0, 0, 'unlit');
  g.add(b.build());
  return g;
}
