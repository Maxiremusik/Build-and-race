import { tr } from './i18n.js';
// WebGL2 is the rendering boundary. Simulation and editing rules never depend on this file.
import * as T from 'three';
import { CELL, LEVEL, STEP, landscapeSurface, sampleSurface, sampleSupport, wheelFootprint } from '../shared/physics.js';
import { getCourse } from '../shared/courses.js';
import { GRID_LIMIT, TILE_DEFS } from '../shared/tiles.js';
import { air, airUniforms, ensurePlaceholders, resetShared } from './graphics/atmosphere.js';
import { Progress, TextureStore } from './graphics/assets.js';
import { carShadow } from './graphics/finishes.js';
import { Palette, litMeshes, removeBatch } from './graphics/primitives.js';
import { makeCar, animateCar, detailCar, showCockpit, syncWheelInstances } from './graphics/cars.js';
import { makeFarCar, updateFarCarLights } from './graphics/car-lod.js';
import { FirstFrame } from './graphics/first-frame.js';
import { FrameChain } from './graphics/frame-chain.js';
import { SkyProbe } from './graphics/sky-probe.js';
import { SunShadow } from './graphics/sun-shadow.js';
import { studioLight } from './graphics/studio.js';
import { Rain, makeSpray } from './graphics/rain.js';
import { RoadReflection, includeShore } from './graphics/road-reflection.js';
import { LAMP_MOUNTS, brakeLightsOn, makeLampHalos, makeViewerHeadlight } from './graphics/car-lights.js';
import { WORLDS, makeScenery } from './graphics/scenery.js';
import { makeGarage } from './graphics/garage.js';
import { buildCourse, marks, syncObstacles } from './graphics/course.js';
import { weatherAt } from './graphics/weather.js';
import { DayNightCycle } from './graphics/day-night.js';
import { buildLandmarks, courseSkyStyle } from './graphics/landmarks.js';
import { courseWorld } from './graphics/worlds/index.js';
import { courseLook } from './graphics/worlds/looks.js';
import { layerStack, releaseStacks } from './graphics/layers.js';
import { Lamplight } from './graphics/lamplight.js';
import { placeShelter, tunnelRuns } from './graphics/shelter.js';
import { TyreMarks } from './graphics/tyre-marks.js';
import { landingTravel, MotionEffects } from './graphics/motion.js';
import { DriverSeat } from './graphics/xr-seat.js';
import { XRGloves } from './graphics/xr-gloves.js';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const f = (value, otherwise) => (Number.isFinite(value) ? value : otherwise);
const showShadow = (spec) => !spec.ghost && spec.grounded !== false && (spec.wheelMask ?? 15) === 15;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
function grid() {
  const size = (GRID_LIMIT * 2 + 1) * CELL;
  const geo = new T.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      ...airUniforms(),
      line: { value: new T.Color('#d9fff4') },
      ground: { value: new T.Color('#102f41') },
      cell: { value: CELL },
    },
    vertexShader: `varying vec2 vGrid;uniform float cell;void main(){vGrid=position.xz/cell;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vGrid;uniform vec3 line,ground;
    #define PLAIN_COLOUR
    #include <fog_pars_fragment>
    void main(){
    vec2 uv=abs(fract(vGrid)-.5)/max(fwidth(vGrid),vec2(.0001));
    float edge=1.-smoothstep(.30,1.45,min(uv.x,uv.y));
    gl_FragColor=vec4(mix(ground,line,edge),mix(.16,.65,edge));
    #include <colorspace_fragment>
    }`,
  });
  const g = new T.Mesh(geo, material);
  g.userData.ownsGeo = true;
  g.userData.ownsMat = true;
  return g;
}
export { isWarm, warmCourse } from './graphics/course-files.js';

// Standalone headsets run on phone hardware, whatever pointer they report.
export const portable = () => matchMedia('(pointer:coarse)').matches || /OculusBrowser|PicoBrowser/i.test(navigator.userAgent);

let withoutGpu;
// Without hardware acceleration the processor draws every pixel and builds each
// shader for up to a second. Auto starts there with the light version, instead
// of dropping to it in the middle of the first race.
export function startQuality(quality = 'auto') {
  if (quality !== 'auto' || portable()) return quality;
  if (withoutGpu === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2');
    let driver = gl?.getParameter(gl.RENDERER) ?? '';
    // Chromium and Safari name the driver only through the extension.
    if (/^WebKit/.test(driver)) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      if (info) driver = gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    }
    withoutGpu = /swiftshader|llvmpipe|softpipe|basic render/i.test(driver);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return withoutGpu ? 'low' : quality;
}

export class WorldView {
  constructor(container, { theme = 'coast', quality = 'auto', weather = 'dynamic' } = {}) {
    this.container = container;
    const canvas = document.createElement('canvas');
    // Auto starts below native resolution on touch. Keep thin rails and
    // silhouettes multisampled there too. Low remains the low-memory option.
    const antialias = quality !== 'low' || !matchMedia('(pointer:coarse)').matches;
    const context = canvas.getContext('webgl2', {
      alpha: false,
      antialias,
      powerPreference: 'high-performance',
    });
    if (!context)
      throw Error(
        tr('WebGL 2 ist auf diesem Gerät oder in diesem Browser nicht verfügbar. Bitte die Grafikbeschleunigung aktivieren.'),
      );
    this.renderer = new T.WebGLRenderer({
      canvas,
      context,
      antialias,
      alpha: false,
    });
    canvas.style.cssText =
      'display:block;width:100%;height:100%;touch-action:var(--garage-touch,none);user-select:none;-webkit-user-select:none';
    canvas.setAttribute('aria-label', tr('Dreidimensionale Spielansicht'));
    container.append(canvas);
    // Every shader ends in the shared film curve, which writes display colours.
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    // Every browser with WebGL 2 on current hardware offers this extension.
    this.hdr = !!context.getExtension('EXT_color_buffer_float') || !!context.getExtension('EXT_color_buffer_half_float');
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(52, 1, 0.12, 2600);
    this.xrMount = new DriverSeat();
    this.xrOrigin = this.xrMount.origin;
    this.xrHead = this.xrMount.head;
    this.xrCamera = this.xrMount.camera;
    this.xrHandWheelAngle = null;
    this.xrHandSources = null;
    this.xrGloves = null;
    this.xrMount.visible = false;
    this.scene.add(this.xrMount);
    this.eyeWorld = V();
    this.onXRSpaceReset = () => this.recenterXR();
    this.onXREnd = () => this.restoreFlatView();
    this.renderer.info.autoReset = false;
    this.downloads = new Progress();
    this.p = new Palette(new TextureStore(this.renderer, portable() || quality === 'low'));
    this.sun = new T.DirectionalLight(0xffffff, 2.4);
    this.sun.position.set(-40, 77, 24);
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.enabled = true;
    this.scene.add(this.sun, this.sun.target);
    this.lamplight = new Lamplight();
    this.sunShadow = new SunShadow(this.sun, this.scene);
    this.forward = V();
    this.weatherTime = this.completeFrames = 0;
    this.grid = grid();
    this.scene.add(this.grid);
    this.cars = new Map();
    this.viewerHeadlights = [makeViewerHeadlight(), makeViewerHeadlight()];
    this.tiles = [];
    this.selection = new Set();
    this.orbitState = {
      x: 0,
      y: 0,
      z: 36,
      radius: 100,
      angle: 2.36,
      elevation: 0.94,
      top: false,
    };
    this.garageAngle = 0.71;
    this.garageElevation = 0.27;
    this.garageRadius = 7.2;
    this.mode = 'editor';
    this.target = '';
    this.cameraStyle = 0;
    this.driverRig = null;
    this.obscuredCars = new Set();
    this.driverPitch = 0;
    this.driverRoll = 0;
    this.resetChase = true;
    this.chaseYaw = 0;
    this.chaseHeight = 0;
    this.boomFraction = 1;
    this.chaseRespawns = -1;
    this.ray = new T.Raycaster();
    this.ndc = new T.Vector2();
    this.groundPlane = new T.Plane(V(0, 1, 0));
    this.planePoint = V();
    this.tmp = V();
    this.aim = V();
    this.desired = V();
    this.level = 0;
    this.firstTrack = true;
    this.lastObstaclesTick = -Infinity;
    this.setTheme(theme);
    this.setWeather(weather);
    this.setQuality(quality);
    this.setLevel(0);
    this.linked = new WeakSet();
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(container);
    this.setMode('editor');
    this.fit();
    this.editorCamera();
  }
  setTheme(theme, rebuildCurrentTrack = true) {
    theme = WORLDS[theme] ? theme : 'coast';
    if (this.theme === theme) return;
    this.theme = theme;
    const t = WORLDS[theme];
    removeBatch(this.scenery?.group);
    this.scenery = makeScenery(this.p, theme);
    if (this.probe) this.probe.setSky(this.scenery.dome);
    else this.probe = new SkyProbe(this.renderer, this.scenery.dome);
    this.scene.add(this.scenery.group);
    this.scenery.group.visible = this.mode !== 'garage';
    this.scene.fog = new T.FogExp2(t.fog, theme === 'neon' ? 0.002 : 0.00165);
    this.scene.background = new T.Color(t.horizon);
    this.skyCycle = new DayNightCycle(theme, t);
    if (this.course && rebuildCurrentTrack) this.setTrack(this.tiles);
  }
  setWeather(mode = 'dynamic') {
    this.weatherMode = mode;
    this.conditions = weatherAt(mode, this.theme, this.weatherTime);
  }
  setQuality(quality = 'auto') {
    this.quality = ['auto', 'low', 'medium', 'high'].includes(quality)
      ? quality
      : 'auto';
    const touch = portable();
    const caps = {
      low: 0.75,
      medium: 1.15,
      high: touch ? 1.6 : 1.9,
      auto: touch ? 1.1 : 1.45,
    };
    this.cap = caps[this.quality];
    this.autoDetail = touch ? 'low' : 'medium';
    this.detail = this.quality === 'auto' ? this.autoDetail : this.quality;
    // Start at the low resolution on touch. Raise the scale only with
    // sustained headroom, keeping the automatic ceiling on faster devices.
    const initial = touch && this.quality === 'auto' ? caps.low : this.cap;
    this.drawScale = Math.min(devicePixelRatio || 1, initial);
    this.comfortScale = Infinity;
    this.updateCarLOD();
    this.fpsSum = 0;
    this.fpsCount = 0;
    this.fit();
  }
  updateShadows(detail, viewer) {
    this.shadowSize = detail === 'high' ? 2048 : detail === 'medium' ? 1536 : 0;
    if (viewer) this.forward.set(Math.sin(viewer.car.rotation.y), 0, Math.cos(viewer.car.rotation.y));
    // Auto comes back from its low detail during the drive, so it keeps the maps.
    this.sunShadow.update(this.shadowSize, viewer?.car.position, this.forward, this.quality !== 'low');
  }
  updateCarLOD() {
    const flatDistance = this.detail === 'low' ? 25 : 55;
    this.carDetailDistance = Math.min(flatDistance, this.xrDetailDistance ?? Infinity);
    for (const { car } of this.cars.values()) car.levels[1].distance = this.carDetailDistance;
  }
  fit() {
    if (this.xrSession || this.renderer.xr.isPresenting) return;
    // The viewport can collapse briefly while switching to fullscreen.
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    const { domElement } = this.renderer, { width: before, height: tall } = domElement;
    this.renderer.setDrawingBufferSize(width, height, this.drawScale || 1);
    // A new size clears the canvas, so there is no last picture left to hold.
    if (domElement.width !== before || domElement.height !== tall) this.held = 0;
    this.needsRedraw = true;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
  setTrack(tiles, mapId = null) {
    this.tyreMarks?.clear();
    this.motion?.clear();
    this.tiles = Array.isArray(tiles) ? tiles : [];
    removeBatch(this.course?.group);
    this.p.lamps.length = 0;
    this.completeFrames = 0;
    // Materials pick their photographed layers from the stack of this course.
    const known = getCourse(mapId);
    this.p.stack = layerStack(this.p, this.theme, known?.theme === this.theme ? mapId : null);
    this.surroundings = courseWorld(this.p, this.tiles, this.theme, mapId);
    const officialId = this.surroundings ? mapId : null;
    this.scenery.showLand(officialId);
    this.scenery.showBackdrop(!this.surroundings);
    if (this.scenery.water) {
      const water = this.scenery.water.material.uniforms;
      water.coastalCourse.value = +!!this.surroundings;
      this.scenery.water.userData.settle(this.tiles, this.theme, this.surroundings?.shores ?? this.scenery.shores, courseLook(this.theme, officialId).sea);
      if (this.surroundings) includeShore(this);
    }
    this.course = buildCourse(this.p, this.tiles, this.theme, { official: !!this.surroundings });
    this.shelters = null;
    if (this.surroundings) this.course.group.add(this.surroundings.group);
    const landmarks = buildLandmarks(this.p, this.tiles, officialId, this.theme);
    if (landmarks) this.course.group.add(landmarks);
    this.lamplight.bake(this.p.lamps, this.tiles, this.shelters = tunnelRuns(this.tiles), this.theme, this.p.store?.light);
    litMeshes(this.course.group);
    // The deck has no underside, its top keeps the sun off the water below.
    this.course.surface.material.shadowSide = T.DoubleSide;
    releaseStacks(this.p, this.p.stack);
    this.skyCycle.setPalette(courseSkyStyle(WORLDS[this.theme], officialId));
    this.scene.add(this.course.group);
    this.course.group.visible = this.mode !== 'garage';
    this.lastObstaclesTick = -Infinity;
    if (this.previewTile) {
      this.previewKey = null;
      this.setPreview(this.previewTile, this.valid);
    } else this.updateMarks();
    if (this.firstTrack && this.tiles.length) {
      const xs = this.tiles.map((t) => t.x * CELL),
        zs = this.tiles.map((t) => t.z * CELL);
      const xMin = Math.min(...xs),
        zMin = Math.min(...zs),
        xMax = Math.max(...xs),
        zMax = Math.max(...zs);
      Object.assign(this.orbitState, {
        x: (xMin + xMax) / 2,
        z: (zMin + zMax) / 2,
        radius: clamp(Math.max(xMax - xMin, zMax - zMin) * 1.04 + 22, 36, 410),
      });
      this.firstTrack = false;
    }
  }
  setMode(mode) {
    this.leaveCockpit();
    this.tyreMarks?.clear();
    this.motion?.clear();
    this.gridRemaining = this.finishElapsed = this.speedZoom = 0;
    if (mode === 'drive' && !this.tyreMarks) {
      this.tyreMarks = new TyreMarks();
      this.scene.add(this.tyreMarks.mesh);
    }
    this.mode = mode;
    this.held = 0;
    this.resetChase = true;
    this.scenery.group.visible = mode !== 'garage';
    if (this.course) this.course.group.visible = mode !== 'garage';
    this.grid.visible = mode === 'editor';
    if (this.markGroup) this.markGroup.visible = mode === 'editor';
    if (this.preview) this.preview.group.visible = mode === 'editor';
    if (mode === 'garage' && !this.garage) {
      this.garage = makeGarage(this.p);
      this.scene.add(this.garage);
    }
    if (this.garage) this.garage.visible = mode === 'garage';
    for (const entry of this.cars.values()) {
      entry.suspension = null;
      entry.travel = 0;
      entry.car.visible = mode !== 'editor';
      entry.shadow.visible = entry.car.visible && showShadow(entry.spec);
    }
    if (mode === 'garage') {
      studioLight(this);
    }
    this.camera.fov = mode === 'editor' ? 46 : mode === 'garage' ? 38 : 61;
    this.camera.updateProjectionMatrix();
  }
  setCars(cars) {
    const keep = new Set();
    for (const spec of cars ?? []) {
      if (!Number.isFinite(spec.x) || !Number.isFinite(spec.z)) continue;
      const id = spec.id ?? 'local',
        signature = [spec.model, spec.color, spec.ghost].join('/');
      keep.add(id);
      let entry = this.cars.get(id);
      if (entry?.signature !== signature) {
        this.tyreMarks?.forget(id);
        if (entry) {
          removeBatch(entry.car);
          entry.shadow.removeFromParent();
        }
        const car = new T.LOD();
        const rig = makeCar(this.p, spec.model, spec.color, !!spec.ghost);
        car.addLevel(rig, 0);
        car.addLevel(
          makeFarCar(this.p, rig, !!spec.ghost),
          this.carDetailDistance,
          0.1,
        );
        if (!spec.ghost) litMeshes(car);
        this.scene.add(car);
        const shadow = new T.Mesh(this.p.geometry('plane'), carShadow(this.p));
        shadow.scale.set(3.35, 1, 5.25).multiplyScalar(rig.userData.model === 'kart' ? .72 : 1);
        shadow.renderOrder = 1;
        this.scene.add(shadow);
        const halo = spec.ghost ? null : makeLampHalos(this.p, rig.userData.model);
        if (halo) rig.userData.chassis.add(halo);
        entry = { car, shadow, halo, signature };
        this.cars.set(id, entry);
      }
      const c = entry.car;
      c.position.set(spec.x, f(spec.y, 0), spec.z);
      c.rotation.set(f(spec.pitch, 0), f(spec.yaw, 0), f(spec.roll, 0), 'YXZ');
      animateCar(c.levels[0].object, spec);
      updateFarCarLights(c.levels[1].object, spec);
      c.visible = this.mode !== 'editor';
      entry.spec = spec;
      if (entry.halo) entry.halo.material.uniforms.braking.value = brakeLightsOn(spec);
      entry.shadow.visible = c.visible && showShadow(spec);
      entry.shadow.position.set(spec.x, f(spec.y, 0) + 0.045, spec.z);
      entry.shadow.rotation.set(c.rotation.x, c.rotation.y, 0, 'YXZ');
    }
    for (const [id, e] of this.cars)
      if (!keep.has(id)) {
        this.tyreMarks?.forget(id);
        removeBatch(e.car);
        e.shadow.removeFromParent();
        this.cars.delete(id);
      }
  }
  setTarget(id) {
    if (id !== this.target) this.resetChase = true;
    this.target = id;
  }
  setGarage(model, color, cockpit = false) {
    if (this.mode !== 'garage') this.setMode('garage');
    this.setCars([
      { id: 'display', x: 0, y: 0.015, z: 0, yaw: 0.04, model, color },
    ]);
    this.setTarget('display');
    if (cockpit && !this.garageCockpit) {
      this.garageLookYaw = 0;
      this.garageLookPitch = -0.15;
    } else if (!cockpit && this.garageCockpit) {
      this.leaveCockpit();
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
    }
    this.garageCockpit = cockpit;
  }
  setEffects(reduced, shake) {
    this.reduced = !!reduced;
    this.shake = !!shake;
  }
  async beginXR(session, { comfort = true, quality = 'balanced' } = {}) {
    if (this.disposed || this.xrSession) throw Error(tr('VR-Ansicht ist bereits geöffnet oder beendet.'));
    const manager = this.renderer.xr;
    this.xrSession = session;
    this.xrDetailDistance = quality === 'quality' ? 45 : quality === 'performance' ? 16 : 28;
    this.updateCarLOD();
    this.setXRComfort(comfort);
    this.recenterXR();
    this.resetChase = true;
    this.xrMount.visible = true;
    this.xrMount.position.copy(this.camera.position);
    this.xrMount.quaternion.copy(this.camera.quaternion);
    manager.addEventListener('sessionend', this.onXREnd);
    manager.enabled = true;
    manager.setReferenceSpaceType('local');
    manager.setFramebufferScaleFactor(quality === 'quality' ? 1 : quality === 'performance' ? 0.72 : 0.85);
    manager.setFoveation(quality === 'quality' ? 0.35 : quality === 'performance' ? 0.85 : 0.65);
    try {
      await manager.setSession(session);
      if (this.disposed || this.xrSession !== session)
        throw Error(tr('Die VR-Sitzung wurde beendet.'));
      this.xrSpace = manager.getReferenceSpace();
      this.xrSpace.addEventListener('reset', this.onXRSpaceReset);
      if (session.supportedFrameRates?.includes(72) && session.updateTargetFrameRate) {
        // Runtime scheduling remains authoritative when the device declines the hint.
        try { await session.updateTargetFrameRate(72); } catch {}
      }
    } catch (err) {
      if (manager.getSession() === session) {
        try { await session.end(); } catch {}
      }
      if (this.xrSession === session) this.restoreFlatView();
      throw err;
    }
  }
  recenterXR() {
    this.xrMount.needsCentre = true;
  }
  setXRComfort(enabled) {
    this.xrMount.comfort = enabled !== false;
  }
  restoreFlatView() {
    this.renderer.xr.removeEventListener('sessionend', this.onXREnd);
    this.xrSpace?.removeEventListener('reset', this.onXRSpaceReset);
    this.xrSpace = null;
    this.xrSession = null;
    this.xrDetailDistance = null;
    this.updateCarLOD();
    // Layers can use a Three-owned multisample target in addition to the
    // runtime's swapchain. Release it after Three has unbound the XR layers.
    this.xrTarget?.dispose();
    this.xrTarget = null;
    this.xrMount.visible = false;
    this.renderer.xr.enabled = false;
    this.xrHandWheelAngle = null;
    this.xrHandSources = null;
    this.xrGloves?.dispose();
    this.xrGloves = null;
    this.leaveCockpit();
    this.resetChase = true;
    if (!this.disposed) this.fit();
  }
  cycleCamera() {
    this.cameraStyle = [2, 0, 1][this.cameraStyle];
    this.resetChase = true;
    return [tr('Verfolgerkamera'), tr('Weite Verfolgerkamera'), tr('Fahrersicht')][this.cameraStyle];
  }
  getCameraState() {
    return { ...this.orbitState };
  }
  restoreCameraState(state) {
    if (!state) return;
    const o = this.orbitState;
    o.x = clamp(f(state.x, o.x), -315, 315);
    o.y = clamp(f(state.y, o.y), 0, 32);
    o.z = clamp(f(state.z, o.z), -315, 315);
    o.radius = clamp(f(state.radius, o.radius), 12, 590);
    o.elevation = clamp(f(state.elevation, o.elevation), 0.19, 1.53);
    o.angle = f(state.angle, o.angle);
    o.top = !!state.top;
  }
  setTop(value) {
    this.orbitState.top = !!value;
  }
  resetReplayCamera() {
    this.replayOrbit = { angle: 0, elevation: 0.32, radius: 7.2 };
    this.resetChase = true;
  }
  orbit(dx, dy) {
    if (this.replayOrbit) {
      this.replayOrbit.angle -= dx * 0.008;
      this.replayOrbit.elevation = clamp(this.replayOrbit.elevation + dy * 0.006, 0.08, 1.35);
      return;
    }
    if (this.mode === 'garage') {
      if (this.garageCockpit) {
        this.garageLookYaw = clamp(this.garageLookYaw + dx * 0.006, -1.5, 1.5);
        this.garageLookPitch = clamp(this.garageLookPitch + dy * 0.006, -0.6, 0.45);
        return;
      }
      this.garageAngle -= dx * 0.009;
      this.garageElevation = clamp(
        this.garageElevation + dy * 0.006,
        0.04,
        1.25,
      );
      return;
    }
    const s = this.orbitState;
    s.angle -= dx * 0.007;
    if (Math.abs(dy) > 0) {
      s.top = false;
      s.elevation = clamp(s.elevation + dy * 0.007, 0.19, 1.53);
    }
  }
  pan(dx, dy) {
    const o = this.orbitState,
      scale = (o.radius * 0.96) / Math.max(1, this.container.clientHeight);
    const a = o.top ? 0 : o.angle,
      co = Math.cos(a),
      si = Math.sin(a),
      slope = o.top ? 1 : 1 / Math.max(0.42, Math.sin(o.elevation));
    o.x = clamp(o.x - scale * (dx * co + dy * si * slope), -315, 315);
    o.z = clamp(o.z - scale * (-dx * si + dy * co * slope), -315, 315);
  }
  zoom(factor) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    if (this.replayOrbit)
      this.replayOrbit.radius = clamp(this.replayOrbit.radius * factor, 3.4, 14);
    else if (this.mode === 'garage')
      this.garageRadius = clamp(this.garageRadius * factor, 4.3, 13);
    else
      this.orbitState.radius = clamp(this.orbitState.radius * factor, 12, 590);
  }
  setLevel(level) {
    this.level = clamp(f(level, 0), 0, 8);
    this.grid.position.y = this.level * LEVEL + 0.055;
  }
  setProtected(value) {
    if (this.protected === !!value) return;
    this.protected = !!value;
    this.updateMarks();
  }
  setSelection(ids) {
    const next = new Set(ids ?? []);
    if (
      this.selection.size === next.size &&
      [...next].every((id) => this.selection.has(id))
    )
      return;
    this.selection = next;
    this.updateMarks();
  }
  setPreview(tile, valid = true) {
    const key = tile
      ? [tile.type, tile.x, tile.z, tile.h, tile.rot, !!valid].join('.')
      : '';
    if (this.previewKey === key) return;
    this.previewKey = key;
    removeBatch(this.preview?.group);
    this.preview = null;
    this.previewTile = tile;
    this.valid = valid;
    if (tile && TILE_DEFS[tile.type]) {
      this.preview = buildCourse(this.p, [tile], this.theme, {
        preview: true,
        neighbours: this.tiles,
        valid,
      });
      this.scene.add(this.preview.group);
      this.preview.group.position.y = 0.048;
      this.preview.group.visible = this.mode === 'editor';
    }
    this.updateMarks();
  }
  updateMarks() {
    removeBatch(this.markGroup);
    this.markGroup = marks(
      this.p,
      this.tiles,
      this.selection,
      this.protected,
      this.previewTile,
      this.valid,
    );
    this.scene.add(this.markGroup);
    this.markGroup.visible = this.mode === 'editor';
  }
  pick(clientX, clientY, level = 0) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(
      ((clientX - r.left) / r.width) * 2 - 1,
      1 - ((clientY - r.top) / r.height) * 2,
    );
    this.camera.updateMatrixWorld(true);
    this.ray.setFromCamera(this.ndc, this.camera);
    this.groundPlane.constant = -level * LEVEL;
    if (!this.ray.ray.intersectPlane(this.groundPlane, this.planePoint))
      return null;
    const x = Math.round(this.planePoint.x / CELL),
      z = Math.round(this.planePoint.z / CELL);
    const hit = this.course?.surface.geometry.attributes.position.count
      ? this.ray.intersectObject(this.course.surface, false)[0]
      : null;
    return { x, z, id: hit ? this.course.triangleIds[hit.faceIndex] : null };
  }
  editorCamera() {
    const o = this.orbitState,
      top = o.top,
      el = top ? Math.PI / 2 - 0.0001 : o.elevation,
      angle = top ? 0 : o.angle;
    this.aim.set(o.x, o.y + this.level * LEVEL, o.z);
    this.camera.position
      .set(
        o.radius * Math.cos(el) * Math.sin(angle),
        o.radius * Math.sin(el),
        o.radius * Math.cos(el) * Math.cos(angle),
      )
      .add(this.aim);
    this.camera.lookAt(this.aim);
  }
  leaveCockpit() {
    if (!this.driverRig) return;
    showCockpit(this.driverRig, this.p, false);
    this.driverRig = null;
    for (const entry of this.obscuredCars) entry.car.visible = true;
    this.obscuredCars.clear();
    this.camera.up.set(0, 1, 0);
    this.camera.fov = 61;
    this.camera.near = 0.12;
    this.camera.updateProjectionMatrix();
    this.resetChase = true;
  }
  driverCamera(entry, dt, tick, world) {
    const { car, spec } = entry;
    const rig = car.levels[0].object;
    if (this.driverRig !== rig) {
      this.leaveCockpit();
      this.resetChase = true;
      this.driverRig = rig;
      showCockpit(rig, this.p, true);
      animateCar(rig, spec);
      this.camera.fov = 67;
      this.camera.near = 0.065;
      this.camera.updateProjectionMatrix();
    }
    const reset = this.resetChase || (spec.respawns ?? 0) !== this.chaseRespawns;
    this.resetChase = false;
    this.chaseRespawns = spec.respawns ?? 0;
    const eye = this.camera.position.copy(rig.userData.driverEye);
    if (this.shake && !this.reduced) eye.y += entry.travel || 0;
    car.localToWorld(eye);
    const yaw = car.rotation.y, sx = Math.sin(yaw), sz = Math.cos(yaw);
    let pitch = car.rotation.x * 0.84;
    if (world?.grid) {
      if (spec.grounded !== false) {
        // Look a little way down the continuous road. A higher bridge above
        // the car or an opening after a jump must not redirect the driver's gaze.
        const distance = 5;
        const road = sampleSupport(world, car.position.x + sx * distance,
          car.position.z + sz * distance, car.position.y + 2.1, tick);
        if (road && Math.abs(road.y - car.position.y) < 2.1)
          pitch += (-Math.atan2(road.y - car.position.y, distance) - pitch) * 0.28;
      }
      const deck = sampleSupport(world, eye.x, eye.z, Math.max(eye.y, car.position.y + 0.3), tick);
      if (deck) eye.y = Math.max(eye.y, deck.y + 0.2);
    }
    pitch = clamp(pitch + 0.05, -0.48, 0.49);
    const roll = clamp(car.rotation.z * (this.reduced ? 0.16 : 0.43), -0.23, 0.23);
    const follow = reset ? 1 : -Math.expm1(-dt * 12);
    this.driverPitch += (pitch - this.driverPitch) * follow;
    this.driverRoll += (roll - this.driverRoll) * follow;
    // Yaw is direct, but the driver's gaze stabilizes the horizon on landings.
    const sinRoll = Math.sin(this.driverRoll);
    this.camera.up.set(-sz * sinRoll, Math.cos(this.driverRoll), sx * sinRoll);
    this.aim.set(sx, -Math.tan(this.driverPitch), sz).add(eye);
    this.camera.lookAt(this.aim);

    this.hideOverlappingCars(entry, eye, this.camera.near);
  }
  hideOverlappingCars(entry, eye, clearance) {
    // With non-colliding opponents/ghosts the camera can be inside another
    // body. Hide only those enclosing the eye and restore them immediately.
    for (const other of this.obscuredCars) other.car.visible = true;
    this.obscuredCars.clear();
    for (const other of this.cars.values()) {
      if (other === entry || other.car.position.distanceToSquared(eye) > 10) continue;
      const point = other.car.worldToLocal(this.tmp.copy(eye));
      const otherRig = other.car.levels[0].object;
      point.y -= otherRig.userData.chassis.position.y;
      if (otherRig.userData.chassisBounds.distanceToPoint(point) <= clearance) {
        other.car.visible = false;
        this.obscuredCars.add(other);
      }
    }
  }
  updateXRView(dt, frame) {
    const space = this.renderer.xr.getReferenceSpace();
    const pose = space && frame?.getViewerPose(space);
    if (!pose) return false;
    const entry = this.cars.get(this.target) ?? this.cars.values().next().value;
    if (entry && this.mode === 'drive') {
      const rig = entry.car.levels[0].object;
      if (this.driverRig !== rig) {
        this.leaveCockpit();
        this.driverRig = rig;
        showCockpit(rig, this.p, true);
        animateCar(rig, entry.spec);
      }
      const wheel = rig.userData.steeringWheel;
      if (wheel) wheel.rotation.z = Number.isFinite(this.xrHandWheelAngle)
        ? this.xrHandWheelAngle : -(entry.spec.steerAngle || 0) * 3.2;
      const respawns = entry.spec.respawns ?? 0;
      this.xrMount.follow(entry.car, rig.userData.driverEye, dt,
        this.resetChase || respawns !== this.chaseRespawns);
      this.resetChase = false;
      this.chaseRespawns = respawns;
    }
    this.xrMount.track(pose.transform);
    if (this.xrHandSources?.left || this.xrHandSources?.right)
      this.xrGloves ??= new XRGloves(this.xrOrigin);
    this.xrGloves?.update(frame, space, this.xrHandSources);
    this.eyeWorld.setFromMatrixPosition(this.xrHead.matrixWorld);
    if (entry) this.hideOverlappingCars(entry, this.eyeWorld, 0.085);
    return true;
  }
  speedFov(speed, dt, cockpit, reset) {
    const target = T.MathUtils.smoothstep(speed || 0, 16, 48);
    if (this.reduced || this.replayOrbit || this.gridRemaining > 0) this.speedZoom = 0;
    else if (reset) this.speedZoom = target;
    else this.speedZoom += (target - this.speedZoom) * -Math.expm1(-4.5 * dt);
    const fov = cockpit ? 67 + 6 * this.speedZoom : 61 + 12 * this.speedZoom;
    if (Math.abs(this.camera.fov - fov) > .001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
  driveCamera(dt, tick, world) {
    const e = this.cars.get(this.target) ?? this.cars.values().next().value;
    if (!e) {
      this.leaveCockpit();
      return;
    }
    // Sweep around the outside of the grid, settling into the selected
    // driving view while there is still half a second left on the clock.
    const intro = this.reduced ? 0 : T.MathUtils.smoothstep(this.gridRemaining, .55, 3);
    const c = e.spec;
    const reset = this.resetChase || (c.respawns ?? 0) !== this.chaseRespawns;
    if (this.cameraStyle === 2 && !intro) {
      this.driverCamera(e, dt, tick, world);
      this.speedFov(c.speed, dt, true, reset);
      return;
    }
    this.leaveCockpit();
    this.speedFov(c.speed, dt, false, reset);
    const yaw = f(c.yaw, 0);
    const far = this.cameraStyle === 1;
    const finish = this.reduced ? 0 : T.MathUtils.smoothstep(this.finishElapsed, 0, 2.1);
    const sweep = Math.max(intro, finish);
    if (reset) {
      this.chaseYaw = yaw;
      this.chaseHeight = c.y;
      this.boomFraction = 1;
    } else {
      const angle = yaw - this.chaseYaw;
      const follow = this.reduced || this.replayOrbit ? 14 : far ? 16 : 20;
      this.chaseYaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * -Math.expm1(-dt * follow);
      const lift = this.chaseHeight - c.y;
      this.chaseHeight = c.y + clamp(lift * Math.exp(-dt * 12), -0.45, 0.45);
    }
    this.resetChase = false;
    this.chaseRespawns = c.respawns ?? 0;
    const orbit = this.replayOrbit;
    const side = c.slot % 2 ? -1 : 1;
    const heading = this.chaseYaw + (orbit?.angle ?? side * (2.48 * intro - 2.05 * finish));
    const sx = Math.sin(heading), sz = Math.cos(heading);
    // Anchor the boom to the moving chassis. Damping the world-space eye made the
    // gap grow with speed and let the camera swing out behind a car braking into a turn.
    const gridDistance = clamp(5 / this.camera.aspect, 5.15, 11);
    const distance = orbit ? orbit.radius * Math.cos(orbit.elevation) :
      T.MathUtils.lerp(far ? 9.8 : 6.75, gridDistance, sweep);
    const eye = orbit ? 0.68 + orbit.radius * Math.sin(orbit.elevation) :
      T.MathUtils.lerp(far ? 5.65 : 3.03, 1.32, sweep) + Math.sin(intro * Math.PI) * 1.35;
    const ahead = orbit ? 0 : 6 * (1 - T.MathUtils.smoothstep(sweep, 0, .42));
    this.desired.set(c.x - sx * distance, this.chaseHeight + eye, c.z - sz * distance);
    this.aim.set(c.x + sx * ahead, this.chaseHeight + 0.68, c.z + sz * ahead);
    if (!this.reduced && this.shake) this.desired.y += (e.travel || 0) * 2.7;
    const shakeAge = tick - f(c.hitTick, -1000);
    if (!this.reduced && this.shake && shakeAge >= 0 && shakeAge < 15)
      this.desired.y += Math.sin(shakeAge * 2) * 0.1 * (1 - shakeAge / 15);
    // Shorten the boom when its line intersects a tunnel, gate or other solid track prop.
    {
      const origin = this.tmp.set(c.x, c.y + 1.2, c.z);
      const dir = V().subVectors(this.desired, origin);
      const length = dir.length();
      this.ray.set(origin, dir.normalize());
      this.ray.far = length;
      let nearest = length;
      for (const { tile, boxes } of this.course?.staticOccluders ?? []) {
        if (Math.abs(tile.x * CELL - c.x) > 25 || Math.abs(tile.z * CELL - c.z) > 25) continue;
        for (const box of boxes) {
          const hit = this.ray.ray.intersectBox(box, this.planePoint);
          if (hit) nearest = Math.min(nearest, origin.distanceTo(hit));
        }
      }
      for (const { tile, meshes } of this.course?.obstacles ?? []) {
        if (
          Math.abs(tile.x * CELL - c.x) > 25 ||
          Math.abs(tile.z * CELL - c.z) > 25
        )
          continue;
        if (['fan', 'jumpPad', 'hazard'].includes(tile.type)) continue;
        for (const mesh of meshes) {
          mesh.updateWorldMatrix(true, false);
          const hit = this.ray.intersectObject(mesh, false)[0];
          if (hit) nearest = Math.min(nearest, hit.distance);
        }
      }
      if (world?.grid)
        for (let d = 0.4; d < nearest; d += 0.35) {
          const x = origin.x + dir.x * d,
            y = origin.y + dir.y * d,
            z = origin.z + dir.z * d;
          const deck = sampleSupport(world, x, z, y + 0.42, tick);
          if (deck && y < deck.y + 0.08) {
            nearest = d;
            break;
          }
        }
      this.ray.far = Infinity;
      // Obstructions shorten the boom immediately. After a pillar or portal
      // passes, ease out along the cleared path instead of jumping backwards.
      const clearFraction = nearest < length ? Math.max(0.25, nearest - 0.28) / length : 1;
      this.boomFraction = orbit && dt === 0 ? clearFraction : Math.min(clearFraction,
        this.boomFraction + (clearFraction - this.boomFraction) * -Math.expm1(-dt * 6));
      this.desired.copy(origin).addScaledVector(dir, length * this.boomFraction);
    }
    this.camera.position.copy(this.desired);
    this.camera.lookAt(this.aim);
    // Keep the chassis at the same screen height as the lens widens.
    if (this.camera.fov > 61) {
      const angle = Math.atan2(eye - .7, distance) - Math.atan2(eye - .68, distance + ahead);
      const scale = Math.tan(this.camera.fov * Math.PI / 360) / Math.tan(61 * Math.PI / 360);
      this.camera.rotateX(Math.atan(Math.tan(angle) * scale) - angle);
    }
  }
  alignOverturnedCars(world) {
    if (!world?.terrain && !world?.sceneryGround) return;
    for (const { car, spec } of this.cars.values()) {
      if (!car.visible) continue;
      car.position.y = f(spec.y, 0);
      const upY = Math.cos(spec.roll || 0) * Math.cos(spec.pitch || 0);
      if (upY >= 0.72) continue;
      const centre = landscapeSurface(world, spec.x, spec.z);
      if (!centre || car.position.y > centre.y + 3.5) continue;
      const rig = car.levels[0].object;
      let lift = 0;
      for (const point of rig.userData.rolloverProfile) {
        this.tmp.copy(point);
        this.tmp.y += spec.spring || 0;
        this.tmp.applyQuaternion(car.quaternion).add(car.position);
        const floor = landscapeSurface(world, this.tmp.x, this.tmp.z);
        if (floor) lift = Math.max(lift, floor.y - this.tmp.y);
      }
      car.position.y += lift;
    }
  }
  alignTyres(world, tick) {
    if (!world?.grid) return;
    const observer = this.renderer.xr.isPresenting ? this.eyeWorld : this.camera.position;
    const detailRangeSq = this.carDetailDistance ** 2;
    for (const { car, spec, travel } of this.cars.values()) {
      if (!car.visible || observer.distanceToSquared(car.position) > detailRangeSq)
        continue;
      const rig = car.levels[0].object;
      this.tmp.set(0, 1, 0).applyQuaternion(car.quaternion);
      const upX = this.tmp.x, upY = this.tmp.y, upZ = this.tmp.z;
      for (const { knuckle, radius } of rig.userData.wheels) {
        const { x, z } = knuckle.position;
        const supportBit = (x < 0 ? 1 : 4) * (z < 0 ? 1 : 2);
        const supported = spec.grounded !== false && ((spec.wheelMask ?? 15) & supportBit);
        let extension = -0.085;
        if (upY > 0.35) {
          // A drooping wheel also retracts on approach to a landing, before the sprung
          // vehicle registers contact. The other side of a ledge is free to hang down.
          const patch = wheelFootprint(spec, x, z);
          const road = sampleSupport(world, patch.x, patch.z, patch.y + (supported ? 0.4 : 0.08), tick);
          if (road) {
            // The shoulder becomes the contact point as the tyre leans. Project
            // its radius and half tread width onto the actual slope normal.
            const normalX = -road.sx, normalZ = -road.sz;
            const axis = this.tmp.set(1, 0, 0)
              .applyQuaternion(knuckle.quaternion).applyQuaternion(car.quaternion);
            const across = normalX * axis.x + axis.y + normalZ * axis.z;
            const along = normalX * upX + upY + normalZ * upZ;
            const radial = Math.sqrt(Math.max(0, 1 + normalX ** 2 + normalZ ** 2 - across ** 2));
            if (along > 0.35) {
              const reach = radius * radial + 0.16 * Math.abs(across);
              const offset = (road.y - patch.y + reach) / along - radius;
              extension = clamp(offset, supported ? -0.12 : -0.085, 0.21);
            }
          }
        }
        knuckle.position.y = radius + extension;
      }
      syncWheelInstances(rig);
      // Each cosmetic body has different overhangs. On axle-first landings
      // keep its low splitter and rear valance clear while the wheels compress.
      const { chassis, chassisBounds: bounds } = rig.userData;
      chassis.position.y = (spec.spring || 0) + (travel || 0);
      if (upY > 0.35 && (travel || Math.abs(car.rotation.x) > 0.08 || spec.onTerrain)) {
        const sin = Math.sin(chassis.rotation.x), cos = Math.cos(chassis.rotation.x);
        let lift = 0;
        for (const x of [bounds.min.x, 0, bounds.max.x]) {
          for (const z of [bounds.min.z, 0, bounds.max.z]) {
            const height = bounds.min.y * cos - z * sin + chassis.position.y;
            const fore = bounds.min.y * sin + z * cos;
            const patch = wheelFootprint(spec, x, fore, undefined, height);
            const road = sampleSupport(world, patch.x, patch.z, patch.y + 0.30, tick);
            if (road) {
              const upFromRoad = upY - upX * road.sx - upZ * road.sz;
              if (upFromRoad > 0.35) lift = Math.max(lift, (road.y - patch.y) / upFromRoad);
            }
          }
        }
        chassis.position.y += lift;
      }
    }
  }
  updateRoad(detail, viewer, world, tick) {
    if (this.mode === 'garage') {
      const floor = this.garage.userData.floor;
      this.garage.userData.look(this.camera);
      floor.material.userData.weather.hasMirror.value = false;
      if (this.p.store.light || this.garageCockpit || this.renderer.xr.isPresenting) return;
      // The sealed floor mirrors the car, like the wet road does.
      this.reflection ??= new RoadReflection(this.renderer);
      this.reflection.draw({ ...this, course: { surface: floor }, tyreMarks: { mesh: {} } }, floor.position, { y: 0, sx: 0, sz: 0 });
      return;
    }
    if (detail !== 'high' && this.reflection) {
      this.reflection.dispose();
      this.reflection = null;
    }
    const water = this.scenery.water?.material.uniforms;
    if (water) {
      water.hasMirror.value = false;
      water.mirror.value = null;
    }
    if (!this.course) return;
    const uniforms = this.course.surface.material.userData.weather;
    uniforms.hasMirror.value = false;
    uniforms.mirror.value = null;
    uniforms.tailLight.value = 0;
    this.sheltered = false;
    if (!viewer) return;
    const { car, spec } = viewer;
    const { x, y, z } = car.position;
    const road = world?.grid && sampleSurface(world, x, z, y + 0.45, tick);
    this.sheltered = road?.tile.type === 'tunnel';
    if (this.sheltered) return;
    if (!this.conditions.wet) {
      if (detail === 'high' && water?.coastalCourse.value) {
        this.reflection ??= new RoadReflection(this.renderer);
        this.reflection.draw(this, car.position);
      }
      return;
    }
    if (!spec.ghost && spec.grounded !== false) {
      const lamps = LAMP_MOUNTS[car.levels[0].object.userData.model];
      car.localToWorld(uniforms.tailLeft.value.set(-lamps.x, 0.25, lamps.rear - 0.25));
      car.localToWorld(uniforms.tailRight.value.set(lamps.x, 0.25, lamps.rear - 0.25));
      uniforms.tailLight.value = brakeLightsOn(spec) ? 0.34 : 0.095;
    }
    if (detail === 'high' && spec.grounded !== false && road && Math.abs(road.y - y) < 0.55) {
      this.reflection ??= new RoadReflection(this.renderer);
      this.reflection.draw(this, car.position, road);
    }
  }
  sprayOf(entry) {
    if (!entry.spray) {
      const rig = entry.car.levels[0].object;
      rig.add(entry.spray = makeSpray(this.p, rig.userData.wheels));
    }
    return entry.spray;
  }
  updateSpray(world, tick) {
    for (const entry of this.cars.values()) {
      const { spec, car } = entry;
      const strength = T.MathUtils.smoothstep(spec.speed ?? 0, 6, 30) * this.conditions.wet;
      const mask = spec.wheelMask ?? 15;
      if (!strength || !(mask & 5) || spec.ghost || spec.grounded === false || spec.onTerrain ||
          !car.visible || this.eyeWorld.distanceToSquared(car.position) > 45 * 45) continue;
      const { x, y, z } = car.position;
      const road = sampleSurface(world, x, z, y + .45, tick);
      if (!road || road.tile.type === 'tunnel') continue;
      const { uniforms } = this.sprayOf(entry).material;
      uniforms.contact.value.set(mask & 1 ? strength : 0, mask & 4 ? strength : 0);
      uniforms.time.value = this.weatherTime;
      uniforms.speed.value = Math.min(spec.speed, 60);
      uniforms.height.value = this.renderer.domElement.height;
      entry.spray.visible = true;
    }
  }
  draw(dt = 0, simTime = 0, world, frame) {
    if (this.disposed) return;
    this.renderer.info.reset();
    resetShared();
    this.lamplight.use();
    this.needsRedraw = false;
    this.completeFrames = this.opening || this.p.store.pending.size ? 0 : this.completeFrames + 1;
    // The reflected sky takes in its clouds as soon as they have arrived.
    // The wide shadow map is due as well, so its shaders are not built on the road.
    if (this.completeFrames === 1) {
      this.probe.complete = false;
      this.sunShadow.frame = 0;
    }
    dt = clamp(f(dt, 0), 0, 0.15);
    const immersive = this.renderer.xr.isPresenting;
    // A frame that takes in a file or draws the world for the first time says
    // nothing about the speed of the drive. Its time arrives with the next one.
    const { arriving } = this;
    if (this.opening || arriving !== this.lastArriving || this.completeFrames === 1 || this.completeFrames === 2) {
      this.lastArriving = arriving;
      this.fpsSum = this.fpsCount = 0;
    }
    if (!immersive && this.quality === 'auto' && dt > 0.001) {
      this.fpsSum += dt;
      this.fpsCount++;
      const slow = this.fpsSum >= .75 && this.fpsCount / this.fpsSum < 30;
      if (slow || this.fpsSum >= 3) {
        const fps = this.fpsCount / this.fpsSum,
          current = this.drawScale,
          // Dense screens stay sharp with one pixel per CSS pixel.
          sharp = devicePixelRatio > 1 ? 1 : .85;
        if (slow) {
          this.drawScale = Math.max(0.65, current - 0.15);
          if (this.detail !== 'low') {
            this.detail = 'low';
            this.updateCarLOD();
          }
        } else if (fps < 48 && this.detail !== 'low' && current > sharp) {
          // Give up some sharpness before the light and the effects. Climbing
          // back would only repeat the drop, so this stays the ceiling.
          this.drawScale = this.comfortScale = Math.max(sharp, current - .15);
        } else if (fps > 55) {
          const ceiling = Math.min(this.cap, this.comfortScale, devicePixelRatio || 1);
          // A .15 drop followed by two .075 steps can land just below
          // the ceiling. The drawing buffer rounds down to whole pixels.
          this.drawScale = current + .075 >= ceiling - 1e-6 ? ceiling : current + .075;
          // Only restore shadows and distant detail after a full fast
          // sampling window at the resolution ceiling.
          if (current === this.drawScale && this.detail !== this.autoDetail) {
            this.detail = this.autoDetail;
            this.updateCarLOD();
          }
        }
        if (current !== this.drawScale) this.fit();
        this.fpsSum = 0;
        this.fpsCount = 0;
      }
    }
    const tick = Math.round(f(simTime, 0) / STEP);
    if (this.course && tick !== this.lastObstaclesTick) {
      syncObstacles(this.p, this.course.obstacles, tick, world);
      this.lastObstaclesTick = tick;
    }
    if (this.mode === 'drive') this.alignOverturnedCars(world);
    if (immersive) {
      if (!this.updateXRView(dt, frame ?? this.renderer.xr.getFrame())) return;
      this.xrTarget = this.renderer.getRenderTarget();
    } else if (this.mode === 'editor') this.editorCamera();
    if (this.mode === 'drive') {
      for (const entry of this.cars.values())
        entry.travel = immersive || this.reduced || entry.spec.ghost ? 0 : landingTravel(entry, tick);
      if (!immersive) {
        this.driveCamera(dt, tick, world);
        this.eyeWorld.copy(this.camera.position);
      }
      this.alignTyres(world, tick);
      this.tyreMarks.beginFrame(tick);
      for (const [id, entry] of this.cars) {
        const { car, spec } = entry;
        entry.rearPatches = null;
        if (spec.ghost || this.eyeWorld.distanceToSquared(car.position) > 120 * 120)
          this.tyreMarks.forget(id);
        else
          entry.rearPatches = this.tyreMarks.sampleCar(id, spec, car.levels[0].object.userData.wheels, world, tick);
      }
    }
    if (!immersive && this.mode === 'garage' && this.garageCockpit) {
      this.driverCamera(this.cars.get('display'), dt, tick);
      this.camera.rotateY(this.garageLookYaw);
      this.camera.rotateX(this.garageLookPitch);
    } else if (!immersive && this.mode === 'garage') {
      const el = this.garageElevation,
        r = this.garageRadius,
        a = this.garageAngle;
      this.camera.position.set(
        r * Math.cos(el) * Math.sin(a),
        0.65 + r * Math.sin(el),
        r * Math.cos(el) * Math.cos(a),
      );
      this.camera.lookAt(0, 0.7, 0);
    }
    const viewer = this.cars.get(this.target) ?? this.cars.values().next().value;
    const parts = viewer?.car.levels[0].object.userData;
    for (const [index, beam] of this.viewerHeadlights.entries()) {
      if (this.mode !== 'editor' && parts?.headlightMounts) {
        if (beam.parent !== parts.chassis) {
          beam.position.copy(parts.headlightMounts[index]);
          parts.chassis.add(beam);
        }
      } else beam.removeFromParent();
    }
    const seen = immersive ? this.eyeWorld : this.camera.position;
    for (const { car } of this.cars.values()) {
      const rig = car.levels[0].object, distance = seen.distanceTo(car.position);
      // A little overlap keeps a car from flickering between both models.
      const reach = this.mode === 'garage' ? 99 : immersive || this.p.store.light || this.detail === 'low' ? 0 : rig.userData.near ? 17 : 15;
      detailCar(rig, distance < reach);
      if (rig.userData.parts.caster) rig.userData.parts.caster.visible = this.detail !== 'low';
      if (rig === this.driverRig && !rig.userData.interior) showCockpit(rig, this.p, true);
    }
    this.drawScene(dt, world, tick, viewer, immersive);
  }
  drawScene(dt, world, tick, viewer, immersive) {
    const racing = this.mode === 'drive';
    const detail = immersive || !racing ? 'low' : this.detail;
    // Seek and pause the weather with the replay, independently of the
    // recorded start tick, which only offsets moving obstacles.
    const elapsed = this.reduced ? 0 : this.replayTime == null ? dt : this.replayTime - this.weatherTime;
    if (racing) this.weatherTime += elapsed;
    // A jump in a recording shows the reflections of its new time at once.
    if (Math.abs(elapsed) > 1) this.probe.complete = false;
    this.conditions = weatherAt(racing ? this.weatherMode : 'clear', this.theme, this.weatherTime);
    if (this.mode !== 'garage') {
      this.skyCycle.update(this, elapsed, this.conditions, this.weatherTime);
      this.scenery.dome.position.copy(immersive ? this.eyeWorld : this.camera.position);
    } else studioLight(this);
    air.climate[1] = this.reduced ? 0 : this.conditions.rain;
    air.climate[2] = this.reduced ? 0 : this.weatherTime;
    air.present[0] = 2;
    placeShelter(this, viewer);
    ensurePlaceholders();
    // Racing uses the HDR frame. Low, VR, garage and editor grade inside the
    // material shaders and draw straight to the screen.
    const chain = racing && !immersive && detail !== 'low' && this.hdr ? detail : '';
    // Automatic quality may come back from low during a drive. It finds its
    // shaders and buffers as it left them.
    if (chain !== this.chainDetail && (chain || this.quality !== 'auto' || !racing || immersive)) {
      this.colourPass?.dispose();
      this.colourPass = chain ? new FrameChain(this.renderer, { samples: 4, shading: chain === 'high' }) : null;
      this.chainDetail = chain;
    }
    // A headset needs its picture at once.
    if (immersive) this.opening = null;
    if (this.opening?.waiting()) {
      this.needsRedraw = true;
      return;
    }
    if (!this.opening || !this.probe.complete)
      this.probe.update(immersive || detail === 'low' ? 1 : 2, this.mode === 'garage');
    // By day the sun drowns the beams, as it does on a real road.
    for (const beam of this.viewerHeadlights) beam.intensity = this.mode === 'garage' ? 4 : 5 + 240 * (1 - air.climate[3]);
    if (this.p.carLamps) this.p.carLamps.value = racing ? 2.2 + 7 * (1 - air.climate[3]) : 3;
    if (this.p.lensLight) {
      this.p.lensLight.height.value = this.renderer.domElement.height;
      this.p.lensLight.glare.value = racing
        ? this.conditions.mist + (1 - this.scenery.dome.material.uniforms.daylight.value) * .46 : 0;
      for (const { halo, spray } of this.cars.values()) {
        if (halo) halo.visible = detail !== 'low';
        if (spray) spray.visible = false;
      }
    }
    if (this.surroundings && this.mode !== 'garage') {
      this.surroundings.update(immersive ? this.eyeWorld : this.camera.position, detail, this.weatherTime, this.reduced);
    } else if (this.mode !== 'garage') this.scenery.update(immersive ? this.eyeWorld : this.camera.position, detail, this.weatherTime, this.reduced);
    this.updateShadows(detail, viewer);
    if (this.rain) this.rain.mesh.visible = false;
    // Screen-space lines must never appear in the road's reflection.
    if (this.motion) this.motion.lines.visible = false;
    if (!this.opening) this.updateRoad(detail, viewer, world, tick);
    if (racing && !immersive && !this.reduced && viewer && world?.grid) {
      this.motion ??= new MotionEffects(this.scene, this.p);
      this.motion.update(this, world, tick, viewer, detail);
    } else this.motion?.clear();
    if (detail !== 'low' && this.conditions.wet && world?.grid && !this.reduced)
      this.updateSpray(world, tick);
    if (this.conditions.rain > 0 && !this.reduced) {
      this.prepareRain().update(this.tiles, detail, this.weatherTime, this.conditions.rain);
    }
    this.sunShadow.bind();
    if (this.held && this.compiling()) return;
    if (this.opening?.draw()) {
      // The shadows so far hold single materials. The next frame draws them again.
      this.sunShadow.frame = 0;
      this.needsRedraw = true;
      return;
    }
    this.opening = null;
    if (chain) this.colourPass.draw(this.scene, this.camera, this.reduced ? 0 : this.speedZoom);
    else this.renderer.render(this.scene, immersive ? this.xrCamera : this.camera);
  }
  // Resolves when every texture and model of the current course is on the GPU,
  // or has failed and stays a placeholder. Never rejects.
  async ready() {
    await this.p.store.settled();
    this.probe.complete = false;
  }
  // True once everything that was requested has been drawn. The second frame
  // counts, because the first one still builds its lights and shadow maps.
  get loaded() {
    return this.completeFrames > 1;
  }
  get arriving() { return this.p.store.pending.size; }
  // Changes with every sign of life from the connection and the first shaders.
  get arrived() { return Progress.signs; }
  // Share of files and shaders that are ready, for the loading screen.
  get progress() {
    const files = this.arriving ? this.downloads.share : 1;
    return this.opening ? this.opening.share(files) : files;
  }
  // The first picture appears only when it no longer stops the page. Without
  // waiting for files it starts with simple stand-ins.
  open(waitForFiles = true) {
    this.opening = new FirstFrame(this, waitForFiles);
  }
  prepareRain() {
    if (!this.rain) {
      this.rain = new Rain();
      this.rain.mesh.visible = false;
      this.scene.add(this.rain.mesh);
    }
    return this.rain;
  }
  // Builds and compiles what stands behind the camera, stays hidden or starts
  // later, so none of it holds up a bend, a drift or a change of camera.
  warm() {
    if (!this.reduced && ['dynamic', 'rain'].includes(this.weatherMode)) {
      this.prepareRain();
      if (this.detail !== 'low') for (const entry of this.cars.values()) if (!entry.spec.ghost) this.sprayOf(entry);
    }
    const rig = this.cars.get(this.target)?.car.levels[0].object;
    if (rig && !this.driverRig) {
      showCockpit(rig, this.p, true);
      showCockpit(rig, this.p, false);
    }
    this.renderer.compile(this.scene, this.camera);
  }
  // Another world or a new part brings new shaders. The editor keeps its last
  // picture while they compile beside the page, so its panels stay responsive.
  hold() {
    this.held = Infinity;
  }
  compiling() {
    const { programs } = this.renderer.info;
    if (this.held === Infinity) {
      this.renderer.compile(this.scene, this.camera);
      this.held = performance.now() + 4000;
    }
    let busy = false;
    if (performance.now() < this.held) {
      if (this.renderer.extensions.has('KHR_parallel_shader_compile')) busy = programs.some(program => !program.isReady());
      else {
        // Without the extension asking for a shader waits for it. One per
        // frame leaves room for the page in between.
        const next = programs.find(program => !this.linked.has(program));
        if (next) {
          next.getUniforms();
          this.linked.add(next);
        }
        busy = !!next;
      }
    }
    if (!busy) this.held = 0;
    return this.needsRedraw = busy;
  }
  prepareGrid() {
    this.warm();
    const gl = this.renderer.getContext();
    this.gridFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }
  gridReady() {
    if (!this.gridFence) return true;
    const gl = this.renderer.getContext();
    if (gl.clientWaitSync(this.gridFence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    if (this.renderer.info.programs.some(program => !program.isReady())) return false;
    gl.deleteSync(this.gridFence);
    this.gridFence = null;
    return true;
  }
  thumbnail() {
    this.held = 0;
    this.draw(0, 0);
    const src = this.renderer.domElement,
      canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = clamp(Math.round((384 * src.height) / src.width), 128, 320);
    canvas.getContext('2d').drawImage(src, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const session = this.xrSession;
    this.renderer.setAnimationLoop(null);
    this.leaveCockpit();
    this.resize.disconnect();
    if (this.gridFence) this.renderer.getContext().deleteSync(this.gridFence);
    for (const g of [
      this.scenery?.group,
      this.course?.group,
      this.markGroup,
      this.preview?.group,
      this.garage,
      this.grid,
    ])
      removeBatch(g);
    for (const e of this.cars.values()) {
      removeBatch(e.car);
      e.shadow.removeFromParent();
    }
    this.cars.clear();
    for (const beam of this.viewerHeadlights) {
      beam.removeFromParent();
      beam.dispose();
    }
    this.colourPass?.dispose();
    this.rain?.dispose();
    this.reflection?.dispose();
    this.probe.dispose();
    this.sunShadow.dispose();
    this.lamplight.dispose();
    this.sun.dispose();
    this.skyCycle.dispose();
    this.downloads.close();
    this.p.store.dispose();
    this.tyreMarks?.dispose();
    this.motion?.dispose();
    this.p.dispose();
    resetShared();
    this.scene.clear();
    this.renderer.domElement.remove();
    const releaseRenderer = () => {
      if (this.xrSession) this.restoreFlatView();
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    };
    if (session) session.end().catch(() => {}).finally(releaseRenderer);
    else releaseRenderer();
  }
}
