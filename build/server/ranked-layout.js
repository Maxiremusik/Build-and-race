import { createHash } from 'node:crypto';
import { COURSES, getCourse } from '../shared/courses.js';
import { LIMITS, validateTrack, versionOf } from '../shared/tiles.js';

export const layoutId = (track) => createHash('sha256').update(versionOf(track)).digest('hex');
export const rankedCourses = new Map(COURSES.map(({ id }) => [id, layoutId(getCourse(id))]));
export const builtIn = new Set(rankedCourses.values());

export function rankedLayout(track, limits) {
  const validation = validateTrack(track, limits);
  if (validation.ok) return { ok: true, layout: layoutId(track) };
  // MAX_TILES/MAX_MOVING govern editor uploads. The authored courses also run
  // in rooms configured with lower construction limits.
  if ((limits.maxTiles < LIMITS.maxTiles || limits.maxMoving < LIMITS.maxMoving) &&
      validateTrack(track).ok) {
    const layout = layoutId(track);
    if (builtIn.has(layout)) return { ok: true, layout };
  }
  return validation;
}
