// Still scenes for the documentation, drawn with the renderer of the game.
// Runs in a page of the Vite server after tests/browser/course_worlds.js.
const shot = view => view.renderer.domElement.toDataURL('image/png');

async function settle(draw, view) {
  draw();
  await view.ready();
  for (let i = 0; i < 4; i++) draw();
}

// Three cars on one course, seen by the replay camera or from behind.
window.race = async ({ course, metres, time, weather, orbit, gaps = [0, 11, 24] }) => {
  const { view, world, poses, load, step } = await prepareLap(course, 'high');
  load();
  view.setWeather(weather);
  const cars = [['sport', '#d8301f', -1.6], ['rally', '#efb32c', 1.7], ['muscle', '#2f7fd6', -1.4]];
  const at = target => poses[Math.max(0, poses.findIndex(pose => pose.distance >= target))];
  const field = gaps.map((gap, i) => {
    const pose = at(metres + gap), [model, color, side] = cars[i];
    return { ...pose, id: i ? 'rival' + i : 'own', model, color, x: pose.x + Math.cos(pose.yaw) * side, z: pose.z - Math.sin(pose.yaw) * side };
  });
  await settle(() => {
    view.replayOrbit = orbit ?? null;
    view.replayTime = time;
    view.resetChase = true;
    view.setCars(field);
    view.draw(step, field[0].tick * step, world);
  }, view);
  return shot(view);
};

// Drive from a plateau into a slope, calculated with the physics of the game.
window.crest = async count => {
  const { WorldView } = await import('/client/render.js');
  const { createWorld, spawnCar, stepCar, STEP } = await import('/shared/physics.js');
  const tiles = [{ type: 'start', id: '0', x: 0, z: 0, h: 1, rot: 0 }, { type: 'down', id: '1', x: 0, z: 1, h: 1, rot: 0 }];
  for (let z = 2; z <= 12; z++) tiles.push({ type: 'straight', id: String(z), x: 0, z, h: 0, rot: 0 });
  const world = createWorld({ tiles }), car = spawnCar(world), drive = [];
  Object.assign(car, { x: 0, z: -6, vx: 0, vz: 30.9 });
  for (let tick = 1; tick < 400 && car.z < 60; tick++) {
    stepCar(world, car, { gas: .09 }, tick);
    if (car.z > 1.5) drive.push({ ...car, id: 'own', model: 'sport', color: '#d8301f', tick });
  }
  if (car.respawns) throw Error('The car left the road');
  const view = new WorldView(document.querySelector('main'), { quality: 'high', theme: 'canyon', weather: 'clear' });
  view.setTrack(tiles);
  view.setMode('drive');
  view.setTarget('own');
  let flown = false, frames = [];
  const last = drive.findIndex(pose => pose.z > 37), pick = i => drive[Math.round(i * last / (count - 1))];
  await settle(() => {
    view.replayOrbit = { angle: Math.PI / 2, elevation: .08, radius: 5.2 };
    view.setCars([pick(0)]);
    view.draw(STEP, pick(0).tick * STEP, world);
  }, view);
  for (let i = 0; i < count; i++) {
    const pose = pick(i);
    view.replayTime = 6 + pose.tick * STEP;
    for (let k = 0; k < 3; k++) {
      view.setCars([pose]);
      view.draw(k ? 1e-4 : STEP, pose.tick * STEP, world);
    }
    const phase = pose.grounded ? flown ? 'Ausfahrt' : 'Anfahrt' : 'Freiflug';
    flown ||= !pose.grounded;
    frames.push({ image: shot(view), label: phase + ' · ' + Math.round(Math.hypot(pose.vx, pose.vy, pose.vz) * 3.6) + ' km/h' });
  }
  return frames;
};
