import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'three';
import { enginePitch } from '../client/audio.js';
import { weatherAt, weatherNoise } from '../client/graphics/weather.js';
import { Rain } from '../client/graphics/rain.js';
import { Palette, removeBatch } from '../client/graphics/primitives.js';
import { buildCourse } from '../client/graphics/course.js';
import { THEMES } from '../shared/tiles.js';

test('weather fronts are continuous, with a drying interval and a distinct starting phase per world', () => {
  const starts = new Set();
  for (const theme of THEMES) {
    let prev = weatherAt('dynamic', theme, 0);
    starts.add(prev.wet);
    let dry = false, raining = false, drying = false;
    for (let i = 1; i <= 1200; i++) {
      const next = weatherAt('dynamic', theme, i / 10);
      for (const [key, value] of Object.entries(next)) {
        assert.ok(value >= 0 && value <= 1);
        assert.ok(Math.abs(value - prev[key]) < 0.02, key);
      }
      dry ||= next.wet === 0;
      raining ||= next.rain === 1;
      drying ||= next.rain === 0 && next.wet > 0 && next.wet < prev.wet;
      prev = next;
    }
    assert.ok(dry && raining && drying);
  }
  assert.equal(starts.size, THEMES.length);
  for (const mode of ['clear', 'overcast', 'rain', 'fog'])
    assert.deepEqual(weatherAt(mode, 'coast', 0), weatherAt(mode, 'neon', 45));
  assert.equal(weatherAt('rain').rain, 1);
  assert.equal(weatherAt('clear').wet, 0);
  assert.equal(weatherAt('fog').mist, 1);
});

test('rain budgets scale with detail and the per-track roof mask clears on track changes', () => {
  const rain = new Rain();
  const p = new Palette();
  p.textures.set('asphalt', new Texture());
  const tile = { id: 'covered', type: 'tunnel', x: -1, z: 1, h: 2, rot: 1 };
  const tiles = [tile, { ...tile, id: 'open', type: 'straight', x: 0 }];
  const course = buildCourse(p, tiles, 'coast');
  const { geometry, material } = course.surface;
  const finish = geometry.getAttribute('roadFinish');
  assert.equal(material.userData.weather.grain.value, weatherNoise(p));
  assert.ok(course.triangleIds.includes('covered') && course.triangleIds.includes('open'));
  for (const [index, id] of course.triangleIds.entries())
    assert.equal(finish.getW(index * 3), id === 'open' ? 1 : 0);
  let previous = 0;
  for (const quality of ['low', 'medium', 'high']) {
    rain.update(tiles, quality, 1, 1, material.color);
    const count = rain.mesh.geometry.drawRange.count;
    assert.ok(count > previous && count <= rain.mesh.geometry.attributes.position.count);
    previous = count;
  }
  assert.equal(Math.max(...rain.roofs.image.data), 10);
  rain.update([], 'high', 2, 1, material.color);
  assert.equal(Math.max(...rain.roofs.image.data), 0);
  rain.dispose();
  removeBatch(course.group);
  p.dispose();
});

test('acoustic gearing follows speed, throttle and model', () => {
  const voices = ['sport', 'kart', 'muscle', 'rally', 'buggy'];
  const pitches = voices.map(model => enginePitch(25, 1, model));
  assert.equal(new Set(pitches).size, voices.length);
  for (const model of voices) {
    const pitch = speed => enginePitch(speed, 1, model);
    assert.ok(pitch(0) < pitch(10));
    assert.ok(pitch(12.9) > pitch(13.1));
    assert.ok(pitch(10) > enginePitch(10, 0, model));
    assert.equal(pitch(10), pitch(-10));
  }
});
