import { steeringLock } from '../../shared/physics.js';

// Closed-loop reference driver. Uses the same five bounded controls as a player.
// A forward-only station window keeps distinct levels of a crossing separate.
export function makeCourseDriver(line) {
  let station = 0;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  // Precalculate path curvature and a conservative speed for each turn apex.
  const safeSquaredSpeed = line.map((point, i) => {
    if (i === 0 || i === line.length - 1) return Infinity;
    const a = line[i - 1],
      b = line[i + 1];
    const dx = point[0] - a[0],
      dz = point[1] - a[1];
    const ex = b[0] - point[0],
      ez = b[1] - point[1];
    const turn = Math.abs(Math.atan2(dx * ez - dz * ex, dx * ex + dz * ez));
    const curvature = turn / Math.hypot(dx, dz);
    return curvature > 0.012 ? 9.5 / curvature : Infinity;
  });
  return (car) => {
    let nearest = Infinity;
    const lastCandidate = Math.min(line.length, station + 16);
    for (let i = station; i < lastCandidate; i++) {
      const distance = Math.hypot(car.x - line[i][0], car.z - line[i][1]);
      if (distance < nearest) {
        nearest = distance;
        station = i;
      }
    }
    const lookAhead = Math.max(2, Math.round(1.5 + car.speed / 10));
    const target = line[Math.min(line.length - 1, station + lookAhead)];
    const dx = target[0] - car.x,
      dz = target[1] - car.z;
    const bearing = Math.atan2(dx, dz) - car.yaw;
    const wheelAngle = Math.atan2(
      5 * Math.sin(bearing),
      Math.max(1, Math.hypot(dx, dz)),
    );
    let speed = 26;
    for (
      let i = station + 1;
      i < Math.min(line.length - 1, station + 24);
      i++
    ) {
      if (!Number.isFinite(safeSquaredSpeed[i])) continue;
      const distance = Math.hypot(car.x - line[i][0], car.z - line[i][1]);
      speed = Math.min(
        speed,
        Math.sqrt(safeSquaredSpeed[i] + 18 * Math.max(0, distance - 4)),
      );
    }
    return {
      gas: clamp((speed - car.speed) * 0.45 + 0.37, 0, 1),
      brake: clamp((car.speed - speed) * 0.4, 0, 1),
      steer: clamp(-wheelAngle / steeringLock(car.speed), -1, 1),
      handbrake: false,
      respawn: false,
    };
  };
}
