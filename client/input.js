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
export const throttleRiseSeconds = 0.22;
export class DriveInput {
  constructor(container, settings, { camera, menu, active, neutral, device, onDrive }) {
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
    this.reset = () => {
      this.keys.clear();
      this.touches.clear();
      this.pendingResets = 0;
      this.resetPulse = false;
      this.throttle = 0;
      this.paint();
      neutral();
    };
    if (window.screen?.orientation)
      listen(window.screen.orientation, 'change', this.reset);
    listen(window, 'orientationchange', this.reset);
    listen(window, 'pointercancel', this.reset, { capture: true });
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
      const bindings = { ...defaults, ...this.settings.bindings };
      const action =
        Object.keys(bindings).find((k) => bindings[k] === e.code) ||
        arrows[e.code];
      if (action || e.code === 'Space') e.preventDefault();
      // A held key may repeat after a blur/reset without a fresh key press.
      if (!action || e.repeat) return;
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
      this.keys.set(e.code, action);
      onDrive?.();
    });
    listen(window, 'keyup', (e) => this.keys.delete(e.code));
    this.el = container;
    container.innerHTML = `
      <div class="br-stick" role="group" aria-label="${tr('Lenkfeld')}"><span class="br-arrows">‹　　›</span><span class="br-knob"></span></div>
      <div class="br-pedals"><button data-action="handbrake" class="br-drift">DRIFT</button><button data-action="brake" class="br-brake">${tr('BREMSE')}</button><button data-action="gas" class="br-gas">GAS</button></div>`;
    this.stick = container.querySelector('.br-stick');
    this.knob = container.querySelector('.br-knob');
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
    const drag = (e) => {
      const box = this.stick.getBoundingClientRect();
      const axis = Math.max(
        -1,
        Math.min(
          1,
          (e.clientX - box.left - box.width / 2) / (box.width * 0.38),
        ),
      );
      this.touches.set(e.pointerId, { key: 'steer', axis });
      this.paint();
    };
    listen(container, 'pointerdown', (e) => {
      const target = e.target.closest('button,[role="group"]');
      if (!target || !active() || e.button !== 0) return;
      e.preventDefault();
      onDrive?.();
      if (target === this.stick) drag(e);
      else {
        this.touches.set(e.pointerId, { key: target.dataset.action });
        this.paint();
      }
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
    listen(window, 'pointermove', (e) => {
      if (this.touches.get(e.pointerId)?.key === 'steer') drag(e);
    });
    const release = (e) => {
      if (this.touches.delete(e.pointerId)) this.paint();
    };
    listen(window, 'pointerup', release, { capture: true });
    listen(container, 'lostpointercapture', release);
    this.configure(settings);
  }
  keyLabel(action) {
    const code = this.settings.bindings?.[action] || defaults[action];
    const label = { Space: tr('Leertaste'), ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
    return label[code] || code.replace(/^(Key|Digit)/, '');
  }
  configure(settings) {
    this.settings = settings;
    this.el.style.setProperty(
      '--control-scale',
      String(Math.min(1.5, Math.max(0.7, settings.controlSize || 1))),
    );
    this.el.classList.toggle('br-left-handed', !!settings.controlsLeftHanded);
  }
  paint() {
    const vals = [...this.touches.values()];
    const steer = vals.find((v) => v.key === 'steer')?.axis || 0;
    this.knob.style.transform = 'translateX(' + steer * 34 + 'px)';
    this.el.querySelectorAll('button').forEach((b) =>
      b.classList.toggle(
        'pressed',
        vals.some((v) => v.key === b.dataset.action),
      ),
    );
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
      active && !held('brake') && (held('gas') || this.settings.gasAuto);
    this.throttle = accelerating
      ? Math.min(1, this.throttle + seconds / throttleRiseSeconds)
      : 0;
    const steer =
      (+held('right') -
        +held('left') +
        ([...this.touches.values()].find((v) => v.key === 'steer')?.axis ||
          0)) *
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
