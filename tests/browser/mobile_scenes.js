// Uses prepareLap from course_worlds.js. Keep poses identical across profiles.
async function measureScene(scene, quality, frames, signal) {
  const id = scene === 'rain' ? 'neon-switchback' : 'skyport-rush';
  const { view, world, poses, load, step, info } = await prepareLap(id, quality);
  const renderer = view.renderer, gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const editor = scene === 'editor';
  const count = scene === 'grid' ? 8 : 1;
  const start = poses.findIndex(p => p.distance >= (scene === 'rain' ? 200 : 48));
  const times = [];
  let first, previous = step;
  try {
    signal?.throwIfAborted();
    if (editor) {
      view.setTrack(Array.from({length:500}, (_,i) => ({
        id:'e'+i, x:i%25-12, z:Math.floor(i/25)-10, h:0, rot:0, type:i<20?'hammer':'straight',
      })));
      view.setMode('editor');
    } else load();
    if (scene === 'rain') view.setWeather('rain');
    for (let i = -3; i < frames; i++) {
      await new Promise(requestAnimationFrame);
      signal?.throwIfAborted();
      const pose = poses[start + (i+3)*2];
      const cars = [pose];
      for (let k=1; k<count; k++) cars.push({
        ...pose, id:'other'+k, model:['buggy','kart','muscle','rally'][k%4],
        x:pose.x+(k%2?2:-2), z:pose.z+5*Math.ceil(k/2),
      });
      renderer.info.reset();
      const before = performance.now();
      if (!editor) view.setCars(cars);
      view.draw(previous, pose.tick*step, editor ? undefined : world);
      // Include GPU work. These samples measure render cost, not display FPS.
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const ms = performance.now()-before;
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error(scene);
      previous = ms/1000;
      first ??= Math.round(ms);
      if (i >= 0) times.push(Math.round(ms));
    }
    times.sort((a,b) => a-b);
    const visible = [...view.cars.values()].filter(({car}) => {
      const p = car.position.clone().project(view.camera);
      return car.visible && Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1;
    });
    return {scene, quality, first, median:times[Math.floor(times.length/2)],
      p95:times[Math.ceil(times.length*.95)-1], max:times.at(-1),
      initial:info.width, width:gl.drawingBufferWidth, detail:view.detail,
      cars:visible.length, shadows:view.shadowSize, mirror:!!view.reflection,
      drops:view.rain?.mesh.geometry.drawRange.count/2 || 0,
      calls:renderer.info.render.calls, triangles:renderer.info.render.triangles};
  } finally {
    view.dispose();
  }
}
