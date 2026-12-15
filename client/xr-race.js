import { tr } from './i18n.js';
import { XRControls } from './xr-controls.js';
import { XRCockpitHUD } from './graphics/xr-hud.js';
import { requestRaceXR, supportsRaceXR, xrErrorText } from './xr-session.js';

// One race scene can enter and leave immersive presentation several times.
export class RaceVR {
  constructor(view, options) {
    this.view = view;
    this.options = options;
    this.controls = new XRControls({ haptics: options.settings().xrHaptics !== false });
    this.session = null;
    this.hud = null;
    this.pending = false;
    this.tracked = false;
    this.disposed = false;
    this.supported = false;
    this.events = new AbortController();
    const detect = async () => {
      this.supported = await supportsRaceXR();
      if (!this.disposed) this.options.onChange();
    };
    navigator.xr?.addEventListener('devicechange', detect, { signal: this.events.signal });
    detect();
  }
  get ready() {
    return !!this.hud;
  }
  async enter(incoming) {
    if (this.pending || this.session || this.disposed) return;
    this.pending = true;
    this.options.onChange();
    let session;
    try {
      session = await (incoming || requestRaceXR());
      if (this.disposed || !this.options.canEnter()) {
        await session.end();
        return;
      }
      this.session = session;
      const events = this.sessionEvents = new AbortController();
      session.addEventListener('end', () => this.release(session), { once: true, signal: events.signal });
      session.addEventListener('visibilitychange', () => {
        if (session.visibilityState !== 'visible') this.loseTracking();
      }, { signal: events.signal });
      const settings = this.options.settings();
      await this.view.beginXR(session, {
        comfort: settings.xrComfort !== false, quality: settings.xrQuality || 'balanced',
      });
      if (this.disposed || this.session !== session) return;
      this.controls.setHaptics(settings.xrHaptics !== false);
      this.controls.reset(true);
      this.hud = new XRCockpitHUD(this.view.xrMount);
      this.options.onEnter(session);
    } catch (error) {
      if (session && this.session === session) {
        try { await session.end(); } catch { /* The runtime may already have ended it. */ }
        this.release(session);
      }
      if (!this.disposed) this.options.toast(xrErrorText(error));
    } finally {
      this.pending = false;
      if (!this.disposed) this.options.onChange();
    }
  }
  loseTracking() {
    const wasTracked = this.tracked;
    this.tracked = false;
    this.controls.reset();
    if (wasTracked) this.options.onTrackingLost();
  }
  update(frame, menu) {
    if (!this.ready || !frame || frame.session !== this.session) return;
    const space = this.view.renderer.xr.getReferenceSpace();
    const tracked = this.session.visibilityState === 'visible' && !!space && !!frame.getViewerPose(space);
    if (!tracked && this.tracked) this.loseTracking();
    this.tracked = tracked;
    const actions = this.controls.update(this.session.inputSources, { tracked, menu, frame, space });
    if (!tracked) return;
    if (actions.recenter) this.options.onAction('recenter');
    if (actions.menu) this.options.onAction('menu');
    else if (menu) {
      if (actions.up || actions.down) this.hud.move(actions.down ? 1 : -1);
      if (actions.confirm) this.options.onAction(this.hud.selectedAction());
    }
  }
  feedback(event) {
    if (this.ready && this.tracked) this.controls.feedback(event);
  }
  async end() {
    if (!this.session) return;
    try { await this.session.end(); }
    catch { if (!this.disposed) this.options.toast(tr('VR konnte nicht beendet werden. Versuche es erneut.')); }
  }
  release(session) {
    if (this.session !== session) return;
    const wasReady = this.ready;
    this.sessionEvents?.abort();
    this.session = null;
    this.tracked = false;
    this.controls.reset(true);
    this.hud?.dispose();
    this.hud = null;
    if (wasReady && !this.disposed) this.options.onExit();
    if (!this.disposed) this.options.onChange();
  }
  dispose() {
    this.disposed = true;
    this.events.abort();
    const session = this.session;
    if (session) {
      this.release(session);
      // WorldView.dispose ends its attached session and releases the XR layer.
      if (this.view.xrSession !== session) session.end().catch(() => {});
    }
    this.controls.dispose();
  }
}
