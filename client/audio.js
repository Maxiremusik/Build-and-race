import { CabinMix } from './xr-audio.js';

// Synthesized sounds keep local races available without asset fetches.
export class GameAudio {
  constructor(volume = 0.5) {
    this.volume = Math.max(0, Math.min(1, volume));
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
        this.motor.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = 360;
        filter.type = 'lowpass';
        this.motorGain = ctx.createGain();
        this.motorGain.gain.value = 0;
        this.motor.connect(filter).connect(this.motorGain).connect(this.master);
        this.motor.start();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {}
  }
  level(value) {
    this.volume = value;
    if (this.master)
      this.master.gain.setTargetAtTime(value * 0.4, this.ctx.currentTime, 0.04);
    if (value === 0) this.clearCabin();
  }
  setXRActive(session) {
    if (this.xrSession === session) return;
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
      if (session.visibilityState !== 'visible') {
        this.cabin?.silence();
        this.drive();
      }
    }, options);
    session.addEventListener('end', () => {
      this.drive();
      this.setXRActive(null);
    }, options);
  }
  updateXR(headMatrix, cars, target, audible) {
    if (!this.xrSession) return;
    if (!audible || !headMatrix || this.xrSession.visibilityState !== 'visible' ||
        this.ctx?.state !== 'running' || this.volume <= 0) {
      this.cabin?.silence();
      return;
    }
    this.cabin ??= new CabinMix(this.ctx, this.master);
    this.cabin.update(headMatrix, cars, target);
  }
  clearCabin() {
    this.cabin?.dispose();
    this.cabin = null;
  }
  drive(speed = 0, gas = 0, enabled = false, sliding = false) {
    if (!this.motorGain) return;
    if (this.xrSession && this.xrSession.visibilityState !== 'visible') enabled = false;
    const now = this.ctx.currentTime;
    this.motor.frequency.setTargetAtTime(
      38 + Math.abs(speed) * 1.2 + gas * 8,
      now,
      0.08,
    );
    this.motorGain.gain.setTargetAtTime(
      enabled ? 0.032 + gas * 0.035 : 0,
      now,
      0.09,
    );
    if (enabled && sliding && now > (this.lastSlip || 0) + 0.2) {
      this.lastSlip = now;
      this.tone(630, 300, 0.13, 'triangle', 0.035);
    }
  }
  tone(from, to, length, type = 'sine', gain = 0.18) {
    if (this.ctx?.state !== 'running') return;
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
    osc.start();
    osc.stop(now + length + 0.01);
    osc.onended = () => {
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
    if (this.ctx) {
      this.motor.stop();
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
