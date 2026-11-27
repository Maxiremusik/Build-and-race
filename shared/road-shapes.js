// Centreline stations used for both the rendered ribbon and the collision mesh.
// Units are metres and radians; +Z is the entry direction.
export const ROAD_WIDTH = 10;

export function offsetStations(type) {
  const side = type.endsWith('Left') ? 1 : -1;
  if (type.startsWith('esses')) {
    const stations = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32;
      const x = side * 9 * Math.sin(Math.PI * u) ** 2;
      const tangent = ((side * 9 * Math.PI) / 48) * Math.sin(2 * Math.PI * u);
      stations.push([x, 48 * u - 6, Math.atan(tangent), ROAD_WIDTH]);
    }
    return stations;
  }
  const angle = Math.PI / 4;
  const run = 72,
    offset = 48;
  const radius = (run - offset) / (2 * (Math.sin(angle) + Math.cos(angle) - 1));
  const halfX = radius * (1 - Math.cos(angle)),
    halfZ = radius * Math.sin(angle);
  const diagonalX = offset - 2 * halfX;
  const stations = [];
  for (let i = 0; i <= 14; i++) {
    const a = (angle * i) / 14;
    stations.push([
      side * radius * (1 - Math.cos(a)),
      radius * Math.sin(a) - 6,
      side * a,
      ROAD_WIDTH,
    ]);
  }
  for (let i = 1; i <= 24; i++) {
    const d = (diagonalX * i) / 24;
    stations.push([side * (halfX + d), halfZ + d - 6, side * angle, ROAD_WIDTH]);
  }
  for (let i = 1; i <= 14; i++) {
    const a = angle * (1 - i / 14);
    stations.push([
      side * (offset - radius * (1 - Math.cos(a))),
      run - radius * Math.sin(a) - 6,
      side * a,
      ROAD_WIDTH,
    ]);
  }
  return stations;
}
