// The beds of the red plateau. Ground, monuments and the far mesas all ask for
// the colour at a height, so every wall shows the same layers side by side.
export const strataCode = `
  vec3 strataAt(vec3 at, float wander) {
    float bed = at.y + 9.6 * (wander - .5) + at.x * .012 - at.z * .008;
    vec3 thick = texture(grain, vec2(bed * .0067, .31)).rgb, thin = texture(grain, vec2(bed * .031, .77)).rgb;
    vec3 rock = mix(vec3(.265, .078, .036), vec3(.46, .180, .078), smoothstep(.36, .58, thick.r * .65 + thin.g * .35));
    rock = mix(rock, vec3(.58, .355, .200), smoothstep(.57, .70, thick.g * .55 + thin.r * .45) * .75);
    return mix(rock, vec3(.155, .050, .034), smoothstep(.60, .70, thin.r) * .45);
  }`;

// Shelves of harder rock break the graded banks, dry grass and rubble gather
// on the flat. Runs inside the ground shader, after its photographed layers.
export const desertGround = layer => `
  {
    float grade = length(up.xz) / max(up.y, .05), wild = smoothstep(1.2, 5., vVerge);
    vec3 rock = strataAt(vGround, broad.r);
    // Scattered sage, too far away for single plants.
    float sage = smoothstep(.60, .74, .62 * texture(grain, vGround.xz * .058).g + .38 * middle.r) * smoothstep(60., 170., farther) * smoothstep(.40, .14, grade) * wild;
    #ifdef BACKDROP
      // The far walls show their joints as dark, uneven columns.
      float column = texture(grain, vec2((vGround.x + vGround.z) * .0061, vGround.y * .0009)).r * .6 + texture(grain, vec2((vGround.x - vGround.z) * .021, vGround.y * .002)).g * .4;
      vec3 wall = rock * mix(.62, 1.12, smoothstep(.36, .60, column)) * (.7 + .5 * skin.albedo.g / layerMean[${layer('strata')}].g * .8);
      skin.albedo = mix(skin.albedo, wall, steep * .85);
    #else
      // Slopes cut through the beds and take their colours.
      skin.albedo = mix(skin.albedo, skin.albedo * rock / layerMean[${layer('redearth')}] * 1.15, .75 * wild * smoothstep(.12, .40, grade));
      float tuft = smoothstep(.50, .62, .55 * texture(grain, vGround.xz * .019 + .37).r + .45 * middle.g) * wild * smoothstep(.55, .25, grade);
      if (tuft > .01) {
        Skin s = cover(${layer('drygrass')}, vGround, dx, dy, up, .5, farther, 1.);
        s.albedo *= vec3(.80, .74, .62);
        skin = mixSkin(skin, s, heightMix(tuft * .8, skin.height, s.height));
      }
    #endif
    skin.albedo = mix(skin.albedo, vec3(.115, .110, .052), sage * .62);
  }`;
