// Light and grade per place. Colours are linear radiance or reflectance, not
// screen colours. The physical sky supplies everything that is not listed.
// "shade" is the least ambient light by day and by night, after exposure.
const themes = {
  coast: {
    start: .36, turbidity: 1.1, tint: [1, 1, 1], ground: [.10, .22, .24], skyline: .02,
    nightTop: [.009, .018, .044], nightLow: [.040, .066, .104],
    haze: .00052, fall: .013, base: -11, hazeTint: [.94, 1, 1.04], clouds: .72,
    exposure: [1.7, 4.8], low: [.95, 1.0, 1.07], high: [1.04, 1.0, .95], saturation: 1.12, contrast: 1.06,
  },
  canyon: {
    start: .2, turbidity: 1.9, tint: [1.05, 1, .92], ground: [.30, .17, .10], skyline: .06,
    nightTop: [.009, .015, .036], nightLow: [.050, .060, .092],
    haze: .00062, fall: .010, base: -15, hazeTint: [1.12, 1, .84], clouds: .5,
    exposure: [1.6, 4.8], low: [1.02, .98, 1.02], high: [1.06, 1.0, .92], saturation: 1.10, contrast: 1.08,
  },
  neon: {
    start: .5, turbidity: 2.2, tint: [.96, .96, 1.05], ground: [.10, .09, .11], skyline: .22,
    nightTop: [.011, .024, .078], nightLow: [.082, .064, .168], cityGlow: [.036, .031, .062], nightfall: .20,
    haze: .00085, fall: .012, base: -33, hazeTint: [1, .96, 1.05], clouds: .7,
    exposure: [3.3, 2.6], low: [.96, .97, 1.10], high: [1.03, 1.0, 1.0], saturation: 1.14, contrast: 1.08,
  },
};
const courses = {
  'summit-run': {
    start: .115, turbidity: .8, tint: [1, 1, 1], ground: [.10, .13, .06], skyline: .12, azimuth: 0,
    nightTop: [.007, .014, .034], nightLow: [.030, .046, .076], haze: .00058, fall: .0075, hazeTint: [.96, 1, 1.02], clouds: .85,
    exposure: [1.75, 4.6], low: [.94, .99, 1.08], high: [1.045, 1.0, .945], saturation: 1.10, contrast: 1.07,
  },
  'skyport-rush': { start: .18, azimuth: -.71, turbidity: 1.0, ground: [.16, .22, .23], clouds: .6 },
  'palm-sprint': {
    start: .335, azimuth: .505, turbidity: 1.35, hazeTint: [1.04, 1, .95], clouds: .65,
    low: [.95, 1.0, 1.05], high: [1.07, 1.0, .91], saturation: 1.16,
  },
  'tidal-viaduct': {
    start: .405, turbidity: 2.0, hazeTint: [1.08, 1, .92], haze: .0007, clouds: .8, exposure: [1.7, 5.2],
    nightTop: [.012, .019, .044], nightLow: [.066, .078, .104],
    low: [.93, 1.0, 1.07], high: [1.10, 1.0, .86], saturation: 1.08,
    sea: { deep: [.012, .040, .046], murk: [.60, .22, .19], bed: [.36, .32, .24], swell: 1.1, fall: .10 },
  },
  'neon-switchback': { start: .512 },
  'midnight-express': {
    start: .585, tint: [.95, 1, 1.04], nightLow: [.058, .052, .070], cityGlow: [.034, .028, .040], low: [.93, 1.0, 1.08], high: [1.08, 1.0, .89],
  },
  'redrock-rally': { start: .2, clouds: .35 },
  'caldera-rift': {
    start: .42, shade: [3.1, 1], turbidity: 3.1, tint: [1.04, .97, .97], ground: [.07, .05, .05], hazeTint: [1.12, .97, .92], haze: .0008,
    moonSky: .45, nightTop: [.010, .013, .030], nightLow: [.074, .035, .022], nightfall: .20, exposure: [1.6, 5.2], low: [1.0, .96, 1.06], high: [1.08, 1.0, .90], clouds: .75,
  },
};

export function courseLook(theme, mapId) {
  return { azimuth: 0, shade: [2.1, .85], ...(themes[theme] ?? themes.coast), ...courses[mapId] };
}
