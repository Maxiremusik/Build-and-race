import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assets } from '../client/graphics/asset-manifest.js';
import { courseFiles } from '../client/graphics/course-files.js';
import { layerStack } from '../client/graphics/layers.js';
import { COURSES } from '../shared/courses.js';

const root = new URL('../', import.meta.url);
const file = name => readFileSync(new URL(`client/assets/${name}${name.startsWith('models/') ? '.glb' : '.ktx2'}`, root));

test('every listed asset exists in its format, with the size that the manifest states', () => {
  const names = Object.keys(assets);
  assert.ok(names.length > 100);
  for (const name of names) {
    const bytes = file(name);
    assert.equal(bytes.length, assets[name][0], name);
    // The first bytes name the format, KTX 2.0 or binary glTF.
    if (name.startsWith('models/')) assert.equal(bytes.readUInt32LE(0), 0x46546c67, name);
    else assert.equal(bytes.toString('hex', 0, 12), 'ab4b5458203230bb0d0a1a0a', name);
  }
});

// A texture array only takes images of one size. A single odd file would leave
// all surfaces of a course without their relief.
test('all layers of a course share their size, in the full and the light version', () => {
  for (const [theme, id] of [...COURSES.map(({ id, theme }) => [theme, id]), ['coast'], ['canyon'], ['neon']]) {
    const asked = [];
    layerStack({ store: { array: (key, names) => { asked.push(names); return { value: null }; } } }, theme, id ?? null);
    assert.equal(asked.length, 2);
    for (const names of asked) for (const suffix of ['', '.m']) {
      const sizes = new Set(names.map(name => {
        const bytes = file('tex/' + name + suffix), view = new DataView(bytes.buffer, bytes.byteOffset);
        return [20, 24, 40].map(at => view.getUint32(at, true)).join('x');
      }));
      assert.equal(sizes.size, 1, `${id ?? theme} ${names[0]}${suffix}: ${[...sizes]}`);
    }
  }
});

// The hub fetches these files ahead of the first race.
test('every course names its files and stays within the download limit of a first drive', () => {
  for (const [theme, id] of [...COURSES.map(({ id, theme }) => [theme, id]), ['coast'], ['canyon'], ['neon']])
    for (const [light, limit] of [[true, 6], [false, 16]]) for (const model of ['sport', 'rally', 'buggy', 'muscle', 'kart']) {
      const files = courseFiles(theme, id, model, light);
      assert.equal(new Set(files).size, files.length);
      assert.ok(files.includes('models/car-' + model) && files.length > 30, id ?? theme);
      if (light) assert.ok(files.every(name => name.startsWith('models/') || name.endsWith('.m')), id ?? theme);
      const megabytes = files.reduce((sum, name) => sum + assets[name][0], 0) / 1e6;
      assert.ok(megabytes < limit, `${id ?? theme} ${model}: ${megabytes.toFixed(1)} MB`);
    }
});
