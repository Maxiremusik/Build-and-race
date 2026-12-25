// Scenes of the eight second intro, drawn frame by frame with the renderer of
// the game. Runs in a page of the Vite server, see intro.py.
const FPS = 30, LENGTH = 60;
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const colour = '#d8301f';

async function studio(theme) {
  const { WorldView } = await import('/client/render.js');
  const view = window.view = new WorldView(document.querySelector('main'), { quality: 'high', theme, weather: 'clear' });
  const screen = document.createElement('canvas');
  screen.width = 1024; screen.height = 576;
  const paper = screen.getContext('2d');
  return { view, screen, paper };
}

// A drive along the reference line of a built-in course, watched from an orbit.
async function drive({ course, metres, time, weather, orbit, stop }) {
  const { getCourse, getCourseLine } = await import('/shared/courses.js');
  const { createWorld, spawnCar, stepCar, STEP } = await import('/shared/physics.js');
  const { makeCourseDriver } = await import('/tests/support/course-driver.js');
  const track = getCourse(course), world = createWorld(track), car = spawnCar(world);
  const steer = makeCourseDriver(getCourseLine(course, 'main')), poses = [];
  let distance = 0, from = -1;
  for (let tick = 0; tick < 14400 && !car.finished; tick++) {
    const { x, z, airTime } = car;
    poses.push({ ...car, id: 'own', model: 'sport', color: colour, tick });
    if (from < 0 && (metres === 'jump' ? distance > 60 && airTime > .5 : distance >= metres)) from = tick;
    if (from >= 0 && tick > from + 400) break;
    stepCar(world, car, steer(car), tick + 1);
    distance += Math.hypot(car.x - x, car.z - z);
  }
  if (metres === 'jump') from -= 62;
  const { view, screen, paper } = await studio(track.theme);
  view.setWeather(weather);
  view.setTrack(track.tiles, course);
  view.setMode('drive');
  view.setTarget('own');
  const grid = poses[0];
  return {
    warm: 24,
    async frame(i) {
      let pose;
      if (stop) {
        // Rolling up to the grid position.
        const left = 7.5 * (1 - ease(Math.min(1, (i + 30) / 74))) ** 1.5;
        pose = { ...grid, tick: Math.max(0, i + 40), z: grid.z - Math.cos(grid.yaw) * left, x: grid.x - Math.sin(grid.yaw) * left, speed: 3 * left };
      } else pose = poses[Math.max(0, Math.round(from + i * 60 / FPS))];
      const t = i / (LENGTH - 1), at = key => mix(orbit[key][0], orbit[key][1], ease(t * .9 + .05));
      view.replayOrbit = { angle: at('angle'), elevation: at('elevation'), radius: at('radius') };
      view.replayTime = time + i / FPS;
      view.setCars([pose]);
      view.draw(1 / FPS, pose.tick * STEP, world);
      paper.drawImage(view.renderer.domElement, 0, 0, 1024, 576);
      return screen;
    },
  };
}

// Building the ramp of a course in the editor, with palette and pointer.
async function build() {
  const { tilePreview } = await import('/client/editor-art.js');
  const { TILE_DEFS } = await import('/shared/tiles.js');
  const { view, screen, paper } = await studio('coast');
  const road = [-4, -3, -2, -1, 1, 2, 3, 4].map(x => ({ id: 't' + x, type: x === 4 ? 'checkpoint' : x === -4 ? 'boost' : 'straight', x, z: 0, h: 0, rot: 1, ...(x === 4 ? { order: 1 } : {}) }));
  const ramp = { id: 'ramp', type: 'jumpSmall', x: 0, z: 0, h: 0, rot: 1 };
  view.setTrack(road);
  view.setMode('editor');
  const icons = await Promise.all(['straight', 'curve90', 'jumpSmall', 'hammer', 'tunnel'].map(async type => {
    const holder = document.createElement('div');
    holder.innerHTML = tilePreview(TILE_DEFS[type]);
    const svg = holder.querySelector('svg');
    const image = new Image();
    if (svg) {
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      if (!svg.getAttribute('width')) { svg.setAttribute('width', 96); svg.setAttribute('height', 96); }
      svg.style.color = '#cfd8df';
      image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await image.decode();
    }
    return image;
  }));
  const PICK = 16, DROP = 34;
  let built = false;
  return {
    warm: 24,
    async frame(i) {
      if (i < PICK) view.setPreview(null);
      else if (i < DROP) view.setPreview(ramp, true);
      if (i >= DROP && !built) { built = true; view.setPreview(null); view.setTrack([...road, ramp]); await view.ready(); for (let k = 0; k < 3; k++) view.draw(0, 0); }
      const t = ease(i / (LENGTH - 1));
      Object.assign(view.orbitState, { x: mix(-2, 3, t), y: 0, z: 0, radius: mix(50, 36, t), angle: mix(-.62, -.30, t), elevation: mix(.72, .40, t), top: false });
      // One time of day for the whole scene.
      view.skyCycle.elapsed = 14;
      view.draw(0, 0);
      paper.drawImage(view.renderer.domElement, 0, 0, 1024, 576);
      // Palette of tiles, the chosen one in the accent colour of the menus.
      const out = 1 - ease((i - DROP - 5) / 9), w = 86, x0 = 512 - 2.5 * w - 8;
      if (out > 0) {
        paper.globalAlpha = out;
        paper.fillStyle = 'rgba(10,16,23,.90)';
        paper.beginPath(); paper.roundRect(x0, 470, 5 * w + 16, 82, 10); paper.fill();
        icons.forEach((image, k) => {
          const on = k === 2 && i >= PICK - 2;
          paper.fillStyle = on ? '#e8492b' : 'rgba(255,255,255,.07)';
          paper.beginPath(); paper.roundRect(x0 + 8 + k * w + 4, 478, w - 8, 66, 7); paper.fill();
          if (image.naturalWidth) paper.drawImage(image, x0 + 8 + k * w + (w - 82) / 2, 470, 82, 82);
        });
        const go = i < PICK ? ease(i / (PICK - 3)) : ease((i - PICK - 2) / 13);
        const spot = [512, 516], goal = [505, 300];
        const [px, py] = i < PICK ? [mix(620, spot[0], go), mix(400, spot[1], go)] : [mix(spot[0], goal[0], go), mix(spot[1], goal[1], go)];
        for (const click of [PICK - 2, DROP]) if (i >= click && i < click + 8) {
          paper.strokeStyle = `rgba(255,255,255,${.8 * (1 - (i - click) / 8)})`; paper.lineWidth = 3;
          paper.beginPath(); paper.arc(px, py, 8 + 3.5 * (i - click), 0, 7); paper.stroke();
        }
        paper.save(); paper.translate(px, py); paper.scale(1.5, 1.5);
        paper.fillStyle = '#fff'; paper.strokeStyle = '#10151b'; paper.lineWidth = 1.4;
        paper.beginPath(); for (const [x, y] of [[0, 0], [0, 16], [4.2, 12.4], [7, 18.4], [9.8, 17.2], [7, 11.4], [12, 11]]) paper.lineTo(x, y);
        paper.closePath(); paper.fill(); paper.stroke(); paper.restore();
        paper.globalAlpha = 1;
      }
      return screen;
    },
  };
}

const scenes = {
  neon: () => drive({ course: 'neon-switchback', metres: 96, time: 20, weather: 'rain', orbit: { angle: [-.10, -1.32], elevation: [.13, .10], radius: [6.4, 5.7] } }),
  editor: build,
  jump: () => drive({ course: 'skyport-rush', metres: 'jump', time: 6, weather: 'clear', orbit: { angle: [-1.9, -2.55], elevation: [.34, .10], radius: [13.5, 6.6] } }),
  grid: () => drive({ course: 'palm-sprint', metres: 0, time: 8, weather: 'clear', stop: true, orbit: { angle: [-1.62, -2.52], elevation: [.09, .12], radius: [6.4, 5.7] } }),
};

window.open_ = async name => {
  window.scene = await scenes[name]();
  await window.scene.frame(0);
  await window.view.ready();
  for (let i = 0; i < 3; i++) await window.scene.frame(0);
};
window.take = async i => (await window.scene.frame(i)).toDataURL('image/jpeg', .96);
