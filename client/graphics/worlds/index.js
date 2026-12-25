import { getCourse } from '../../../shared/courses.js';
import { terrainForTrack, courseGround } from '../../../shared/course-terrain.js';
import { courseRoadPatches } from '../../../shared/physics.js';
import { versionOf } from '../../../shared/tiles.js';
import { buildSigns } from './signs.js';
import { WorldBatch } from './batch.js';
import { FormBatch } from './sculpture.js';
import { palmSprint } from './palm-sprint.js';
import { tidalViaduct } from './tidal-viaduct.js';
import { neonSwitchback } from './neon-switchback.js';
import { midnightExpress } from './midnight-express.js';
import { redrockRally } from './redrock-rally.js';
import { summitRun } from './summit-run.js';
import { calderaRift } from './caldera-rift.js';
import { skyportRush } from './skyport-rush.js';

const worlds = {
  'skyport-rush': skyportRush,
  'palm-sprint': palmSprint,
  'tidal-viaduct': tidalViaduct,
  'neon-switchback': neonSwitchback,
  'midnight-express': midnightExpress,
  'redrock-rally': redrockRally,
  'summit-run': summitRun,
  'caldera-rift': calderaRift,
};

// An ID is required, even for an untouched copy in the editor. Also reject
// stale IDs after editing so authored props cannot cross a changed road.
export function courseWorld(p, tiles, theme, id) {
  if (!Object.hasOwn(worlds, id) || versionOf({ theme, tiles }) !== versionOf(getCourse(id))) return null;
  const batch = new (theme === 'coast' ? FormBatch : WorldBatch)(p, tiles, 39527);
  batch.group.name = id;
  const terrain = terrainForTrack({ tiles, theme }, courseRoadPatches(tiles));
  if (terrain) batch.ground = (x, z) => courseGround(terrain, x, z)?.y ?? (theme === 'canyon' ? -15 : -12);
  worlds[id](batch);
  batch.build(theme);
  buildSigns(batch);
  return batch;
}
