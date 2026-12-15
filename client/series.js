// A remote device starts the first unfinished heat at the grid. The exact car
// state, run inputs and any custom series remain in the local resume file.
import { COURSES, getCourse } from '../shared/courses.js';
import { addPlayer, command, createGame, seriesComplete } from '../shared/rules.js';
import { RULESET } from '../shared/physics.js';
import { versionOf } from '../shared/tiles.js';
import { driver } from './driver.js';

const key = 'buildrace.series.v1';
const known = id => COURSES.some(c => c.id === id);
function checkpoint(value) {
  if (!value || value.ruleset !== RULESET) return null;
  if (value.completed) return { ruleset: RULESET, completed: true };
  const { schedule, round, format, raceTime, points, wins, placeSum } = value;
  if (!['best3', 'cup'].includes(format) || !Array.isArray(schedule) ||
      schedule.length !== (format === 'cup' ? COURSES.length : 3) || !schedule.every(known) ||
      ![round, raceTime, points, wins, placeSum].every(Number.isSafeInteger) ||
      round < 1 || round > schedule.length || raceTime < 5 || raceTime > 1200 ||
      points < 0 || wins < 0 || placeSum < 0 || wins >= round || points > 10 * wins ||
      placeSum > (round - 1) * 9) return null;
  return { ruleset: RULESET, schedule, round, format, raceTime, points, wins, placeSum };
}

export function saveSeries(game) {
  if (!['best3', 'cup'].includes(game?.settings?.format) || game.schedule.includes('custom')) return;
  const previous = driver.saves.read(key);
  const finished = game.phase === 'results';
  const value = finished && seriesComplete(game)
    ? { ruleset: RULESET, completed: true }
    : checkpoint({ ...game.players[0], ...game.settings, ruleset: RULESET,
        schedule: game.schedule, round: game.round + Number(finished) });
  if (!value || JSON.stringify(value) === JSON.stringify(checkpoint(previous))) return;
  const previousTime = Number.isSafeInteger(previous?.updated) ? previous.updated : 0;
  driver.saves.write(key, { ...value, updated: Math.max(Date.now(), previousTime + 1) });
  driver.changed();
}

export function mergeSeries(doc, result) {
  const local = driver.saves.read(key);
  const newer = Number.isSafeInteger(doc.series?.updated) && doc.series.updated > (local?.updated || 0);
  const value = newer ? doc.series : local;
  const clean = checkpoint(value);
  if (!clean || !Number.isSafeInteger(value.updated)) return;
  result.series = { ...clean, updated: value.updated };
  if (newer) driver.saves.write(key, result.series);
}

export function seriesRound() {
  return checkpoint(driver.saves.read(key))?.round;
}

export function resumeSeries(profile) {
  const value = checkpoint(driver.saves.read(key));
  if (!value?.round) return null;
  const { schedule, round, format, raceTime, points, wins, placeSum } = value;
  const game = createGame({ mapId: schedule[0], format, raceTime });
  if (!addPlayer(game, profile).ok || !command(game, profile.id, { kind: 'start' }).ok) return null;
  const track = getCourse(schedule[round - 1]);
  Object.assign(game, { schedule, round, track, version: versionOf(track) });
  Object.assign(game.players[0], { starts: round, points, wins, placeSum });
  return { game, clock: 0, tick: 0 };
}
