// Integration test only. IWER exposes its real XRHand, XRJointSpace, gamepads,
// session feature negotiation and input-source changes. Supply tracking samples
// at its host boundary, where a headset normally supplies camera observations.
(() => {
  const device = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true });
  device.installRuntime({ forceInstall: true });
  device.stereoEnabled = true;
  device.position.set(0, 1.68, 0);
  const host = device.enableHostInput();
  const sides = ['left', 'right'];
  const names = [...device.hands.left.inputSource.hand.keys()];
  const poses = Object.fromEntries(sides.map(side => [side, {
    x: side === 'left' ? -.19 : .19, y: 1.43, z: -.54, index: 0,
    middle: false, missing: [], mode: IWER.XRHostInputMode.Hand,
  }]));
  function pose(side, patch = {}) {
    const p = Object.assign(poses[side], patch);
    const state = host.get(side);
    const skeleton = device.hands[side];
    skeleton.poseId = p.middle ? 'pinch-middle' : (p.restPose || 'open');
    skeleton.setPinchValueImmediate(p.index);
    skeleton.updateHandPose();
    const wrist = skeleton.anchorOffset('wrist');
    state.mode = p.mode;
    state.targetRayValid = state.gripValid = state.palmValid = true;
    for (const location of [state.targetRay, state.grip, state.palm])
      location.set([p.x, p.y, p.z, 0, 0, 0, 1]);
    for (const [i, name] of names.entries()) {
      const xyz = skeleton.anchorOffset(name);
      state.joints.set([p.x + xyz[0] - wrist[0], p.y + xyz[1] - wrist[1],
        p.z + xyz[2] - wrist[2], 0, 0, 0, 1, name === 'wrist' ? .016 : .007], i * 8);
      state.jointValid[i] = +!p.missing.includes(name);
    }
  }
  const probe = window.questProbe = { session: null, frames: 0, sessions: 0, pose, device, intervals: [], hints: [] };
  const draw = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (...args) {
    if (probe.session && /Händ|Lenkrad|öffnen/.test(args[0]) && !probe.hints.includes(args[0])) probe.hints.push(args[0]);
    if (probe.session && this.canvas.width === 1024 && this.fillStyle === '#162025')
      probe.selectedLabel = args[0];
    return draw.apply(this, args);
  };
  for (const side of sides) pose(side);
  probe.controllers = enabled => {
    for (const side of sides) {
      const state = host.get(side);
      state.buttonValues.fill(0);
      state.buttonPressed.fill(0);
      state.buttonTouched.fill(0);
      state.axes.fill(0);
      pose(side, { mode:enabled ? IWER.XRHostInputMode.Controller : IWER.XRHostInputMode.Hand });
    }
  };
  probe.pedal = value => {
    const right = host.right;
    right.buttonValues[0] = value;
    right.buttonPressed[0] = +(value > .1);
    right.buttonTouched[0] = +(value > 0);
  };
  probe.controllerButton = (i, down) => {
    host.right.buttonValues[i] = host.right.buttonPressed[i] = host.right.buttonTouched[i] = +down;
  };
  probe.menuAxis = y => { host.left.axes[3] = y; };
  const request = navigator.xr.requestSession.bind(navigator.xr);
  navigator.xr.requestSession = async function (mode, options) {
    const session = await request(mode, options);
    if (mode !== 'immersive-vr') return session;
    probe.features = Array.from(session.enabledFeatures);
    probe.session = session;
    probe.sessions++;
    const ref = await session.requestReferenceSpace('local');
    const onFrame = (_, frame) => {
      const now = performance.now();
      if (probe.lastFrameAt) {
        if (probe.intervals.length >= 32) probe.intervals.shift();
        probe.intervals.push(Math.round(now - probe.lastFrameAt));
      }
      probe.lastFrameAt = now;
      probe.frames++;
      if (!probe.renderer && session.renderState.baseLayer) {
        const canvas = device.canvasContainer.querySelector('canvas');
        const gl = canvas?.getContext('webgl2');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        if (ext) probe.renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      }
      probe.sources = Array.from(session.inputSources, source => ({
        side: source.handedness, model: source.profiles[0], joints: source.hand?.size || 0,
      }));
      const right = Array.from(session.inputSources).find(source => source.handedness === 'right' && source.hand);
      if (right) {
        const tip = frame.getJointPose(right.hand.get('index-finger-tip'), ref);
        const thumb = frame.getJointPose(right.hand.get('thumb-tip'), ref);
        probe.rightGap = tip && thumb ? Math.hypot(...['x','y','z'].map(
          key => tip.transform.position[key] - thumb.transform.position[key])) : null;
      }
      if (probe.blip === 'begin') {
        probe.blipAt = performance.now();
        pose('right', { missing: ['index-finger-tip'] });
        probe.blip = 'missing';
      } else if (probe.blip === 'missing' && probe.rightGap === null) {
        pose('right', { missing: [] });
        probe.blip = 'restoring';
      } else if (probe.blip === 'restoring' && probe.rightGap !== null) {
        probe.blipMs = performance.now() - probe.blipAt;
        probe.blip = 'done';
      }
      session.requestAnimationFrame(onFrame);
    };
    session.requestAnimationFrame(onFrame);
    session.addEventListener('end', () => { probe.session = null; }, { once:true });
    return session;
  };

  // Observe actual game traffic, without changing messages or invoking game code.
  const Native = WebSocket;
  const wire = window.handWire = { closes: [], maxGas: 0, menuRespawns: 0 };
  window.WebSocket = class extends Native {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', e => {
        const m = JSON.parse(e.data);
        if (m.type === 'joined') Object.assign(wire, { id:m.id, ruleset:m.ruleset });
      });
      this.addEventListener('close', e => wire.closes.push([e.code, e.reason]));
    }
    send(packet) {
      const msg = JSON.parse(packet);
      if (msg.type === 'input') {
        wire.input = msg.input;
        wire.maxGas = Math.max(wire.maxGas, msg.input.gas);
        if (msg.input.respawn) wire.menuRespawns++;
      }
      return super.send(packet);
    }
  };
})();
