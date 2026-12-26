import * as T from 'three';
import { groundMaterial } from './ground-material.js';
import { loadModel, partGeometry } from './assets.js';
import { Flora } from './flora.js';

const EXTENT = 3200;
export const lands = {
  'summit-run': 'alps', 'redrock-rally': 'desert', 'caldera-rift': 'volcano', canyon: 'desert', coast: 'coast',
};
const floors = { alps: -15, desert: -15, volcano: -15.6, coast: null };

// The far landscape: one simplified mesh, with its ridges in a baked relief
// map. Level where a car can reach it, so the wheels meet the drawn ground.
export function makeLand(p, theme, id) {
  const name = lands[id] ?? lands[theme];
  if (!name) return null;
  const floor = floors[name], geometry = new T.PlaneGeometry(floor === null ? 0 : EXTENT, floor === null ? 0 : EXTENT, 1, 1).rotateX(-Math.PI / 2);
  if (floor !== null) geometry.translate(0, floor, 0);
  const relief = p.store?.image('land-' + name + '.d', { fill: () => [128, 128, 60, 255], wrap: T.ClampToEdgeWrapping })
    ?? { value: null };
  const material = groundMaterial(p, theme, { backdrop: { relief, extent: EXTENT } });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Land ' + name;
  mesh.userData.ownsMat = mesh.userData.ownsGeo = true;
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = true;
  // Behind the course, in front of the sky.
  mesh.renderOrder = 1.5;
  let alive = true;
  material.addEventListener('dispose', () => { alive = false; p.store?.release('image/land-' + name + '.d'); });
  p.store?.track(loadModel('land-' + name).then(({ parts }) => {
    if (!alive) return;
    const part = parts.find(part => part.name === (p.store.light ? 'lean' : 'near'));
    mesh.geometry.dispose();
    mesh.geometry = partGeometry(part);
    const trees = parts.find(part => part.name === 'forest'), kind = { alps: 'fir', coast: 'leaf' }[name];
    if (!trees) return;
    // Cards only: nobody gets close to these slopes.
    const { position, size } = partGeometry(trees).attributes, flora = new Flora(p, { still: true, near: 0, last: 1900, shadows: false });
    const count = p.store.light ? Math.floor(position.count / 4) : position.count;
    for (let i = 0; i < count; i++)
      flora.plant(kind, position.getX(i), position.getY(i), position.getZ(i), size.getX(i) * (p.store.light ? 1.25 : 1),
        { variant: i % 3 % (kind === 'fir' ? 3 : 2), yaw: i * 2.4, shade: .62 + .3 * ((i * .618) % 1) });
    mesh.add(flora.build());
  }));
  return mesh;
}
