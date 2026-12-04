// Authored covered sections. Coordinates mark the first tile in driving order.
export const COURSE_PASSAGES = Object.freeze([
  Object.freeze({ course: 'caldera-rift', theme: 'canyon', design: 'basalt', x: -22, z: -9, h: 0, rot: 0, count: 5, halfWidth: 26, top: 18 }),
  Object.freeze({ course: 'midnight-express', theme: 'neon', design: 'station', x: -13, z: -17, h: 0, rot: 1, count: 12, halfWidth: 18, top: 35 }),
  Object.freeze({ course: 'redrock-rally', theme: 'canyon', design: 'mine', x: -5, z: -5, h: 0, rot: 2, count: 2, halfWidth: 26, top: 18 }),
]);
const forwardX = [0, 1, 0, -1];
const forwardZ = [1, 0, -1, 0];

export function passageIndex(site, x, z, h, rot) {
  if (h !== site.h || rot !== site.rot) return -1;
  const dx = x - site.x, dz = z - site.z;
  const fx = forwardX[rot], fz = forwardZ[rot];
  const index = dx * fx + dz * fz;
  return dx * fz === dz * fx && index >= 0 && index < site.count ? index : -1;
}

// World-space rectangle occupied by the roof and its physical setting.
export function passageBounds(site) {
  const dx = forwardX[site.rot], dz = forwardZ[site.rot];
  const x = (site.x + dx * (site.count - 1) / 2) * 12;
  const z = (site.z + dz * (site.count - 1) / 2) * 12;
  const along = site.count * 6;
  const widthX = dx ? along : site.halfWidth;
  const widthZ = dz ? along : site.halfWidth;
  return { x, z, minX: x - widthX, maxX: x + widthX, minZ: z - widthZ, maxZ: z + widthZ };
}
