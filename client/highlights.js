import { railScrape, STEP } from '../shared/physics.js';
import { driftStrength } from './graphics/tyre-marks.js';

const lead = 2 / STEP, tail = 1.2 / STEP;

// A short rolling lead-in plus one candidate per event type. Snapshots are
// local to this attempt and independent of the verified replay/ghost format.
export class RaceHighlights {
  recent = [];
  best = new Map();

  capture(world, tick, car) {
    const prev = this.recent.at(-1);
    if (prev && (prev.finished || tick <= prev.tick)) return;
    if (prev && (tick - prev.tick > .3 / STEP || prev.respawns !== car.respawns)) {
      this.recent.length = 0;
    } else if (prev && !car.finished && tick - prev.tick < 3) return;

    const sample = { ...car, tick };
    if (this.recent.length) {
      for (const clip of this.best.values()) {
        if (clip.samples.at(-1) === prev && tick <= clip.tick + tail) clip.samples.push(sample);
      }
    }
    this.recent.push(sample);
    while (this.recent[0].tick < tick - lead) this.recent.shift();
    if (this.recent.length < 2 || car.speed < 5) return;

    const pace = Math.min(1, car.speed / 60);
    const consider = (name, score) => {
      if (score <= (this.best.get(name)?.score ?? 0)) return;
      this.best.set(name, { name, score, tick, samples: this.recent.slice() });
    };
    if (prev.airTime > .14 && car.grounded)
      consider('Sprung', 2 + Math.min(prev.airTime, 1.5) + pace);
    const slide = driftStrength(car);
    if (slide > .3 && !car.onTerrain) consider('Drift', 1 + slide + pace);
    if (railScrape(world, car)) consider('Funkenflug', 1 + 1.55 * pace);
    consider('Höchsttempo', pace);
  }

  clips() {
    const candidates = [...this.best.values()]
      .filter(({ samples }) => samples.at(-1).tick - samples[0].tick >= .6 / STEP)
      .sort((a, b) => b.score - a.score);
    const first = candidates[0];
    if (!first) return [];
    const second = candidates.find(({ samples, name }) => name !== 'Höchsttempo' &&
      (samples[0].tick > first.samples.at(-1).tick || samples.at(-1).tick < first.samples[0].tick));
    return second ? [first, second].sort((a, b) => a.tick - b.tick) : [first];
  }
}
