import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, DirectionalLight, FogExp2, HemisphereLight, Scene } from 'three';
import { DayNightCycle } from '../client/graphics/day-night.js';
import { courseSkyStyle } from '../client/graphics/landmarks.js';
import { Palette, removeBatch } from '../client/graphics/primitives.js';
import { makeScenery, WORLDS } from '../client/graphics/scenery.js';

for (const [theme, mapId] of [
  ['coast', 'tidal-viaduct'], ['canyon', 'summit-run'], ['neon', 'midnight-express'],
]) {
  test(`${theme} cycles from daylight to moonlight and back across course edits`, () => {
    const palette = new Palette();
    const scenery = makeScenery(palette, theme);
    const scene = new Scene();
    scene.fog = new FogExp2();
    scene.background = new Color();
    const view = { scenery, scene, sun: new DirectionalLight(), light: new HemisphereLight() };
    const sky = scenery.dome.material.uniforms;
    const cycle = new DayNightCycle(theme, WORLDS[theme]);
    cycle.update(view, 0);
    const start = sky.solarDirection.value.clone();
    let min = 1, max = 0;
    for (let second = 1; second <= 180; second++) {
      cycle.update(view, 1);
      if (second === 47) {
        const beforeEdit = sky.solarDirection.value.clone();
        cycle.setPalette(courseSkyStyle(WORLDS[theme], mapId));
        cycle.update(view, 0);
        assert.deepEqual(sky.solarDirection.value, beforeEdit);
      }
      min = Math.min(min, sky.daylight.value);
      max = Math.max(max, sky.daylight.value);
      assert.ok(view.light.intensity >= 1, 'ambient fill throughout the race');
      assert.ok(view.sun.position.y >= 0, 'active light above the road');
      if (scenery.water) assert.deepEqual(scenery.water.material.uniforms.far.value, scene.fog.color);
    }
    assert.equal(min, 0);
    assert.equal(max, 1);
    assert.ok(start.distanceTo(sky.solarDirection.value) < 1e-8);
    removeBatch(scenery.group);
    palette.dispose();
  });
}
