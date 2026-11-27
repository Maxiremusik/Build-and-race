import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMES, TILE_DEFS } from '../shared/tiles.js';
test('machine-readable editor schema follows the tile and environment catalogs', () => {
  const path = new URL('../schemas/track-v1.schema.json', import.meta.url);
  const schema = JSON.parse(readFileSync(path, 'utf8'));
  assert.deepEqual(
    schema.$defs.tile.properties.type.enum,
    Object.keys(TILE_DEFS),
  );
  assert.deepEqual(schema.properties.theme.enum, THEMES);
});
