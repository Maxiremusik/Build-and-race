// Presentation only. Gate validity, resets and timing belong to the simulation.
import { CELL } from '../shared/tiles.js';
import { DOUBLE_RESET_TICKS } from '../shared/physics.js';
import { tr } from './i18n.js';
import { takeTip } from './tips.js';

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
  // Give the player enough time to read the single braking cue before the bend.
  const lead = Math.min(165, 18 + car.speed * 3.5);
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
  if (!car.checkpoint) return tr('Mit {key} fährst du wieder vom Start los.').replace('{key}', key);
  if (tick - car.lastCheckpointResetTick <= DOUBLE_RESET_TICKS)
    return tr('Drücke {key} noch einmal, um neu zu starten.').replace('{key}', key);
  return tr('Mit {key} kommst du zum letzten Checkpoint zurück.').replace('{key}', key) +
    ' ' + tr('Drücke zweimal innerhalb von 1,2 Sekunden, um neu zu starten.');
}

export function headsetHint(mode) {
  return mode === 'hands'
    ? tr('Neige die Hände wie ein Lenkrad.\nGreife rechts für Gas und links zum Bremsen.')
    : tr('Lenke mit dem linken Stick.\nDer rechte Trigger gibt Gas. B öffnet das Menü.');
}

export function driveHint({ car, input, touch, initial, brake, direction, gate }) {
  const key = action => input.keyLabel(action);
  if (car.offRoadTime > .5 || car.invertedTime > .35) {
    const message = car.checkpoint ? tr('Mit {key} kommst du zum letzten Checkpoint zurück.')
      : tr('Mit {key} fährst du wieder vom Start los.');
    return ['reset', message.replace('{key}', touch ? '↺' : key('respawn'))];
  }
  if (direction)
    return ['direction', !direction.passed ? tr('Du fährst in die falsche Richtung. Dreh um.')
      : gate ? tr('Fahr zurück und durchquere Checkpoint {number}.').replace('{number}', gate)
        : tr('Fahr zurück und überquere die Ziellinie von vorn.')];
  if (brake) return ['brake', touch ? tr('Tippe vor der Kurve auf die Bremse.')
    : tr('Bremse vor der Kurve mit {key}.').replace('{key}', key('brake'))];
  if (initial) {
    const auto = input.settings.gasAuto;
    if (touch) {
      const steer = input.settings.controlsLeftHanded ? tr('Lenke mit dem Regler rechts.') : tr('Lenke mit dem Regler links.');
      return ['start', (auto ? tr('Das Auto gibt selbst Gas.') : tr('Halte GAS gedrückt.')) + ' ' + steer];
    }
    const start = auto ? tr('Das Auto gibt selbst Gas. Lenke mit {left} und {right}.')
      : tr('Halte {gas} gedrückt, um Gas zu geben. Lenke mit {left} und {right}.');
    return ['start', start.replace('{gas}', key('gas')).replace('{left}', key('left')).replace('{right}', key('right'))];
  }
  return ['', ''];
}

// A tip gets one continuous reading window. Ending the condition, pausing
// or switching scenes closes it for good. Resets never rewind this clock.
export function createTipWindow(owner) {
  let current = '', until = 0;
  return (kind, now) => {
    if (!kind) current = '';
    if (kind && kind === current) return now < until;
    current = '';
    if (!kind || !takeTip(kind, owner)) return false;
    current = kind;
    until = now + (kind === 'brake' ? 4000 : 7000);
    return true;
  };
}
