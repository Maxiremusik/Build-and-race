// Web Audio, the flat camera and the tracked headset both use +Y up and -Z forward. Moving
// sources into head space keeps the browser's default listener at the origin.
const maxEngines = 3;
const range = 72;
const mixInterval = 1 / 30;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const set = (param, target, now, smooth = 0.035) =>
  param.setTargetAtTime(target, now, smooth);

function filteredNoise(ctx, source, master, type, frequency) {
  const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = 0.65;
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(master);
  return { filter, gain };
}

function roadNoise(ctx, channels = 1) {
  const buffer = ctx.createBuffer(channels, 48000, 32000);
  let state = channels === 1 ? 72242 : 38412;
  for (let channel = 0; channel < channels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      samples[i] = state / 2147483648 - 1;
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

// Independent stereo rain beds and a scatter of short, pitched impacts.
// Wrap the decays across the loop seam. No per-drop Web Audio nodes.
function rainLoop(ctx) {
  const rate = 24000;
  const buffer = ctx.createBuffer(2, rate * 4, rate);
  let seed = 1745;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) samples[i] = (random() - .5) * .4;
    for (let drop = 0; drop < 590; drop++) {
      const start = Math.floor(random() * samples.length);
      const tone = (650 + random() * 3500) * 2 * Math.PI / rate;
      const amplitude = .02 + random() ** 4 * .29;
      for (let i = 0; i < 450; i++) {
        const attack = Math.min(1, i / 12);
        const tap = Math.sin(i * tone) + random() - .5;
        samples[(start + i) % samples.length] += tap * attack * amplitude * Math.exp(-i / 75);
      }
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function engine(ctx, master, immersive) {
  const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter();
  const panner = ctx.createPanner(), level = ctx.createGain();
  osc.type = 'sawtooth';
  filter.type = 'lowpass';
  filter.Q.value = 0.6;
  filter.frequency.value = 620;
  panner.panningModel = immersive ? 'HRTF' : 'equalpower';
  panner.distanceModel = 'inverse';
  panner.refDistance = 4;
  panner.maxDistance = range;
  panner.rolloffFactor = 1.15;
  level.gain.value = 0;
  osc.connect(filter).connect(panner).connect(level).connect(master);
  osc.start();
  return { osc, filter, panner, level, id: null };
}

export class CabinMix {
  constructor(ctx, output, immersive = true) {
    this.immersive = immersive;
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.connect(output);
    this.noise = roadNoise(ctx);
    this.road = filteredNoise(ctx, this.noise, this.bus, 'bandpass', 360);
    this.air = roadNoise(ctx, 2);
    this.wind = filteredNoise(ctx, this.air, this.bus, 'lowpass', 830);
    this.rush = filteredNoise(ctx, this.air, this.bus, 'bandpass', 2100);
    this.air.start();
    this.squeal = filteredNoise(ctx, this.noise, this.bus, 'bandpass', 1250);
    this.squeal.filter.Q.value = 12;
    this.spray = filteredNoise(ctx, this.noise, this.bus, 'bandpass', 2250);
    this.noise.start();
    this.rain = null;

    this.thump = ctx.createOscillator();
    this.thumpGain = ctx.createGain();
    this.thumpGain.gain.value = 0;
    this.thump.connect(this.thumpGain).connect(this.bus);
    this.thump.start();
    this.engines = [];
    this.nextUpdate = 0;
    this.silent = false;
    this.lastCar = null;
  }

  update(head, cars, target, { rain = 0, wet = 0 } = {}, sheltered = false) {
    const m = head?.elements;
    const own = cars?.get(target)?.spec ?? cars?.values().next().value?.spec;
    if (!m || !own) {
      this.silence();
      return;
    }
    const now = this.ctx.currentTime;
    if (now < this.nextUpdate) return;
    this.nextUpdate = now + mixInterval;
    if (this.silent) {
      set(this.bus.gain, 1, now);
      this.silent = false;
    }

    const speed = Math.abs(own.speed || 0);
    const grounded = own.grounded !== false && own.wheelMask !== 0;
    const pace = Math.min(speed / 36, 1.45);
    set(this.road.gain.gain, grounded ? 0.055 * pace : 0, now, 0.05);
    set(this.road.filter.frequency, 170 + 8 * Math.min(speed, 65), now);
    // Stereo turbulence builds above cruising speed and softens under cover.
    const exposure = sheltered ? 0.38 : 1;
    const rush = clamp((speed - 18) / 32, 0, 1);
    set(this.wind.gain.gain, 0.062 * pace * pace * exposure, now, 0.16);
    set(this.wind.filter.frequency, 420 + 880 * pace, now, 0.14);
    set(this.rush.gain.gain, 0.052 * rush * rush * exposure, now, 0.1);
    set(this.rush.filter.frequency, 1350 + 1450 * rush, now, 0.12);

    const sliding = own.handbraking || own.hardBraking;
    const stress = grounded && sliding ? clamp((speed - 3) / 13, 0, 1) : 0;
    set(this.squeal.gain.gain, stress * .38 * (1 - wet * .45), now);
    set(this.squeal.filter.frequency, 930 + Math.min(speed, 65) * 8 + 120 * Math.abs(own.steerAngle || 0), now);
    set(this.spray.gain.gain, grounded && !sheltered ? wet * pace * .105 : 0, now, .08);
    if (rain > 0 && !this.rain) {
      const source = rainLoop(this.ctx);
      this.rain = filteredNoise(this.ctx, source, this.bus, 'lowpass', 5200);
      this.rain.source = source;
      source.start();
    }
    if (this.rain) {
      set(this.rain.gain.gain, rain * (sheltered ? .04 : .29), now, .13);
      set(this.rain.filter.frequency, sheltered ? 720 : 4900, now, .10);
    }

    if (own.id !== this.lastCar || own.respawns !== this.respawns) {
      this.fallSpeed = 0;
      this.airSince = null;
    }
    this.lastCar = own.id;
    this.respawns = own.respawns;
    if (!grounded) {
      this.airSince ??= now;
      this.fallSpeed = Math.max(this.fallSpeed || 0, -(own.vy || 0));
    } else if (this.airSince != null) {
      if (now - this.airSince > 0.07 && this.fallSpeed > 1.2) {
        const force = clamp(this.fallSpeed / 11, 0.14, 1);
        this.thump.frequency.setValueAtTime(94, now);
        this.thump.frequency.exponentialRampToValueAtTime(40, now + 0.12);
        const gain = this.thumpGain.gain;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(0, now);
        gain.linearRampToValueAtTime(0.11 * force, now + 0.009);
        gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        gain.setValueAtTime(0, now + 0.15);
      }
      this.airSince = null;
      this.fallSpeed = 0;
    }

    const nearby = [];
    for (const [id, { spec }] of cars) {
      if (spec === own || spec.ghost || spec.finished) continue;
      // Engine at the rear of the car; Three's vehicle nose points along +Z.
      const dx = spec.x - Math.sin(spec.yaw || 0) * 1.2 - m[12];
      const dy = spec.y + 0.65 - m[13];
      const dz = spec.z - Math.cos(spec.yaw || 0) * 1.2 - m[14];
      const distance = Math.hypot(dx, dy, dz);
      if (distance >= range) continue;
      // A small bias avoids swapping the third audible opponent every frame
      // when several equally distant cars run side by side.
      const score = distance - (this.engines.some(v => v.id === id) ? 0.75 : 0);
      nearby.push({ id, spec, dx, dy, dz, distance, score });
    }
    nearby.sort((a, b) => a.score - b.score);
    nearby.length = Math.min(maxEngines, nearby.length);
    for (const voice of this.engines) {
      if (voice.id !== null && !nearby.some(car => car.id === voice.id)) {
        voice.id = null;
        set(voice.level.gain, 0, now);
      }
    }
    for (const { id, spec, dx, dy, dz, distance } of nearby) {
      let voice = this.engines.find(v => v.id === id);
      const newSource = !voice;
      if (!voice) {
        voice = this.engines.find(v => v.id === null);
        if (!voice) {
          voice = engine(this.ctx, this.bus, this.immersive);
          this.engines.push(voice);
        }
        voice.id = id;
      }
      const x = dx * m[0] + dy * m[1] + dz * m[2];
      const y = dx * m[4] + dy * m[5] + dz * m[6];
      const z = dx * m[8] + dy * m[9] + dz * m[10];
      const p = voice.panner;
      if (newSource) {
        p.positionX.setValueAtTime(x, now);
        p.positionY.setValueAtTime(y, now);
        p.positionZ.setValueAtTime(z, now);
      } else {
        set(p.positionX, x, now, 0.016);
        set(p.positionY, y, now, 0.016);
        set(p.positionZ, z, now, 0.016);
      }
      const radialSpeed = ((spec.vx - own.vx) * dx + (spec.vy - own.vy) * dy +
        (spec.vz - own.vz) * dz) / Math.max(distance, 0.2);
      const doppler = 343 / (343 + clamp(radialSpeed || 0, -55, 55));
      const rpm = Math.min(Math.abs(spec.speed || 0), 85);
      set(voice.osc.frequency, (46 + rpm * 1.6) * doppler, now, 0.06);
      set(voice.filter.frequency, 480 + rpm * 12, now, 0.08);
      // Fade at the edge of the audible area; close passes keep a fixed headroom.
      set(voice.level.gain, 0.072 * clamp((range - distance) / 12, 0, 1), now);
    }
  }

  silence() {
    if (this.silent) return;
    this.silent = true;
    this.airSince = null;
    this.fallSpeed = 0;
    set(this.bus.gain, 0, this.ctx.currentTime, 0.015);
  }

  dispose() {
    this.air.stop();
    this.air.disconnect();
    this.noise.stop();
    this.thump.stop();
    this.noise.disconnect();
    this.thump.disconnect();
    this.thumpGain.disconnect();
    this.rain?.source.stop();
    this.rain?.source.disconnect();
    for (const layer of [this.road, this.wind, this.rush, this.squeal, this.spray, this.rain]) {
      if (!layer) continue;
      layer.filter.disconnect();
      layer.gain.disconnect();
    }
    for (const { osc, filter, panner, level } of this.engines) {
      osc.stop();
      osc.disconnect();
      filter.disconnect();
      panner.disconnect();
      level.disconnect();
    }
    this.engines.length = 0;
    this.bus.disconnect();
  }
}
