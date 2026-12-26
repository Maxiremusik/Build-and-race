// Small parts beside the road grow over the last stretch of their range instead
// of popping up. For the vertex shader of every material in a WorldBatch, after
// `begin_vertex`: it needs `reach`, the last metre, and `siteMatrix`.
export const growing = `
  {
    float away = distance(cameraPosition.xz, siteMatrix[3].xz);
    transformed *= 1. - smoothstep(.78 * reach, reach, away);
  }`;
