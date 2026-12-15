// Presentation only. Gate validity, resets and timing belong to the simulation.
import { CELL } from '../shared/tiles.js';
import { STEP, DOUBLE_RESET_TICKS } from '../shared/physics.js';
import { tr } from './i18n.js';

// Official centerlines are sampled every two metres. Compare the approach
// and exit over 12 m on either side to ignore gentle bends.
export function firstBend(line, metres) {
  for (let i = 6; i < line.length - 6; i++) {
    const [x, z] = line[i], [ax, az] = line[i - 6], [bx, bz] = line[i + 6];
    const turn = Math.atan2(bx - x, bz - z) - Math.atan2(x - ax, z - az);
    if (Math.cos(turn) < .85) return metres[i];
  }
  return Infinity;
}

export function approachingBend(car, map, track) {
  if (car.speed < 8) return false;
  const lead = Math.min(90, 18 + car.speed * 2);
  if (map.line.length) {
    const remaining = map.firstBend - map.location.distance;
    return remaining > 0 && remaining <= lead;
  }
  // Editor tiles need not be stored in driving order. Only consider a
  // corner whose entrance the car is actually approaching.
  return track.tiles.some(tile => {
    if (!['curve45', 'curve90', 'uturn', 'sweepLeft', 'sweepRight', 'essesLeft', 'essesRight'].includes(tile.type)) return false;
    const angle = tile.rot * Math.PI / 2;
    const dx = tile.x * CELL - car.x, dz = tile.z * CELL - car.z;
    const ahead = dx * Math.sin(angle) + dz * Math.cos(angle);
    return Math.cos(car.yaw - angle) > .7 && ahead > 0 && ahead <= lead &&
      Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)) < 6;
  });
}

// A passed gate still needs a forward crossing. Aim behind it until the
// driver reaches its approach side. Keep the hint when leaving its vicinity.
export function gateDirection(car, gate, location, missed, previous) {
  if (!gate || car.finished) return null;
  const dx = gate.cx - car.x, dz = gate.cz - car.z;
  const ahead = dx * gate.sin + dz * gate.cos;
  const side = dx * gate.cos - dz * gate.sin;
  const near = Math.abs(side) < 16 && Math.abs(ahead) < 32 && Math.abs(car.y - gate.cy) < 6;
  const passed = ahead <= 0 && (missed || (near && (!location || location.atEnd)));
  // On custom tracks there is no sampled racing line. The last gate
  // still gives a reliable heading on departure, even if the next is far away.
  const departing = previous && Math.hypot(car.x - previous.cx, car.z - previous.cz) < CELL;
  const heading = location?.yaw ?? (departing ? previous.angle : near ? Math.atan2(gate.sin, gate.cos) : null);
  const backwards = heading != null && Math.cos(car.yaw - heading) < -.55;
  if (!passed && !backwards) return null;
  const bearing = passed ? Math.atan2(dx - 9 * gate.sin, dz - 9 * gate.cos) : heading;
  const octant = Math.round((car.yaw - bearing) * 4 / Math.PI) % 8;
  const arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(octant + 8) % 8];
  return { passed, arrow };
}

export function resetHint(car, tick, key) {
  if (!car.checkpoint) return key + ' · ' + tr('Neustart');
  if (tick - car.lastCheckpointResetTick <= DOUBLE_RESET_TICKS)
    return key + ' · ' + tr('Erneut in 1,2 s für Neustart');
  return key + ' · ' + tr('Letztes Tor') + ' · ' + tr('Zweimal in 1,2 s') + ' → ' + tr('Neustart');
}

export function driveHint({ car, tick, input, touch, initial, idle, brake, direction, gate, explainReset }) {
  const key = action => input.keyLabel(action);
  const reset = touch ? '↺' : key('respawn');
  const gas = input.settings.gasAuto ? tr('Auto-Gas') : touch ? tr('Gas halten') : tr('Gas') + ' ' + key('gas');
  const stopping = touch ? tr('Bremse') : tr('Bremse') + ' ' + key('brake');
  const stuck = car.offRoadTime > .5 || car.invertedTime > .35 || car.airTime > 1.5;
  const recovered = car.resetTick > car.runStartTick && car.resetTick !== car.lastCheckpointResetTick &&
    tick - car.resetTick < 3 / STEP && car.speed < .8;
  if (stuck || recovered || tick - car.lastCheckpointResetTick <= DOUBLE_RESET_TICKS)
    return ['reset', resetHint(car, tick, reset)];
  if (direction)
    return ['reset', direction.arrow + ' ' + tr('Zurück zu') + ' ' + gate + ' · ' + resetHint(car, tick, reset)];
  if (brake) return ['brake', tr('Kurve · Bremsen') + (touch ? '' : ' ' + key('brake'))];
  if (explainReset && car.checkpoint === 1 && car.lastCheckpointTick != null &&
      tick - car.lastCheckpointTick < 3 / STEP)
    return ['reset', resetHint(car, tick, reset)];
  if (idle >= 4 / STEP)
    return ['gas', gas + ' · ' + resetHint(car, tick, reset)];
  if (initial) {
    const steer = touch ? tr('Wischen zum Lenken') : tr('Lenken') + ' ' + key('left') + ' / ' + key('right');
    const drift = touch ? ' · ' + tr('Menü → Auto-Gas für Drift') : '';
    return ['start', gas + ' · ' + steer + ' · ' + stopping + drift];
  }
  return ['', ''];
}
