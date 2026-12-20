export const NEUTRAL_INPUT = Object.freeze({
  gas: 0, brake: 0, steer: 0, handbrake: false, respawn: false,
});

// The RULESET handshake enforces identical vehicle layouts on both peers.
// Flags and fixed precision keep snapshots small without quantizing the server world.
const coordinates = [
  'x',
  'y',
  'z',
  'yaw',
  'vx',
  'vy',
  'vz',
  'speed',
  'steer',
  'steerAngle',
  'wheelTravel',
  'bodyDive',
  'roll',
  'pitch',
  'spring',
  'springVelocity',
  'rollVelocity',
  'pitchVelocity',
  'airTime',
  'invertedTime',
];
const counters = [
  'slot',
  'checkpoint',
  'finishTick',
  'respawns',
  'shieldUntil',
  'resetTick',
  'hitTick',
  'boostTick',
];
const digits = 1000;
export function packCar(car) {
  const values = coordinates.map((k) => Math.round(car[k] * digits));
  for (const k of counters) values.push(car[k]);
  values.push(
    Number(car.grounded) |
      (Number(car.finished) << 1) |
      (Number(car.respawnHeld) << 2) |
      (Number(car.handbraking) << 3) |
      (Number(car.hardBraking) << 4) |
      ((car.wheelMask & 15) << 5) |
      (Number(car.roadContact) << 9) |
      (Number(car.onTerrain) << 10) |
      ((car.grassWheels & 7) << 11) |
      (Number(car.brakeLights) << 14),
    car.runStartTick,
    car.lastCheckpointResetTick,
    Math.round(car.offRoadTime * digits),
    Math.round(car.stalledTime * digits),
    car.lastCheckpointTick ?? null,
  );
  return values;
}
export function unpackCar(values) {
  const car = {};
  let i = 0;
  for (const key of coordinates) car[key] = values[i++] / digits;
  for (const key of counters) car[key] = values[i++];
  const flags = values[i++];
  car.grounded = !!(flags & 1);
  car.finished = !!(flags & 2);
  car.respawnHeld = !!(flags & 4);
  car.handbraking = !!(flags & 8);
  car.hardBraking = !!(flags & 16);
  car.wheelMask = (flags >> 5) & 15;
  car.roadContact = !!(flags & 512);
  car.onTerrain = !!(flags & 1024);
  car.grassWheels = (flags >> 11) & 7;
  car.brakeLights = !!(flags & (1 << 14));
  car.runStartTick = values[i++];
  car.lastCheckpointResetTick = values[i++];
  car.offRoadTime = values[i++] / digits;
  car.stalledTime = values[i++] / digits;
  car.lastCheckpointTick = values[i++] ?? null;
  return car;
}
