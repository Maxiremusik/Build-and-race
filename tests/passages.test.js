import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { getCourse, COURSES } from '../shared/courses.js';
import { placedPassages, dressPassage } from '../client/graphics/passages.js';
import { COURSE_PASSAGES } from '../shared/course-passages.js';
import { obstaclePose } from '../shared/physics.js';

test('only the authored race passages have roofs and keep the full driving clearance', () => {
  for (const { id, theme } of COURSES) {
    const { tiles } = getCourse(id);
    const sites = placedPassages(tiles, theme);
    assert.deepEqual(sites, COURSE_PASSAGES.filter(s => s.course === id));
    const roofs = tiles.filter(t => t.type === 'tunnel');
    assert.equal(roofs.length, sites.reduce((n, s) => n + s.count, 0));
    for (const t of roofs)
      for (const piece of obstaclePose(t))
        if (piece.kind === 'tunnelRoof') assert.equal(piece.y - piece.h / 2, 4);
        else assert.ok(Math.abs(piece.x) - piece.w / 2 >= 5);
  }
});

test('copied courses retain the cover; an edited bore or a new upper road clears it', () => {
  for (const design of COURSE_PASSAGES) {
    const track = getCourse(design.course, { includeRetired: true });
    const tiles = track.tiles.toReversed().map((t,i) => ({ ...t, id: 'saved-' + i }));
    assert.deepEqual(placedPassages(tiles, track.theme), [design]);
    const at = tiles.findIndex(t => t.type === 'tunnel');
    const moved = tiles.map((t,i) => i === at ? {...t, x:t.x + 2} : t);
    assert.deepEqual(placedPassages(moved, track.theme), []);
    const crossing = { ...tiles[at], type: 'straight', h: design.h + 3, rot: (design.rot + 1) % 4 };
    assert.deepEqual(placedPassages([...tiles, crossing], track.theme), []);
  }
});

test('no overbuild, lamp or portal timber intersects the ten-metre tunnel interior', () => {
  for (const site of COURSE_PASSAGES) {
    const group = new T.Group();
    const palette = {materials:new Map()};
    const length = site.count * 12;
    const clear = new T.Box3(new T.Vector3(-4.999, 0.001, -length / 2), new T.Vector3(4.999, 3.999, length / 2));
    const b = {
      site(){},
      shape(type, color, x,y,z,w,h,d) {
        const a = new T.Box3(new T.Vector3(x-w/2,y-h/2,z-d/2), new T.Vector3(x+w/2,y+h/2,z+d/2));
        assert.ok(!clear.intersectsBox(a), site.course + ' / ' + type);
      },
    };
    dressPassage(group,b,palette,site);
    for (const mesh of group.children) {
      const p = mesh.geometry.attributes.position, v = [new T.Vector3(),new T.Vector3(),new T.Vector3()];
      for (let i=0;i<p.count;i+=3) {
        for(let k=0;k<3;k++) v[k].fromBufferAttribute(p,i+k);
        assert.ok(!clear.intersectsTriangle(new T.Triangle(...v)), 'rock in driving clearance');
      }
      mesh.geometry.dispose();
    }
    for(const m of palette.materials.values())m.dispose();

  }
});
