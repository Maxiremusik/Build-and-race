import { CabinMix } from './xr-audio.js';

// Pitch and harmonics are purely acoustic. No gear or RPM enters a command,
// recorded input, car state or server snapshot.
const voices = {
  sport:  [1.08, .42, .65, .18, .38, .09, .18],
  rally:  [1.00, .63, .42, .39, .26, .18, .16],
  buggy:  [0.91, .82, .36, .55, .19, .25, .11],
  muscle: [0.77, .84, .74, .24, .49, .17, .16],
  kart:   [1.53, .57, .34, .31, .27, .20, .19],
};

export function enginePitch(speed, gas, model) {
  const pace = Math.min(Math.abs(speed), 95);
  const ratios = [7.5, 5.1, 3.85, 3.02, 2.46, 2.04];
  const gear = Math.min(5, Math.floor(pace / 13));
  const factor = (voices[model] ?? voices.sport)[0];
  return (37 + pace * ratios[gear] + 9 * gas) * factor;
}

// Synthesized sounds keep local races available without asset fetches.
export class GameAudio {
  constructor(volume = 0.5) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.tones = new Set();
  }
  unlock() {
    try {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        const ctx = (this.ctx = new Audio());
        this.master = ctx.createGain();
        this.master.gain.value = this.volume * 0.4;
        this.master.connect(ctx.destination);
        this.motor = ctx.createOscillator();
        this.exhaust = ctx.createOscillator();
        this.exhaust.type = 'triangle';
        this.filter = ctx.createBiquadFilter();
        this.filter.Q.value = 0.68;
        this.motorGain = ctx.createGain();
        this.motorGain.gain.value = 0;
        this.motor.connect(this.filter);
        this.exhaust.connect(this.filter);
        this.filter.connect(this.motorGain).connect(this.master);
        this.motor.start();
        this.exhaust.start();
        this.silent = true;
      }
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')
        this.ctx.resume().catch(() => {});
    } catch {}
  }
  level(value) {
    if (value === this.volume) return;
    this.volume = value;
    if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      if (value === 0) this.master.gain.setValueAtTime(0, now);
      else this.master.gain.setTargetAtTime(value * 0.4, now, 0.04);
    }
    if (value === 0) {
      // A short pause must not bring the tail of an old countdown cue back.
      for (const osc of this.tones) osc.stop();
      this.tones.clear();
      this.silence();
      this.clearCabin();
    }
  }
  setXRActive(session) {
    if (this.xrSession === session) return;
    this.silence();
    this.xrEvents?.abort();
    this.clearCabin();
    this.xrSession = session || null;
    if (!session) return;
    this.xrEvents = new AbortController();
    const options = { signal: this.xrEvents.signal };
    const resumeOnController = () => {
      if (!this.ctx || this.ctx.state === 'suspended') this.unlock();
    };
    session.addEventListener('selectstart', resumeOnController, options);
    session.addEventListener('squeezestart', resumeOnController, options);
    session.addEventListener('visibilitychange', () => {
      if (session.visibilityState !== 'visible') this.silence();
    }, options);
    session.addEventListener('end', () => this.setXRActive(null), options);
  }
  updateView(headMatrix, cars, target, audible, gas = 0, conditions, sheltered = false) {
    const own = cars.get(target)?.spec ?? cars.values().next().value?.spec;
    if (!audible || !headMatrix || !own || (this.xrSession && this.xrSession.visibilityState !== 'visible') ||
        this.ctx?.state !== 'running' || this.volume <= 0) {
      this.silence();
      return;
    }
    this.cabin ??= new CabinMix(this.ctx, this.master, !!this.xrSession);
    this.cabin.update(headMatrix, cars, target, conditions, sheltered);
    const now = this.ctx.currentTime;
    if (!this.silent && now < this.nextEngineUpdate) return;
    this.silent = false;
    this.nextEngineUpdate = now + 1 / 30;
    const voice = voices[own.model] ?? voices.sport;
    if (voice !== this.voice) {
      const harmonics = Float32Array.of(0, ...voice.slice(1));
      this.motor.setPeriodicWave(this.ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics));
      this.voice = voice;
    }
    const pitch = enginePitch(own.speed || 0, gas, own.model);
    this.motor.frequency.setTargetAtTime(pitch, now, 0.055);
    this.exhaust.frequency.setTargetAtTime(pitch * .501, now, 0.08);
    this.filter.frequency.setTargetAtTime(190 + pitch * (1.8 + gas * 3.8), now, 0.055);
    this.motorGain.gain.setTargetAtTime(.043 + gas * .047 + pitch * .00008, now, .045);
  }
  silence() {
    this.cabin?.silence();
    if (!this.ctx || this.silent) return;
    this.silent = true;
    this.motorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
  }
  clearCabin() {
    this.cabin?.dispose();
    this.cabin = null;
  }
  tone(from, to, length, type = 'sine', gain = 0.18) {
    if (!this.volume || this.ctx?.state !== 'running') return;
    const ctx = this.ctx,
      now = ctx.currentTime,
      osc = ctx.createOscillator(),
      env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + length);
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, now + length);
    osc.connect(env).connect(this.master);
    this.tones.add(osc);
    osc.start();
    osc.stop(now + length + 0.01);
    osc.onended = () => {
      this.tones.delete(osc);
      osc.disconnect();
      env.disconnect();
    };
  }
  cue(name) {
    if (name === 'finish') {
      this.tone(392, 784, 0.36);
      this.tone(494, 988, 0.34, 'triangle', 0.12);
    }
    if (name === 'build') this.tone(320, 640, 0.12, 'triangle');
    if (name === 'count') this.tone(370, 370, 0.12);
    if (name === 'go') this.tone(740, 988, 0.33);
    if (name === 'impact') this.tone(130, 30, 0.17, 'sawtooth', 0.12);
  }
  dispose() {
    this.setXRActive(null);
    this.clearCabin();
    if (this.ctx) {
      this.motor.stop();
      this.exhaust.stop();
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
