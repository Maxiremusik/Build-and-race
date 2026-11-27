import { throttleRiseSeconds } from './input.js';

const neutral = () => ({ gas: 0, brake: 0, steer: 0, handbrake: false, respawn: false });
const noAction = () => ({ menu: false, recenter: false, respawn: false, confirm: false, up: false, down: false });
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const radians = Math.PI / 180;
const graceMs = 140;
const armMs = 180;
const openGap = .54;
const fadeAt = ms => clamp((graceMs - ms) / (graceMs - 30), 0, 1);

function joint(hand, name, frame, space) {
  try {
    const jointSpace = hand.get(name);
    if (!jointSpace) return null;
    const pose = frame.getJointPose(jointSpace, space);
    const p = pose?.transform?.position;
    if (pose?.emulatedPosition || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) return null;
    return p;
  } catch {
    // A runtime can invalidate a space or a frame between input-source changes.
    return null;
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function readHand(source, frame, space) {
  if (!source || !frame?.getJointPose || !space) return null;
  const hand = source.hand;
  const wrist = joint(hand, 'wrist', frame, space);
  if (!wrist) return null;
  const tip = joint(hand, 'thumb-tip', frame, space);
  const thumb = tip && distance(wrist, tip) < .23 ? tip : null;
  const index = joint(hand, 'index-finger-tip', frame, space);
  const knuckle = joint(hand, 'middle-finger-phalanx-proximal', frame, space);
  const middle = joint(hand, 'middle-finger-tip', frame, space);
  // The knuckle is optional. Normalising to palm length accommodates different hand sizes.
  const size = knuckle ? clamp(distance(wrist, knuckle), .065, .105) : .085;
  return {
    wrist, index: thumb && index && distance(wrist, index) < .285 ? distance(thumb, index) / size : null,
    middle: thumb && middle && distance(wrist, middle) < .285 ? distance(thumb, middle) / size : null,
  };
}

function middleFree(hand) {
  if (!hand || hand.index === null || hand.middle === null) return false;
  // The index naturally curls a little during a middle pinch. Distinguish
  // the nearer finger before interpreting that movement as throttle or brake.
  return hand.index >= openGap || (hand.index > .30 && hand.index - hand.middle > .14);
}

function pedalGap(hand) {
  if (hand.index === null || hand.middle === null || hand.middle >= .60) return hand.index;
  // A loose steering-wheel grasp closes both fingers. A deliberate index
  // pinch leaves more room to the middle finger, even on a small hand.
  return hand.middle - hand.index < .18 ? openGap : hand.index;
}

function wheelLine(left, right) {
  if (!left || !right) return null;
  const horizontal = Math.hypot(right.wrist.x - left.wrist.x, right.wrist.z - left.wrist.z);
  const rise = left.wrist.y - right.wrist.y;
  const span = Math.hypot(horizontal, rise);
  if (span < .14 || span > .90) return null;
  return { angle: Math.atan2(rise, horizontal), horizontal };
}

// A held gesture can fire only once. Loss, menu transitions and device switches
// require a measured open gesture before a new edge is accepted.
class PinchGesture {
  constructor(holdMs) {
    this.holdMs = holdMs;
    this.clear();
  }
  clear() {
    this.armed = false;
    this.since = null;
    this.active = false;
    this.progress = 0;
  }
  update(gap, allowed, time) {
    if (!allowed || gap == null) {
      this.clear();
      return false;
    }
    if (gap >= openGap) {
      this.clear();
      this.armed = true;
    } else if (this.armed && (gap < .32 || this.since !== null)) {
      this.since ??= time;
      this.progress = clamp((time - this.since) / this.holdMs, 0, 1);
      if (!this.active && this.progress >= 1) {
        this.active = true;
        return true;
      }
    }
    return false;
  }
}

class FingerPedal {
  reset() {
    this.closed = false;
    this.blocked = false;
    this.missing = false;
    this.holdOff = false;
    this.time = null;
    this.value = 0;
  }
  read(gap, open, time, dt, applied) {
    if (gap === null) {
      this.missing = true;
      this.holdOff ||= this.value > 0;
      if (this.time === null || time - this.time > graceMs) this.blocked = true;
      return this.blocked ? 0 : Math.min(applied, this.value * fadeAt(time - this.time));
    }
    if (this.missing && time - this.time > graceMs) this.blocked = true;
    this.missing = false;
    this.time = time;
    if (open) {
      this.holdOff = false;
      this.blocked = false;
    }
    if (this.blocked) {
      this.closed = false;
      this.value = 0;
      return 0;
    }
    if (gap < .45) this.closed = true;
    if (gap >= openGap) this.closed = false;
    const target = this.closed ? clamp((.47 - gap) / (.47 - .19), 0, 1) : 0;
    // Release and full contact are immediate targets; smooth the analogue band.
    this.value = target === 0 || target === 1 ? target : applied + (target - applied) * -Math.expm1(-dt / 32);
    return this.value;
  }
}

export class XRHandInput {
  constructor() {
    this.menuPinch = new PinchGesture(550);
    this.nextPinch = new PinchGesture(45);
    this.confirmPinch = new PinchGesture(45);
    this.driftPinch = new PinchGesture(55);
    this.gasPinch = new FingerPedal();
    this.brakePinch = new FingerPedal();
    this.reset();
  }

  clearDrive() {
    this.armed = false;
    this.centerSince = null;
    this.lastGood = null;
    this.wheelAngle = null;
    this.steer = 0;
    this.throttle = 0;
    this.handbrake = false;
    this.pedals = { gas: 0, brake: 0 };
    this.gasPinch.reset();
    this.brakePinch.reset();
    this.missingPedal = null;
    this.driftPinch.clear();
  }

  reset() {
    this.clearDrive();
    this.hands = { left: null, right: null };
    this.sources = { left: null, right: null };
    this.menuPinch.clear();
    this.confirmPinch.clear();
    this.nextPinch.clear();
    this.menuProgress = 0;
    this.menu = false;
    this.space = null;
    this.lastTime = null;
    this.status = 'waiting';
  }

  update(sources, { frame, space, tracked = true, menu = false, time = performance.now() } = {}) {
    const actions = noAction();
    if (this.disposed) return actions;
    if (!tracked || !space || !Number.isFinite(time)) {
      this.reset();
      return actions;
    }
    const pair = { left: null, right: null };
    for (const src of sources || []) {
      const side = src.handedness;
      if (src.hand && !pair[side] && (side === 'left' || side === 'right')) pair[side] = src;
    }
    const swapped = (pair.left && this.sources.left && pair.left !== this.sources.left) ||
      (pair.right && this.sources.right && pair.right !== this.sources.right);
    if (swapped || this.space !== space || menu !== this.menu ||
        (this.lastTime !== null && (time < this.lastTime || time - this.lastTime > 450))) this.reset();
    const dt = this.lastTime === null ? 0 : time - this.lastTime;
    this.lastTime = time;
    this.space = space;
    this.menu = menu;
    const left = readHand(pair.left, frame, space);
    const right = readHand(pair.right, frame, space);
    this.sources.left = pair.left || this.sources.left;
    this.sources.right = pair.right || this.sources.right;
    this.hands.left = left ? pair.left : null;
    this.hands.right = right ? pair.right : null;

    actions.menu = this.menuPinch.update(left?.middle, middleFree(left), time);
    this.menuProgress = this.menuPinch.progress;
    if (menu) {
      this.status = 'menu';
      actions.down = this.nextPinch.update(left?.index, !!left && (left.index >= openGap || pedalGap(left) === left.index), time);
      actions.confirm = this.confirmPinch.update(right?.index, !!right && (right.index >= openGap || pedalGap(right) === right.index), time);
      if (actions.down || actions.menu) actions.confirm = false;
      return actions;
    }
    const axis = wheelLine(left, right);
    if (this.armed && time - this.lastGood.time > graceMs && (this.status === 'brief' || !axis)) {
      this.clearDrive();
      this.status = 'lost';
    }
    if (!axis) {
      this.centerSince = null;
      this.handbrake = false;
      this.driftPinch.clear();
      if (!this.armed && this.status !== 'lost') this.status = 'waiting';
      if (this.armed) {
        const age = time - this.lastGood.time;
        // Keep a single missed optical frame quiet, then straighten and lift off.
        const fade = fadeAt(age);
        this.wheelAngle = this.lastGood.angle * fade;
        this.steer = this.lastGood.steer * fade;
        this.pedals.gas = Math.min(this.throttle, this.lastGood.gas * fade);
        this.pedals.brake = this.lastGood.brake * fade;
        this.status = 'brief';
      }
      return actions;
    }
    if (!this.armed) {
      this.status = 'release';
      if (left.index === null || right.index === null || left.index < openGap || right.index < openGap || axis.horizontal < .12 ||
          (right.middle !== null && right.middle < .32) || (left.middle !== null && left.middle < .32)) {
        this.centerSince = null;
        return actions;
      }
      if (this.centerSince === null || Math.abs(axis.angle - this.neutralAngle) > 8 * radians) {
        this.centerSince = time;
        this.neutralAngle = axis.angle;
      }
      if (time - this.centerSince < armMs) return actions;
      this.armed = true;
      this.neutralAngle = axis.angle;
      this.wheelAngle = 0;
    }
    this.status = 'ready';
    const angle = clamp(axis.angle - this.neutralAngle, -Math.PI / 2, Math.PI / 2);
    this.wheelAngle += (angle - this.wheelAngle) * -Math.expm1(-dt / 50);
    const throwAngle = Math.max(0, Math.abs(this.wheelAngle) - 3 * radians);
    this.steer = Math.sign(this.wheelAngle) * Math.min(1, throwAngle / (45 * radians));
    this.pedals.brake = this.brakePinch.read(pedalGap(left), left.index >= openGap, time, dt, this.pedals.brake);
    this.pedals.gas = this.gasPinch.read(pedalGap(right), right.index >= openGap, time, dt, this.throttle);
    if (this.pedals.brake > 0 || this.brakePinch.holdOff) this.pedals.gas = 0;
    this.missingPedal = this.gasPinch.blocked && this.brakePinch.blocked ? 'both' :
      this.gasPinch.blocked ? 'gas' : this.brakePinch.blocked ? 'brake' : null;
    this.driftPinch.update(right.middle, middleFree(right), time);
    this.handbrake = this.driftPinch.active;
    this.lastGood = { time, angle: this.wheelAngle, steer: this.steer, gas: this.pedals.gas, brake: this.pedals.brake };
    return actions;
  }

  sample(active = true, seconds = 1 / 60) {
    if (!active || !this.armed || this.menu || this.disposed) {
      this.throttle = 0;
      return neutral();
    }
    this.throttle = Math.min(this.pedals.gas, this.throttle + Math.max(0, seconds) / throttleRiseSeconds);
    return { gas: this.throttle, brake: this.pedals.brake, steer: this.steer, handbrake: this.handbrake, respawn: false };
  }

  dispose() {
    this.reset();
    this.disposed = true;
  }
}
