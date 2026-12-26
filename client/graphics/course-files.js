import { assets } from './asset-manifest.js';
import { warm } from './assets.js';
import { lands } from './backdrop.js';
import { layerNames } from './layers.js';

// What a course loads besides its photographed surfaces and its landscape.
const coast = ['plant-palm', 'plant-bush', 'plant-leaf', 'plant-grass', 'rocks'];
const canyon = ['plant-quiver', 'plant-bush', 'plant-grass', 'rocks', 'canyon', 'canyon.d'];
const extras = {
  coast, canyon, neon: [],
  'tidal-viaduct': coast.slice(1),
  'summit-run': ['plant-fir', 'plant-bush', 'plant-grass', 'rocks'],
  'caldera-rift': ['rocks', 'lava.d'],
  'midnight-express': [],
};

export function courseFiles(theme, mapId, model, light) {
  const land = lands[mapId] ?? lands[theme], names = [
    'clouds', 'roadwear.s', 'car-' + model, ...layerNames(theme, mapId).flatMap(name => [name + '.c', name + '.s']),
    ...(land ? ['land-' + land, 'land-' + land + '.d'] : []), ...(extras[mapId] ?? extras[theme] ?? coast),
  ];
  return names.flatMap(name => {
    // Blades of grass are left out on touch devices and headsets.
    if (light && name === 'plant-grass') return [];
    const texture = 'tex/' + name, small = texture + '.m';
    return [light && assets[small] ? small : texture, 'models/' + name].filter(key => assets[key]);
  });
}

// Fetches the files of one course while the hub is open. The race then finds
// them in the HTTP cache, also after the connection is gone. A failed download
// is no error: the race asks again and shows simple stand-ins if it must.
const fetched = new Set();
export const isWarm = (...course) => courseFiles(...course).every(key => fetched.has(key));
export async function warmCourse(...course) {
  if (navigator.connection?.saveData) return;
  // Every texture needs the transcoder, so it must not queue behind them.
  await warm().catch(() => {});
  await Promise.allSettled(courseFiles(...course).filter(key => !fetched.has(key)).map(async key => {
    await warm(key);
    fetched.add(key);
  }));
}
