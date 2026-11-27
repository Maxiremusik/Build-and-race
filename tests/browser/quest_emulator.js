// Test fixture only. The preceding IWER 2.8.0 browser bundle provides this API.
const deviceConfig = window.questControllerOnly
  ? { ...IWER.metaQuest3, supportedFeatures: IWER.metaQuest3.supportedFeatures.filter(feature => feature !== 'hand-tracking') }
  : IWER.metaQuest3;
const device = new IWER.XRDevice(deviceConfig, { stereoEnabled: true });
device.installRuntime({ forceInstall: true });
device.stereoEnabled = true;
device.position.set(0, 1.72, 0);
device.controllers.left.connected = true;
device.controllers.right.connected = true;
const probe = window.questProbe = { device, sessions: 0, ended: 0, frames: 0, eyes: new Map() };
const requestSession = navigator.xr.requestSession.bind(navigator.xr);
navigator.xr.requestSession = async function (mode, options) {
  if (mode === 'immersive-vr') probe.optionalFeatures = Array.from(options?.optionalFeatures || []);
  if (probe.rejectNext) {
    probe.rejectNext = false;
    throw new DOMException('Test: headset permission declined', 'NotAllowedError');
  }
  const session = await requestSession(mode, options);
  if (mode === 'immersive-vr') {
    probe.session = session;
    probe.sessions++;
    probe.eyes.clear();
    const frame = () => {
      probe.frames++;
      session.requestAnimationFrame(frame);
    };
    session.requestAnimationFrame(frame);
    session.addEventListener('end', () => { probe.session = null; probe.ended++; }, { once:true });
  }
  return session;
};

// Observe the actual per-eye view matrices submitted to WebGL, independently
// of the game's camera code. No render/input/game methods are replaced.
const locations = new WeakSet();
const viewports = new WeakMap();
const webgl = WebGL2RenderingContext.prototype;
const getLocation = webgl.getUniformLocation;
const setMatrix = webgl.uniformMatrix4fv;
const setViewport = webgl.viewport;
webgl.getUniformLocation = function (program, name) {
  const location = getLocation.call(this, program, name);
  if (name === 'viewMatrix' && location) locations.add(location);
  return location;
};
webgl.viewport = function (x, y, w, h) {
  if (probe.session) viewports.set(this, [x, w]);
  return setViewport.call(this,x,y,w,h);
};
webgl.uniformMatrix4fv = function (location, transpose, matrix, ...rest) {
  if (probe.session && locations.has(location)) {
    const viewport = viewports.get(this);
    if (viewport && viewport[1] > 10) {
      const [x, w] = viewport;
      probe.eyes.set(x, { x, w, matrix: Array.from(matrix).slice(0,16), frame: probe.frames });
    }
  }
  return setMatrix.call(this, location, transpose, matrix, ...rest);
};
probe.stereoPose = () => {
  // Shadows and non-XR passes can briefly bind a full-width viewport.
  const right = Array.from(probe.eyes.values()).find(v => v.x > 0 && Math.abs(v.x-v.w) < 3);
  const left = probe.eyes.get(0);
  if (!left || !right || Math.abs(left.w-right.w) >= 3) return null;
  return [left,right].map(({matrix:m, frame}) => ({
    pos: [0,1,2].map(c => -(m[c*4]*m[12] + m[c*4+1]*m[13] + m[c*4+2]*m[14])),
    forward: [-m[2],-m[6],-m[10]], frame
  }));
};
probe.button = (side, name, value) => device.controllers[side].updateButtonValue(name, value);
probe.stick = (x,y) => device.controllers.left.updateAxes('thumbstick', x, y);
probe.head = (x,height,z,yaw) => {
  device.position.set(x,height,z);
  device.quaternion.set(0, Math.sin(yaw/2), 0, Math.cos(yaw/2));
};

// IWER 2.8.0 sets emulatedPosition=true for every position. Keep that behaviour
// for ordinary input and verify the fallback. A network test then changes only
// the reported tracking quality of the two grips, to exercise the tracked 6DoF
// path with IWER's actual controller transforms. This is a synthetic flag.
const getPose = XRFrame.prototype.getPose;
XRFrame.prototype.getPose = function (space, base) {
  const pose = getPose.call(this,space,base);
  if (pose && this.session.inputSources.some(source=>source.gripSpace===space)) {
    probe.originalGripEmulation = pose.emulatedPosition;
    if (probe.reportTrackedGrips) Object.defineProperty(pose,'emulatedPosition',{value:false});
  }
  return pose;
};
