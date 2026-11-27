import { XRDriveInput } from './xr-input.js';
import { XRHandInput } from './xr-hand-input.js';

const sides = ['left', 'right'];
const vacant = { left: null, right: null };

function operatingControllers(hands) {
  return sides.some(side => {
    const pad = hands[side]?.gamepad;
    if (!pad) return false;
    return pad.buttons.some(button => button.pressed || button.value > .18) ||
      Math.abs(pad.axes[2] || 0) > .2 || Math.abs(pad.axes[3] || 0) > .2;
  });
}

// If both devices are reported at once, wrists wrapped around sleeping or
// resting controllers must not look like a request for optical steering.
function holdingPad(wristSource, pad, frame, space) {
  if (!wristSource || !pad?.gripSpace || !frame || !space) return false;
  try {
    const grip = frame.getPose(pad.gripSpace, space)?.transform.position;
    const wristSpace = wristSource.hand.get('wrist');
    const wrist = wristSpace && frame.getJointPose(wristSpace, space)?.transform.position;
    return !!grip && !!wrist && Math.hypot(grip.x - wrist.x, grip.y - wrist.y, grip.z - wrist.z) < .18;
  } catch {
    return false;
  }
}

// XR runtimes normally replace the active input source pair. Some expose
// controllers and hand skeletons together. Only one pair owns driving and UI.
export class XRControls {
  constructor({ haptics = true } = {}) {
    this.controllers = new XRDriveInput({ haptics: false });
    this.optical = new XRHandInput();
    this.haptics = haptics;
    this.reset(true);
  }

  get active() { return this.mode === 'hands' ? this.optical : this.controllers; }
  get hands() { return this.mode === 'none' ? vacant : this.active.hands; }
  get renderHands() { return this.mode === 'hands' ? this.visibleHands : vacant; }
  get wheelAngle() { return this.active.wheelAngle; }
  get status() { return this.mode === 'hands' ? this.optical.status : this.mode; }
  get missingPedal() { return this.mode === 'hands' ? this.optical.missingPedal : null; }
  get menuProgress() { return this.mode === 'hands' ? this.optical.menuProgress : 0; }

  reset(forgetMode = false) {
    if (forgetMode) this.mode = 'none';
    this.visibleHands = { left: null, right: null };
    this.controllers.reset();
    this.optical.reset();
    this.controllers.setHaptics(this.haptics && this.mode === 'controllers');
    this.padPressed = false;
    this.candidate = null;
    this.candidateSince = 0;
  }

  update(sources, { tracked = true, menu = false, frame, space, time = performance.now() } = {}) {
    const options = { tracked, menu, frame, space, time };
    const padActions = this.controllers.update(sources, options);
    const handActions = this.optical.update(sources, options);
    this.visibleHands.left = this.visibleHands.right = null;
    if (!tracked || this.disposed) {
      this.candidate = null;
      this.padPressed = false;
      return this.mode === 'hands' ? handActions : padActions;
    }
    const pads = this.controllers.hands, hands = this.optical.hands;
    const padInput = operatingControllers(pads);
    const newPress = padInput && !this.padPressed;
    this.padPressed = padInput;
    const padPresent = !!(pads.left || pads.right);
    const handPresent = !!(hands.left || hands.right);
    // The glove renderer validates individual joints. Losing the driving
    // fingertips should not hide a wrist that the headset can still see.
    for (const source of sources || []) {
      const side = source.handedness;
      if (source.hand && (side === 'left' || side === 'right')) this.visibleHands[side] ??= source;
    }
    const handAdvertised = !!(this.visibleHands.left || this.visibleHands.right);

    let next = this.mode, dwell = 0;
    if (this.mode === 'none') {
      if (padPresent) next = 'controllers';
      else if (handPresent || handAdvertised) next = 'hands';
    } else if (this.mode === 'hands' && padPresent) {
      // A deliberate pad action takes over immediately, even when both kinds
      // are live. A parked pad cannot steal the car during joint occlusion.
      if (newPress || !handAdvertised) {
        next = 'controllers';
        dwell = newPress ? 0 : 420;
      }
    } else if (this.mode === 'controllers' && handPresent && !padInput) {
      if (!padPresent) {
        next = 'hands';
        dwell = 220;
      } else if (hands.left && hands.right && (this.optical.status === 'ready' || menu) &&
          !this.optical.missingPedal && !this.optical.pedals.gas && !this.optical.pedals.brake &&
          !sides.some(side => holdingPad(hands[side], pads[side], frame, space))) {
        next = 'hands';
        dwell = 750;
      }
    }
    if (next !== this.candidate) {
      this.candidate = next;
      this.candidateSince = time;
    }
    if (next !== this.mode && time - this.candidateSince >= dwell) {
      this.mode = next;
      this.controllers.setHaptics(this.haptics && next === 'controllers');
      // The button or pinch used to change device cannot accelerate or select
      // a menu item until it has been released on the new device.
      this.active.reset();
      return this.active.update(sources, options);
    }
    return this.mode === 'hands' ? handActions : padActions;
  }

  sample(active = true, seconds = 1 / 60) {
    return this.active.sample(active && this.mode !== 'none' && !this.disposed, seconds);
  }

  feedback(kind) {
    if (this.mode === 'controllers') this.controllers.feedback(kind);
  }

  setHaptics(enabled) {
    this.haptics = !!enabled;
    this.controllers.setHaptics(this.haptics && this.mode === 'controllers');
  }

  dispose() {
    this.disposed = true;
    this.mode = 'none';
    this.visibleHands.left = this.visibleHands.right = null;
    this.controllers.dispose();
    this.optical.dispose();
  }
}
