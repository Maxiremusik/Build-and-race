import { tr } from './i18n.js';
const defaults = {
  gas: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  handbrake: 'Space',
  respawn: 'KeyR',
  camera: 'KeyC',
};
const arrows = {
  ArrowUp: 'gas',
  ArrowDown: 'brake',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
export function actionFor(code, custom) {
  const bindings = { ...defaults, ...custom };
  return Object.keys(bindings).find((key) => bindings[key] === code) || arrows[code];
}

// A remapped arrow overrides its secondary binding, including in the tutorial.
export function actionKeys(action, custom) {
  const codes = [custom?.[action] || defaults[action], ...Object.keys(arrows)];
  return [...new Set(codes)].filter((code) => actionFor(code, custom) === action);
}

export function keyLabel(code) {
  const label = { Space: tr('Leertaste'), ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return label[code] || code.replace(/^(Key|Digit)/, '');
}

export const throttleRiseSeconds = 0.22;
// Leave a little room for a resting thumb, then use the whole steering range.
export function steeringAxis(fraction) {
  const offset = fraction - 0.5;
  const deadZone = 0.03;
  if (fraction >= 0.5 - deadZone && fraction <= 0.5 + deadZone) return 0;
  return Math.sign(offset) * Math.min(1, (Math.abs(offset) - deadZone) / (0.38 - deadZone));
}

export class DriveInput {
  constructor(container, settings, { camera, menu, active, neutral, device, onDrive, allow = () => true }) {
    this.settings = settings;
    this.keys = new Map();
    this.touches = new Map();
    this.pendingResets = 0;
    this.resetPulse = false;
    this.throttle = 0;
    this.abort = new AbortController();
    this.signal = this.abort.signal;
    const listen = (el, ev, fn, opts = {}) =>
      el.addEventListener(ev, fn, { signal: this.signal, ...opts });
    this.reset = (interrupted = false) => {
      this.autoSuspended = interrupted && this.settings.gasAuto;
      this.keys.clear();
      this.touches.clear();
      this.pendingResets = 0;
      this.resetPulse = false;
      this.throttle = 0;
      this.paint();
      neutral();
    };
    const interrupt = () => this.reset(true);
    if (window.screen?.orientation)
      listen(window.screen.orientation, 'change', interrupt);
    listen(window, 'orientationchange', interrupt);
    // An embedded game can rotate independently of the screen.
    listen(window.matchMedia('(orientation: portrait)'), 'change', interrupt);
    listen(window, 'pointercancel', (e) => {
      if (this.touches.has(e.pointerId)) interrupt();
    }, { capture: true });
    listen(window, 'keydown', (e) => {
      if (
        e.isComposing ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.code === 'Tab' ||
        e.target.isContentEditable ||
        e.target.closest?.('input,select,textarea')
      )
        return;
      if (e.code === 'Escape') {
        if (!e.repeat) menu();
        return;
      }
      if (!active()) return;
      const action = actionFor(e.code, this.settings.bindings);
      if (action || e.code === 'Space') e.preventDefault();
      // A held key may repeat after a blur/reset without a fresh key press.
      if (!action || e.repeat || !allow(action)) return;
      if (!this.touches.size) {
        usedTouch = false;
        this.refreshDevices();
      }
      if (action === 'respawn') {
        this.requestRespawn();
        return;
      }
      if (action === 'camera') {
        camera();
        return;
      }
      this.autoSuspended = false;
      this.keys.set(e.code, action);
      if (action === 'brake') this.paint();
      onDrive?.();
    });
    listen(window, 'keyup', (e) => {
      const action = this.keys.get(e.code);
      this.keys.delete(e.code);
      if (action === 'brake') this.paint();
    });
    this.el = container;
    container.innerHTML = `
      <div class="br-stick" role="group" aria-label="${tr('Lenkfeld')}"><span class="br-arrows">‹　　›</span><span class="br-knob"></span></div>
      <div class="br-pedals"><button data-action="handbrake" class="br-drift">DRIFT</button><button data-action="brake" class="br-brake">${tr('BREMSE')}</button><button data-action="gas" class="br-gas">GAS</button></div>`;
    this.stick = container.querySelector('.br-stick');
    this.knob = container.querySelector('.br-knob');
    this.pedals = [...container.querySelectorAll('[data-action]')];
    const play = container.closest('.br-play');
    const coarse = window.matchMedia('(any-pointer: coarse)');
    let usedTouch;
    this.refreshDevices = () => {
      play?.classList.toggle(
        'br-has-touch',
        usedTouch ?? (device === 'mobile' || device === 'tablet' ||
          navigator.maxTouchPoints > 0 || coarse.matches),
      );
    };
    this.refreshDevices();
    listen(coarse, 'change', this.refreshDevices);
    listen(window, 'resize', this.refreshDevices);
    listen(
      window,
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch' && !usedTouch) {
          usedTouch = true;
          this.refreshDevices();
        }
      },
      { capture: true },
    );
    const move = (e) => {
      const finger = this.touches.get(e.pointerId);
      if (!finger) return;
      if (finger.key === 'steer') {
        const box = this.stick.getBoundingClientRect();
        const inside = e.clientX >= box.left && e.clientX < box.right &&
          e.clientY >= box.top && e.clientY < box.bottom;
        const axis = inside ? steeringAxis((e.clientX - box.left) / box.width) : 0;
        if (finger.axis === axis) return;
        const action = axis < -.18 ? 'left' : axis > .18 ? 'right' : null;
        finger.axis = action && !allow(action) ? 0 : axis;
      } else {
        // Capture keeps e.target on the original button, even over another pedal.
        // Keep tracking in the gaps, but never keep the previous action pressed.
        const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-action]');
        const next = this.pedals.includes(hit) ? hit.dataset.action : null;
        if (finger.key === next) return;
        finger.key = next && !allow(next) ? null : next;
        this.autoSuspended = !next && this.settings.gasAuto;
      }
      this.paint();
    };
    listen(container, 'pointerdown', (e) => {
      const target = e.target.closest('[data-action],.br-stick');
      if (!target || !active() || e.button !== 0) return;
      e.preventDefault();
      const steering = target === this.stick;
      // A second thumb cannot take over when the first one lifts.
      if (steering && this.steeringFinger()) return;
      const key = steering ? 'steer' : target.dataset.action;
      // Track a rejected pedal too, so sliding onto the right one still works.
      const accepted = steering || allow(key);
      this.autoSuspended = false;
      if (accepted) onDrive?.();
      this.touches.set(e.pointerId, { key: accepted ? key : null });
      if (steering) move(e);
      else this.paint();
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Window listeners continue tracking this finger when capture is unavailable.
      }
    });
    // A pedal can disappear under a held finger at the finish. Suppress
    // the compatibility tap on the result button that replaces it.
    listen(container, 'touchstart', (e) => e.preventDefault(), { passive: false });
    listen(container, 'contextmenu', (e) => e.preventDefault());
    listen(window, 'pointermove', move, { capture: true });
    const release = (e) => {
      if (!this.touches.delete(e.pointerId)) return;
      if (e.type !== 'pointerup') this.autoSuspended = this.settings.gasAuto;
      this.paint();
    };
    listen(window, 'pointerup', release, { capture: true });
    listen(container, 'lostpointercapture', release);
    listen(window, 'pointerout', (e) => {
      if (!e.relatedTarget) release(e);
    });
    this.configure(settings);
  }
  keyLabel(action) {
    const code = this.settings.bindings?.[action] || defaults[action];
    return keyLabel(code);
  }
  configure(settings) {
    this.settings = settings;
    this.el.style.setProperty(
      '--control-scale',
      String(Math.min(1.5, Math.max(0.7, settings.controlSize || 1))),
    );
    this.el.classList.toggle('br-left-handed', !!settings.controlsLeftHanded);
    this.el.querySelector('.br-gas').textContent = settings.gasAuto ? tr('Auto-Gas') : 'GAS';
    this.paint();
  }
  steeringFinger() {
    for (const finger of this.touches.values())
      if (finger.key === 'steer') return finger;
  }
  paint() {
    const finger = this.steeringFinger();
    this.stick.classList.toggle('steering', !!finger);
    this.knob.style.transform = 'translateX(' + (finger?.axis || 0) * 32 + 'cqw)';
    const pressed = new Set([...this.touches.values()].map(v => v.key));
    if (pressed.has('brake') || [...this.keys.values()].includes('brake')) pressed.delete('gas');
    for (const pedal of this.pedals)
      pedal.classList.toggle('pressed', pressed.has(pedal.dataset.action));
  }
  requestRespawn() {
    this.pendingResets = Math.min(2, (this.pendingResets || 0) + 1);
  }
  sample(active = true, seconds = 1 / 60) {
    const values = [
      ...this.keys.values(),
      ...[...this.touches.values()].map((v) => v.key),
    ];
    const held = (key) => values.includes(key);
    const accelerating =
      active && !held('brake') && (held('gas') || (this.settings.gasAuto && !this.autoSuspended));
    this.throttle = accelerating
      ? Math.min(1, this.throttle + seconds / throttleRiseSeconds)
      : 0;
    const steer =
      (+held('right') -
        +held('left') +
        (this.steeringFinger()?.axis || 0)) *
      (this.settings.sensitivity ?? 1);
    const respawn = active && this.pendingResets > 0 && !this.resetPulse;
    if (respawn) this.pendingResets--;
    if (!active) this.pendingResets = 0;
    this.resetPulse = respawn;
    return {
      gas: this.throttle,
      brake: +(active && held('brake')),
      steer: active ? Math.max(-1, Math.min(1, steer)) : 0,
      handbrake: active && held('handbrake'),
      respawn: active && respawn,
    };
  }
  dispose() {
    this.abort.abort();
    this.keys.clear();
    this.touches.clear();
  }
}
