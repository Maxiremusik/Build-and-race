import { throttleRiseSeconds } from './input.js';

// Touch Plus uses the Immersive Web input-profile registry's xr-standard layout.
// Thumbsticks occupy axes 2/3 even on controllers without a touchpad.
const channels = ['gas', 'brake', 'steer', 'grip', 'wheelGrip', 'primary', 'back', 'center', 'vertical'];
const neutral = () => ({
  gas: 0, brake: 0, steer: 0, grip: 0, wheelGrip: 0, primary: 0, back: 0, center: 0, vertical: 0,
});
const noActions = () => ({
  menu: false, recenter: false, respawn: false, confirm: false, up: false, down: false,
});
const pulses = {
  countdown: { hands: ['right'], power: 0.12, ms: 24, gap: 200 },
  go: { hands: ['right'], power: 0.28, ms: 68, gap: 300 },
  land: { hands: ['left', 'right'], power: 0.19, ms: 42, gap: 230 },
  impact: { hands: ['left', 'right'], power: 0.42, ms: 66, gap: 300 },
  checkpoint: { hands: ['left'], power: 0.22, ms: 40, gap: 180 },
  finish: { hands: ['left', 'right'], power: 0.36, ms: 110, gap: 600 },
  wheel: { hands: ['left'], power: 0.13, ms: 24, gap: 200 },
};

function button(pad, index) {
  const value = pad?.buttons[index];
  if (Number.isFinite(value?.value)) return Math.max(0, Math.min(1, value.value));
  return value?.pressed ? 1 : 0;
}

function axis(pad, index) {
  const value = pad?.axes[index];
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

function pedal(value) {
  return Math.max(0, (value - 0.035) / 0.965);
}

function steering(value) {
  const amount = Math.max(0, (Math.abs(value) - 0.10) / 0.90);
  return Math.sign(value) * amount * (0.72 + 0.28 * amount);
}

// A runtime may expose a pinch ray with an xr-standard gamepad even when
// articulated joint access was not granted. These profiles identify hands.
const handProfiles = new Set(['generic-hand', 'generic-hand-select', 'generic-hand-select-grasp', 'oculus-hand']);

function controllerPose(source, frame, space) {
  if (source.hand || source.targetRayMode !== 'tracked-pointer' ||
      source.gamepad?.mapping !== 'xr-standard' || source.gamepad.connected === false) return false;
  if (source.profiles?.some(profile => handProfiles.has(profile))) return false;
  if (!frame || !space) return true;
  // The source can remain enumerated while the headset has lost its pose.
  try {
    const poseSpace = source.gripSpace || source.targetRaySpace;
    return poseSpace && frame.getPose(poseSpace, space);
  } catch {
    return false;
  }
}

// Read the line between grip centres in the headset's local reference space.
// Moving the seat or looking around changes neither the line nor its tilt.
function wheelAxis(left, right) {
  if (!left || !right) return null;
  const x = right.x - left.x, z = right.z - left.z, rise = left.y - right.y;
  const width = Math.hypot(x, z);
  const span = Math.hypot(width, rise);
  return Number.isFinite(span) && span >= 0.13 ? { x, z, rise, width } : null;
}

const wheelDeadzone = 2.5 * Math.PI / 180;
const fullWheelLock = 55 * Math.PI / 180;
function wheelRotation(axis, wheel) {
  // The horizontal projection reverses when the hands pass the vertical.
  // Following its direction as the seat turns keeps yaw separate from roll.
  if (axis.width >= 0.025) {
    const reversed = axis.x * wheel.x + axis.z * wheel.z < 0;
    if (reversed && (Math.abs(axis.rise) > axis.width || Math.abs(Math.sin(wheel.tilt)) > .7))
      wheel.crossed = !wheel.crossed;
    wheel.x = axis.x;
    wheel.z = axis.z;
  }
  const tilt = Math.atan2(axis.rise, wheel.crossed ? -axis.width : axis.width);
  const step = tilt - wheel.tilt;
  wheel.rotation += Math.atan2(Math.sin(step), Math.cos(step));
  wheel.tilt = tilt;
  return wheel.rotation;
}

function steerFromWheel(angle) {
  const throwAngle = Math.max(0, Math.abs(angle) - wheelDeadzone);
  return Math.sign(angle) * Math.min(1, throwAngle / (fullWheelLock - wheelDeadzone));
}

function pulseDevice(device, power, ms) {
  // Some runtimes expose pulse(), others use the Gamepad dual-rumble effect.
  try {
    const task = typeof device.pulse === 'function'
      ? device.pulse(power, ms)
      : device.playEffect?.('dual-rumble', { duration: ms, weakMagnitude: power, strongMagnitude: power });
    task?.catch?.(() => {});
  } catch {
    // A removed or sleeping controller may reject vibrations.
  }
}

export class XRDriveInput {
  constructor({ haptics = true } = {}) {
    this.haptics = haptics;
    this.devices = new Set();
    this.lastPulse = new Map();
    this.reset();
  }

  reset() {
    this.stopFeedback();
    this.lastPulse.clear();
    this.hands = { left: null, right: null };
    this.held = neutral();
    this.blocked = new Set(channels);
    this.throttle = 0;
    this.pendingRespawn = false;
    this.menu = false;
    this.direction = 0;
    this.wheel = null;
    this.wheelAngle = null;
  }

  update(sources, { tracked = true, menu = false, frame, space } = {}) {
    const actions = noActions();
    if (this.disposed) return actions;
    const hands = { left: null, right: null };
    const grips = { left: null, right: null };
    if (tracked) {
      for (const source of sources || []) {
        const side = source.handedness;
        if ((side !== 'left' && side !== 'right') || hands[side]) continue;
        const pose = controllerPose(source, frame, space);
        if (!pose) continue;
        hands[side] = source;
        if (source.gripSpace && !pose.emulatedPosition) grips[side] = pose.transform?.position;
      }
    }
    if (hands.left !== this.hands.left || hands.right !== this.hands.right || menu !== this.menu) {
      this.reset();
      this.hands = hands;
      this.menu = menu;
    }
    const left = hands.left?.gamepad;
    const right = hands.right?.gamepad;
    const values = {
      gas: pedal(button(right, 0)),
      brake: pedal(button(left, 0)),
      steer: steering(axis(left, 2)),
      grip: +(button(right, 1) > 0.55),
      wheelGrip: +(button(left, 1) > (this.held.wheelGrip ? 0.35 : 0.55)),
      primary: +(button(right, 4) > 0.5),
      back: +(button(right, 5) > 0.5),
      center: +(button(left, 4) > 0.5),
      vertical: axis(left, 3),
    };
    // Arm each control independently after reconnect, tracking loss or a menu
    // transition. A trigger used to enter VR cannot move the car on entry.
    for (const key of this.blocked) {
      if (Math.abs(values[key]) <= (key === 'vertical' ? 0.32 : 0)) this.blocked.delete(key);
      values[key] = 0;
    }
    if (values.wheelGrip && !menu) {
      const axis = wheelAxis(grips.left, grips.right);
      if (!this.held.wheelGrip && axis && axis.width >= 0.09) {
        this.wheel = {
          x: axis.x, z: axis.z, tilt: Math.atan2(axis.rise, axis.width),
          rotation: 0, crossed: false, space,
        };
        this.feedback('wheel');
      }
      if (!axis || this.wheel?.space !== space) this.wheel = null;
      // Invalid tracking cannot re-engage the wheel until the grip is released.
      this.wheelAngle = this.wheel ? wheelRotation(axis, this.wheel) : null;
      values.steer = this.wheelAngle === null ? 0 : steerFromWheel(this.wheelAngle);
    } else {
      this.wheel = null;
      this.wheelAngle = null;
    }
    const primary = !!(values.primary && !this.held.primary);
    actions.confirm = menu && primary;
    actions.respawn = !menu && primary && !!left;
    this.pendingRespawn ||= actions.respawn;
    actions.menu = !!(values.back && !this.held.back);
    actions.recenter = !!(values.center && !this.held.center);
    if (menu) {
      let direction = this.direction;
      if (values.vertical > 0.62) direction = 1;
      if (values.vertical < -0.62) direction = -1;
      if (Math.abs(values.vertical) < 0.32) direction = 0;
      actions.up = direction === -1 && this.direction !== -1;
      actions.down = direction === 1 && this.direction !== 1;
      this.direction = direction;
    }
    this.held = values;
    return actions;
  }

  sample(active = true, seconds = 1 / 60) {
    const driving = active && !this.menu && !!this.hands.left && !!this.hands.right;
    const brake = driving ? this.held.brake : 0;
    const target = driving && brake === 0 ? this.held.gas : 0;
    // Match the game's fixed full-pedal rise, retaining analogue part throttle.
    this.throttle = Math.min(target, this.throttle + Math.max(0, seconds) / throttleRiseSeconds);
    const respawn = driving && this.pendingRespawn;
    this.pendingRespawn = false;
    return {
      gas: this.throttle, brake, steer: driving ? this.held.steer : 0,
      handbrake: driving && !!this.held.grip, respawn,
    };
  }

  feedback(kind) {
    const cue = pulses[kind];
    if (!this.haptics || !cue || this.disposed) return;
    const now = performance.now();
    if (now - (this.lastPulse.get(kind) ?? -Infinity) < cue.gap) return;
    this.lastPulse.set(kind, now);
    for (const side of cue.hands) {
      const pad = this.hands[side]?.gamepad;
      const device = pad?.hapticActuators?.[0] || pad?.vibrationActuator;
      if (device) {
        this.devices.add(device);
        pulseDevice(device, cue.power, cue.ms);
      }
    }
  }

  stopFeedback() {
    for (const device of this.devices) pulseDevice(device, 0, 0);
    this.devices.clear();
  }

  setHaptics(enabled) {
    this.haptics = !!enabled;
    if (!enabled) this.stopFeedback();
  }

  dispose() {
    this.reset();
    this.disposed = true;
  }
}
