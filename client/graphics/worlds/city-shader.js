// Walls, shops, screens and street machines of the two city courses. They are
// drawn into plain boxes: every opening has real depth, found by following the
// view ray into the wall, so a block of flats costs twelve triangles.
export const cityFinishes = { flats: 20, shop: 21, tower: 22, brickwork: 23, streets: 24, screen: 25, lantern: 26, gadget: 27, cloth: 28, carriage: 29, plaza: 30 };

export const cityFunctions = `
  vec3 dice(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  // Share of a pixel of width px that lies between lo and hi.
  float band(float x, float lo, float hi, float px) {
    return clamp((min(x + .5 * px, hi) - max(x - .5 * px, lo)) / px, 0., 1.);
  }
  float frame(vec2 p, vec2 lo, vec2 hi, vec2 px) {
    return band(p.x, lo.x, hi.x, px.x) * band(p.y, lo.y, hi.y, px.y);
  }
  // Repeating line, averaged once it gets thinner than a pixel.
  float lines(float x, float pitch, float width, float px) {
    float at = mod(x, pitch);
    return mix(max(band(at, 0., width, px), band(at - pitch, 0., width, px)), width / pitch, smoothstep(.4, 1., px / pitch));
  }
  struct Wall { vec3 paint, light, bump; float rough, metal, cavity; };
  struct Side { vec3 t, n, ray; vec2 px; float seed, night; int style; };

  vec3 roomLamp(float pick, float odd) {
    vec3 warm = mix(vec3(1., .56, .24), vec3(1., .76, .48), odd);
    if (pick < .56) return warm;
    if (pick < .80) return vec3(1., .90, .74);
    if (pick < .93) return vec3(.66, .84, 1.);
    return odd < .5 ? vec3(1., .34, .62) : vec3(.36, .86, 1.);
  }

  // One opening in a wall: reveal, frame, pane, curtain and the room behind.
  // lo and hi bound the hole, the recess may be larger than the hole itself.
  void opening(inout Wall w, Side s, vec2 q, vec2 grid, vec2 lo, vec2 hi, vec2 inLo, vec2 inHi, float deep,
      vec2 paneLo, vec2 paneHi, float leaves, vec3 r, vec3 k, float litShare, float strength, float arch) {
    float open = frame(q, lo, hi, s.px);
    if (arch > 0.) {
      vec2 c = vec2(.5 * (lo.x + hi.x), hi.y - arch), d = (q - c) / vec2(.5 * (hi.x - lo.x), arch);
      if (d.y > 0.) open *= clamp((1. - length(d)) * arch / s.px.y + .5, 0., 1.);
    }
    if (open <= 0.) return;
    float away = max(s.px.x / grid.x, s.px.y / grid.y);
    deep *= 1. - smoothstep(.12, .30, away);
    vec2 slope = s.ray.xy / max(s.ray.z, .05);
    vec2 reach = (mix(inLo, inHi, step(0., slope)) - q) / (sign(slope) * max(abs(slope), vec2(1e-4)));
    bool flank = reach.x < reach.y;
    // Share of the pixel that sees the pane past the flank of the reveal.
    float past = (min(reach.x, reach.y) - deep) * (flank ? abs(slope.x) / s.px.x : abs(slope.y) / s.px.y);
    float back = deep < .01 ? 1. : clamp(past + .5, 0., 1.);
    Wall hole = Wall(w.paint * (flank ? .62 : slope.y > 0. ? .40 : .95), vec3(0.),
      flank ? -sign(slope.x) * s.t : vec3(0., -sign(slope.y), 0.), w.rough, w.metal, .42);
    if (back > 0.) {
      vec2 p = q + slope * deep;
      float glass = frame(p, paneLo, paneHi, s.px);
      float pitch = (paneHi.x - paneLo.x) / leaves;
      glass *= 1. - lines(p.x - paneLo.x + .025, pitch, .05, s.px.x) * step(1.5, leaves);
      vec3 metalwork = mix(vec3(.035, .038, .042), vec3(.30, .29, .27), step(.62, fract(s.seed * .37)));
      vec3 backing = deep > .6 ? w.paint * .72 : metalwork;
      hole.paint = mix(hole.paint, mix(backing, vec3(.018, .022, .027), glass), back);
      hole.rough = mix(hole.rough, mix(.5, .05, glass), back);
      hole.cavity = mix(hole.cavity, deep > .6 ? .55 : .8, back);
      hole.bump = mix(hole.bump, normalize(s.n + (r.x - .5) * .03 * s.t + vec3(0., (k.y - .5) * .02, 0.)), back);
      float on = step(r.y, litShare);
      vec3 lamp = roomLamp(k.y, r.z), inside = vec3(.42, .38, .32);
      #ifndef LEAN
      if (away < .5 && glass > 0.)
        inside = mix(roomBehind(p / grid, s.ray, vec3(r.x, k.z, r.z), grid, 3.6), inside, smoothstep(.15, .5, away));
      #endif
      // Closed curtains glow, blinds cut the view into lines.
      float wide = max(.1, .5 * (paneHi.x - paneLo.x)), side = abs(p.x - .5 * (paneLo.x + paneHi.x)) / wide;
      float cover = k.z > .70 ? 1. : k.z > .40 ? clamp((side - 1. + k.x * .75) * wide / s.px.x + .5, 0., 1.) : 0.;
      vec3 cloth = vec3(.46, .42, .36) * (.80 + .20 * sin(p.x * 34.) * (1. - smoothstep(.02, .10, s.px.x)));
      if (k.x > .62 && k.z > .55) cloth *= .62 + .5 * lines(p.y, .09, .05, s.px.y);
      inside = mix(inside, cloth, cover);
      // Windows of a few pixels melt into the average glow of the wall.
      float blur = smoothstep(.22, .75, away), power = mix((.22 + 1.45 * k.x * k.x) * on, .62 * litShare, blur) * strength;
      lamp = mix(lamp, vec3(1., .76, .50), blur);
      hole.light = back * inside * glass * glass * (lamp * power * (.35 + .65 * s.night) + (1. - s.night) * .07);
      // A lit room also lights its balcony.
      if (deep > .6) hole.light += w.paint * lamp * power * .20 * (1. - glass);
    }
    float mean = smoothstep(.45, 1.3, away);
    w.paint = mix(w.paint, hole.paint, open);
    w.light += hole.light * open * open;
    w.bump = normalize(mix(w.bump, hole.bump, open));
    w.rough = mix(w.rough, mix(hole.rough, .4, mean), open);
    w.cavity = mix(w.cavity, hole.cavity, open);
  }

  // Housing over the shops. 0 balconies, 1 single windows, 2 bands, 3 tall doors.
  void flatsWall(inout Wall w, Side s, vec2 at, vec2 size) {
    vec3 house = dice(vec2(s.seed, 3.));
    int style = s.style;
    float storey = size.y / max(1., floor(size.y / 3.1 + .5));
    float wide = style == 0 ? 3.9 : style == 1 ? 2.75 : style == 2 ? 2.0 : 3.1;
    float count = max(1., floor(size.x / wide + .5)), bay = size.x / count;
    vec2 grid = vec2(bay, storey), cell = floor(at / grid), q = at - cell * grid;
    vec3 r = dice(cell + s.seed * 17.), k = dice(cell.yx + s.seed * 7. + 40.);
    vec2 px = s.px;
    float fine = 1. - smoothstep(.02, .07, max(px.x, px.y));

    // Small glazed tiles on some houses, storey bands and streaks on all.
    if (style == 1 || style == 3) {
      float joint = max(lines(q.y, .12, .012, px.y), lines(at.x + step(1., mod(floor(q.y / .12), 2.)) * .12, .24, .012, px.x));
      w.paint *= 1. - .30 * joint;
      vec3 tile = dice(floor(vec2(at.x / .24, at.y / .12)));
      w.paint *= 1. + (tile.x - .5) * .22 * fine;
      w.rough = mix(w.rough, .30, .6);
    }
    float slab = band(q.y, storey - .16, storey, px.y);
    w.paint *= 1. + .22 * slab - .22 * band(q.y, storey - .26, storey - .16, px.y);
    float tears = textureLod(grain, vec2(at.x * .31 + s.seed * .13, at.y * .02), 0.).r;
    w.paint *= 1. - .42 * smoothstep(.46, .72, tears) * smoothstep(1.2, .1, q.y);

    float lit = mix(.60, .10, 1. - s.night);
    bool stairs = style != 2 && count > 2. && cell.x == floor(house.x * count);
    if (stairs) {
      // The stairwell stays lit all night and marks the height of the house.
      vec2 a = vec2(bay * .30, .12), b = vec2(bay * .70, storey - .22);
      opening(w, s, q, grid, a, b, a, b, .16, a + .05, b - .05, 1., vec3(.5, 0., .4), vec3(.62, .70, .0), 1., .95, 0.);
    } else if (style == 0) {
      vec2 a = vec2(.09, .14), b = vec2(bay - .09, storey - .26);
      opening(w, s, q, grid, a, b, a, b, 1.15, vec2(bay * .14, .16), vec2(bay * .86, 2.3), 3., r, k, lit, 1.15, 0.);
      vec2 slope = s.ray.xy / max(s.ray.z, .08);
      #ifndef LEAN
      // Washing on the line between rail and ceiling.
      vec2 m = q + slope * .38;
      if (r.z > .52 && fine > 0.) {
        float piece = floor(m.x / .52);
        vec3 c = dice(vec2(piece, cell.x * 3. + cell.y * 11. + s.seed));
        float wash = band(m.x - piece * .52, .05, .30 + .18 * c.z, px.x) * band(m.y, 2.35 - .5 - .6 * c.y, 2.35, px.y) *
          step(.35, c.x) * step(.3, m.x) * step(m.x, bay - .4) * band(q.y, 1.0, storey - .26, px.y);
        w.paint = mix(w.paint, mix(vec3(.55, .56, .58), c * c * .8, .55), wash * fine);
        w.light *= 1. - wash * fine * .8;
        w.rough = mix(w.rough, .9, wash);
      }
      #endif
      // Railing: slab, bars or frosted glass.
      float rail = band(q.y, .10, 1.08, px.y);
      if (house.y < .38) {
        w.paint = mix(w.paint, w.paint * 1.15 + .03, rail);
        w.light *= 1. - rail;
        w.bump = normalize(mix(w.bump, s.n, rail));
      } else if (house.y < .72) {
        float bars = max(lines(at.x, .13, .035, px.x) * rail, band(q.y, 1.0, 1.08, px.y));
        w.paint = mix(w.paint, vec3(.05, .055, .06), bars);
        w.light *= 1. - bars;
      } else {
        w.paint = mix(w.paint, mix(vec3(.20, .27, .29), vec3(.32, .22, .16), house.z), rail * .75);
        w.light *= 1. - rail * .45;
        w.rough = mix(w.rough, .12, rail);
        w.bump = normalize(mix(w.bump, s.n, rail));
      }
      w.paint = mix(w.paint, vec3(.24), band(q.y, 1.04, 1.10, px.y));
    } else if (style == 1) {
      vec2 a = vec2(bay * .19, .92), b = vec2(bay * .81, 2.38);
      opening(w, s, q, grid, a, b, a, b, .20, a + .05, b - .05, 2., r, k, lit, 1.05, 0.);
      float sill = frame(q, a - vec2(.09, .10), vec2(b.x + .09, a.y), px);
      w.paint = mix(w.paint, w.paint * 1.5 + .02, sill);
    } else if (style == 2) {
      vec2 a = vec2(.035, .95), b = vec2(bay - .035, 2.65);
      vec3 floorPick = dice(vec2(cell.y, s.seed));
      // Whole floors belong to one tenant: a gym, an office, a dark store.
      float share = mix(floorPick.x < .30 ? .06 : .86, .12, 1. - s.night);
      opening(w, s, q, grid, a, b, a, b, .12, a + .03, b - .04, 1., r, vec3(.35 + .3 * floorPick.z, floorPick.y, k.z * .75), share, 1.05, 0.);
      w.paint *= 1. - .35 * lines(at.x, bay, .03, px.x) * step(q.y, .95);
    } else {
      vec2 a = vec2(bay * .25, .22), b = vec2(bay * .75, 2.62);
      opening(w, s, q, grid, a, b, a, b, .26, a + .05, b - .05, 2., r, k, lit, 1.1, 0.);
      float guard = frame(q, vec2(a.x - .12, .24), vec2(b.x + .12, 1.12), px);
      float bars = max(lines(at.x, .12, .028, px.x), max(band(q.y, 1.06, 1.12, px.y), band(q.y, .24, .29, px.y))) * guard;
      w.paint = mix(w.paint, vec3(.03, .033, .036), bars);
      w.light *= 1. - bars;
    }
    // Rainwater pipe between two bays.
    float pipe = step(.60, dice(vec2(cell.x, s.seed + 9.)).x) * band(q.x, .03, .13, px.x) * step(.5, cell.x) * float(style != 0);
    w.paint = mix(w.paint, vec3(.17, .165, .16), pipe * .9);
    w.bump = normalize(w.bump + s.t * (q.x - .08) * 14. * pipe * fine);
  }

  // Offices and hotels. Five kinds of curtain wall, a plant floor now and then.
  void towerWall(inout Wall w, Side s, vec2 at, vec2 size, vec3 tint) {
    vec3 house = dice(vec2(s.seed, 29.));
    int style = s.style % 5;
    float storey = size.y / max(1., floor(size.y / 3.7 + .5));
    float wide = style == 0 ? 1.6 : style == 1 ? 3.0 : style == 2 ? 2.4 : style == 3 ? 3.3 : 3.8;
    float bay = size.x / max(1., floor(size.x / wide + .5));
    vec2 grid = vec2(bay, storey), cell = floor(at / grid), q = at - cell * grid, px = s.px;
    vec3 k = dice(cell.yx + s.seed * 7. + 40.);
    float floors = floor(size.y / storey + .5), plant = floor(11. + 6. * house.y);
    vec3 level = dice(vec2(cell.y, s.seed + 71.)), wing = dice(vec2(floor(cell.x / (3. + floor(level.z * 4.))) + 13., cell.y + s.seed * 5.));
    w.metal = .1;
    if (mod(cell.y + 1., plant) < .5 || cell.y > floors - 1.5) {
      float slats = lines(q.y, .22, .11, px.y);
      w.paint = mix(tint * .34, vec3(.012), slats * .8);
      w.rough = .5;
      w.cavity = .8;
    } else {
      vec2 a = vec2(.04, .85), b = vec2(bay - .04, storey - .30);
      float deep = .10, strength = .78;
      if (style == 1) { a = vec2(.42, .25); b = vec2(bay - .42, storey - .25); deep = .55; }
      if (style == 2) { a = vec2(0., 1.25); b = vec2(bay, storey - .25); deep = .22; }
      if (style == 3) { a = vec2(.34, .55); b = vec2(bay - .34, storey - .45); deep = .42; }
      if (style == 4) { a = vec2(.10, .16); b = vec2(bay - .10, storey - .26); deep = 1.2; strength = 1.; }
      // Cleaners and late workers light whole wings, hotels single rooms.
      bool hotel = style >= 3;
      float share = hotel ? .46 : level.x > .80 ? .92 : wing.x < .38 ? .80 : .05;
      vec3 r = vec3(k.x, hotel ? dice(cell + s.seed * 17.).x : fract(k.y * 3.7), k.z);
      vec3 mood = hotel ? k : vec3(.45 + .25 * wing.y, level.y < .45 ? .60 + .3 * level.y : .86, k.z * .66);
      opening(w, s, q, grid, a, b, a, b, deep, style == 4 ? vec2(bay * .15, .18) : a + .02, style == 4 ? vec2(bay * .85, 2.5) : b - .02,
        style == 0 ? 1. : 2., r, mood, mix(share * .25, share, s.night), strength, 0.);
      if (style == 4) {
        float rail = band(q.y, .12, 1.1, px.y);
        w.paint = mix(w.paint, tint * .5, rail * .8);
        w.light *= 1. - rail * .6;
        w.bump = normalize(mix(w.bump, s.n, rail));
      }
    }
    // Thin light lines on a few towers, and a glowing crown.
    vec3 glow = house.x < .34 ? vec3(.10, .75, 1.) : house.x < .62 ? vec3(1., .16, .55) : house.x < .8 ? vec3(1., .55, .16) : vec3(.55, .45, 1.);
    if (s.style >= 5) glow = house.x < .5 ? vec3(1., .50, .16) : vec3(.30, .58, 1.);
    float night = .25 + .75 * s.night;
    if (house.z > .72) w.light += glow * lines(at.y, storey * (style == 2 ? 1. : 3.), .10, px.y) * .9 * night;
    if (house.z < .20) w.light += glow * lines(at.x + .06, bay * 4., .12, px.x) * .9 * night;
    if (fract(house.z * 7.) > .55) w.light += glow * smoothstep(size.y - storey * 2.6, size.y, at.y) * .30 * night;
  }

  // Warehouse brick with piers and tall factory windows.
  void brickWall(inout Wall w, Side s, vec2 at, vec2 size) {
    float storey = size.y / max(1., floor(size.y / 4.4 + .5));
    float bay = size.x / max(1., floor(size.x / 3.6 + .5));
    vec2 grid = vec2(bay, storey), cell = floor(at / grid), q = at - cell * grid, px = s.px;
    vec3 r = dice(cell + s.seed * 17.), k = dice(cell.yx + s.seed * 7. + 40.);
    bool upper = at.y > size.y - storey;
    float pier = max(band(q.x, 0., .32, px.x), band(q.x, bay - .32, bay, px.x));
    float edge = band(q.x, .32, .40, px.x) + band(q.x, bay - .40, bay - .32, px.x);
    w.paint *= 1. + .10 * pier - .38 * edge;
    float ledge = band(q.y, 0., .20, px.y), shade = band(q.y, storey - .12, storey, px.y);
    w.paint = mix(w.paint, vec3(.24, .22, .20), ledge * .85) * (1. - .45 * shade);
    // Stepped brick courses below the eaves.
    if (at.y > size.y - .9) w.paint *= .72 + .5 * lines(at.x, .5, .26, px.x) * step(at.y, size.y - .3);
    vec2 a = vec2(.72, .95), b = vec2(bay - .72, storey - .62);
    float arch = s.style == 0 ? .75 : 0.;
    float ring = frame(q, a - vec2(.16), b + vec2(.16, .22), px);
    if (arch > 0.) {
      vec2 d = (q - vec2(.5 * bay, b.y - arch)) / vec2(.5 * bay - .72 + .18, arch + .20);
      if (d.y > 0.) ring *= step(length(d), 1.);
    }
    w.paint = mix(w.paint, s.style == 0 ? w.paint * 1.35 : vec3(.26, .24, .21), ring * .8);
    float lit = mix(.42, .06, 1. - s.night);
    opening(w, s, q, grid, a, b, a, b, .30, a + .04, b - .04, 4., r, vec3(k.x, k.y * .85, k.z * .5), lit, .95, arch);
    // Small steel panes.
    float bars = lines(q.y - a.y, .52, .045, px.y) * frame(q, a, b, px);
    w.light *= 1. - bars * .85;
  }

  // Shop windows at pavement level with goods, menus and customers inside.
  void shopWall(inout Wall w, Side s, vec2 at, vec2 size) {
    float count = max(1., floor(size.x / 2.7 + .5)), bay = size.x / count, id = floor(at.x / bay), top = size.y;
    vec2 q = vec2(at.x - id * bay, at.y), px = s.px;
    vec3 shop = dice(vec2(s.seed, 11.)), r = dice(vec2(id + 3., s.seed));
    vec3 lamp = s.style == 0 ? vec3(1., .66, .34) : s.style == 1 ? vec3(1., .92, .80) : s.style == 2 ? vec3(.58, .90, 1.) : vec3(1., .46, .74);
    float power = .30 + 1.05 * s.night, fine = 1. - smoothstep(.015, .06, max(px.x, px.y));
    w.paint = mix(w.paint, vec3(.045, .042, .045), .6);
    if (r.y > .90 && s.style != 0) {
      // Closed for tonight, the shutter carries old paint.
      float rib = at.y * 52.;
      vec3 spray = dice(vec2(floor(shop.x * 9.), s.seed));
      float tag = textureLod(grain, at * vec2(.10, .16) + s.seed * .1, 0.).r;
      w.paint = mix(vec3(.20, .20, .19), spray * .5, smoothstep(.50, .54, tag) * .8) * (.85 + .15 * sin(rib) * fine);
      w.bump = normalize(s.n + vec3(0., cos(rib) * .35 * fine, 0.));
      w.rough = .5;
      return;
    }
    bool door = r.x < .26;
    vec2 lo = vec2(.055, door ? .05 : .48), hi = vec2(bay - .055, top - .16);
    float open = frame(q, lo, hi, px) * (1. - .9 * band(q.y, 2.42, 2.49, px.y));
    if (door) open *= 1. - band(q.x, bay * .5 - .025, bay * .5 + .025, px.x);
    vec3 col = vec3(.42, .38, .33);
    #ifndef LEAN
    // Two or three panes share one room.
    float wide = bay * (count > 5. ? 3. : 2.), part = floor(at.x / wide), kind = floor(fract(shop.x * 7.3 + part * .37) * 4.);
    vec3 ray = s.ray, o = vec3(at.x - part * wide, at.y, 0.), room = vec3(wide, top - .10, 4.2);
    vec3 hit = (step(0., ray) * room - o) / (sign(ray) * max(abs(ray), 1e-4));
    float far = min(hit.x, min(hit.y, hit.z));
    vec3 e = o + ray * far;
    vec3 wall = mix(vec3(.42, .24, .13), vec3(.40, .37, .32), shop.y);
    float corner = min(min(e.y + .25, room.y + .3 - e.y), min(min(e.x, wide - e.x) + .3 + step(far, hit.z - .001), room.z + .3 - e.z + step(far, min(hit.x, hit.y) - .001)));
    if (far == hit.y) {
      col = ray.y > 0. ? vec3(.20) + 1.7 * lines(e.z + .4, 1.5, .22, px.y) * step(.1, fract(e.x / 1.6)) : vec3(.20, .16, .13) * (.7 + .4 * step(.5, fract(floor(e.x / .6) * .5 + floor(e.z / .6) * .5)));
    } else {
      vec2 p = far == hit.z ? e.xy : vec2(e.z + 9. * step(0., ray.x), e.y);
      float turn = s.seed + part * 3.1;
      if (kind < 2.) {
        // Stocked shelves.
        float shelf = floor(p.y / .44), item = floor(p.x / .17), group = floor(p.x / .85);
        vec3 g = dice(vec2(item, shelf + turn)), range = dice(vec2(group, shelf * 3. + turn));
        vec2 b = vec2(p.x - item * .17, p.y - shelf * .44);
        vec3 pack = mix(range * range * 1.1, g, .25);
        float near = 1. - smoothstep(.08, .24, max(px.x, px.y)), goods = band(b.x, .012, .158, px.x) * band(b.y, .04, .20 + .17 * range.y, px.y);
        col = mix(wall * .40, pack, mix(.55, goods, near)) * (1. - .55 * band(b.y, 0., .035, px.y));
        col *= .55 + .75 * smoothstep(.04, .42, b.y);
        col = mix(col, wall * .5, step(2.62, p.y));
      } else if (kind < 3.) {
        // Panelled dining room with pictures and small wall lamps.
        float slat = lines(p.x, .30, .022, px.x), piece = floor(p.x / 1.5);
        vec3 g = dice(vec2(piece, turn));
        vec2 b = vec2(p.x - piece * 1.5, p.y);
        col = wall * mix(1. - .5 * slat, .38, step(p.y, 1.05));
        float picture = frame(b, vec2(.30, 1.45), vec2(.72 + .4 * g.y, 2.10 + .3 * g.z), px);
        col = mix(col, mix(g * .8, vec3(.75, .68, .5), step(.5, fract(b.y * 3. + b.x * 2. * g.x))) * .8, picture);
        col += wall * 2.4 * exp(-7. * dot(b - vec2(1.32, 2.35), b - vec2(1.32, 2.35)));
      } else {
        // White tiles, steel shelves and a hatch into the bright kitchen.
        vec2 b = vec2(fract(p.x / 2.4) * 2.4, p.y);
        col = vec3(.46, .47, .45) * (1. - .25 * max(lines(p.x, .2, .012, px.x), lines(p.y, .2, .012, px.y)));
        col = mix(col, vec3(1.25, 1.10, .85) * (.7 + .3 * step(.5, dice(vec2(floor(p.x / .3), turn)).x * step(p.y, 1.75) + step(1.75, p.y))), frame(b, vec2(.35, 1.2), vec2(1.85, 2.15), px));
        col = mix(col, vec3(.12, .12, .13), lines(p.x, .37, .17, px.x) * band(p.y, 2.32, 2.62, px.y));
      }
      // Lit menu boards run below the ceiling.
      float board = floor(p.x / 1.1);
      vec3 h = dice(vec2(board, turn + 5.));
      float text = lines(p.y, .17, .07, px.y) * step(fract(p.x * 2.3 + h.x), .7);
      col = mix(col, mix(vec3(1.3, 1.1, .85), h * 1.4, .45) * (1. - .55 * text), band(p.x - board * 1.1, .05, 1.05, px.x) * band(p.y, 2.72, 3.22, px.y) * step(.35, h.z));
      col *= .50 + .85 * exp(-1.1 * (e.y - 2.3) * (e.y - 2.3));
    }
    col *= .35 + .65 * smoothstep(.0, .95, corner);
    // Counter and guests stand half way in.
    float mid = 1.9 / max(ray.z, .05);
    if (mid < far) {
      vec3 m = o + ray * mid;
      float seat = floor(m.x / .95);
      vec3 g = dice(vec2(seat + 7., s.seed + 3.));
      float x = m.x - (seat + .35 + .3 * g.y) * .95, y = m.y - .06 * g.z;
      float head = smoothstep(.13, .10, length(vec2(x, (y - 1.56) * .85)));
      float body = smoothstep(.02, 0., abs(x) - .23 + .12 * smoothstep(1.15, 1.42, y)) * step(y, 1.42);
      float guest = max(head, body) * step(.42, g.x);
      col = mix(col, mix(vec3(.035, .03, .035), g * .20, .5), guest);
      if (m.y < 1.0) col = mix(vec3(.16, .09, .055), vec3(.10, .10, .11), shop.z) * (.6 + .5 * step(.94, m.y));
    }
    // Lamps hang low over the counter.
    float near = 1.2 / max(ray.z, .05);
    if (near < far && s.style != 1) {
      vec3 m = o + ray * near;
      vec2 d = vec2(mod(m.x, 1.35) - .675, m.y - 2.5);
      col = mix(col, vec3(2.8), smoothstep(.17, .13, length(d * vec2(1., 1.25))));
    }
    #else
    // Flat shelves and a counter stand in for the traced room.
    vec2 item = floor(at / vec2(.20, .46)), spot = fract(at / vec2(.20, .46));
    vec3 g = dice(item + s.seed), range = dice(vec2(floor(item.x / 5.), item.y * 3. + s.seed));
    float stock = step(spot.y, .30 + .45 * range.y) * step(.10, spot.x) * step(at.y, 2.42) * step(.35, dice(vec2(floor(id * .5), s.seed)).y);
    col = mix(mix(vec3(.42, .25, .14), vec3(.40, .37, .32), shop.y), mix(range * range, g, .25), stock * .85);
    col *= .40 + .75 * exp(-1.1 * (at.y - 2.3) * (at.y - 2.3));
    #endif
    // Stickers, price lists and opening hours on the pane.
    vec3 sheet = dice(vec2(id * 3. + 1., s.seed + 31.));
    float note = step(.55, sheet.x) * frame(q, vec2(.20, 1.0), vec2(.20 + .4 + .3 * sheet.y, 1.55 + .5 * sheet.z), px);
    col = mix(col, mix(vec3(.8), sheet, .6) * (.35 + .5 * (1. - lines(q.y, .11, .05, px.y))), note * .9);
    w.light += col * lamp * open * power;
    w.paint = mix(w.paint, vec3(.02), open);
    w.rough = mix(.42, .06, open);
    w.bump = s.n;
  }

  // Large video wall. Four slow programmes, dots of light from close up.
  void screenWall(inout Wall w, Side s, vec2 at, vec2 size) {
    vec2 p = (at - .5 * size) / min(size.x, size.y), px = s.px;
    float t = climate.z, pick = mod(float(s.style), 4.);
    vec3 a = s.style < 4 ? vec3(.05, .80, 1.) : vec3(1., .62, .10), b = s.style < 4 ? vec3(1., .08, .52) : vec3(.92, .10, .20), c = vec3(.02, .015, .08);
    vec3 col = c;
    if (pick < .5) {
      float sun = length(p - vec2(0., .02)), cut = step(.0, sin((p.y - t * .05) * 62.) + 1.1 + p.y * 5.);
      col = mix(mix(c, b * .35, smoothstep(.6, -.5, p.y)), mix(b, vec3(1., .75, .25), p.y + .5), smoothstep(.335, .325, sun) * cut);
    } else if (pick < 1.5) {
      float wave = sin(length(p * vec2(1., 1.6)) * 15. - t * 2.2), ring = sin(p.x * 7. + t * .8) * .5 + .5;
      col = mix(a, b, ring) * smoothstep(.0, .5, wave) + c;
    } else if (pick < 2.5) {
      float column = floor(p.x * 16.), high = .5 + .42 * sin(t * (1.1 + .5 * dice(vec2(column, 1.)).x) + column * 1.7);
      col = mix(a, b, p.y + .5) * step(p.y + .5, high) * step(.18, fract(p.x * 16.)) + c;
    } else {
      float stripe = smoothstep(.45, .55, fract((p.x + p.y * .6) * 2.2 - t * .22));
      col = mix(b, a, stripe) * (.55 + .45 * sin(p.y * 6. + t));
    }
    float dots = 1. - .55 * max(lines(at.x, .11, .035, px.x), lines(at.y, .11, .035, px.y));
    w.light = col * dots * (.55 + .75 * s.night);
    w.paint = vec3(.012);
    w.rough = .35;
    w.bump = s.n;
  }

  // Machines on roofs and pavements. 0 condenser, 1 vending machine, 2 switch
  // box, 3 roof plant, 4 slatted crate.
  void gadgetBox(inout Wall w, Side s, vec2 at, vec2 size, vec3 face, vec3 local, vec3 halfSize) {
    vec2 px = s.px, mid = .5 * size;
    if (s.style == 0 && abs(face.y) < .5) {
      vec2 d = at - vec2(min(size.x * .40, size.x * .5), mid.y);
      float r = length(d), full = min(size.x * .36, size.y * .42), wide = max(px.x, px.y);
      float fan = band(r, 0., full, wide);
      float grill = lines(r, .055, .018, wide), blade = .5 + .5 * sin(atan(d.y, d.x) * 5. + r * 3.);
      w.paint = mix(w.paint, mix(vec3(.02) + .05 * blade, vec3(.30), grill), fan);
      w.paint *= 1. - .5 * band(r, full, full + .035, wide);
      w.paint *= 1. - .35 * lines(at.y, .07, .02, px.y) * step(size.x * .80, at.x);
      w.cavity *= 1. - .4 * fan;
    } else if (s.style == 1) {
      float front = step(.5, face.z), night = .35 + .65 * s.night;
      vec2 a = vec2(.10, size.y * .42), b = vec2(size.x - .10, size.y - .12);
      if (front > .5) {
        float window = frame(at, a, b, px);
        vec2 p = (at - a) / (b - a) * vec2(7., 3.), cell = floor(p), q = fract(p);
        vec3 g = dice(cell + s.seed);
        float can = band(q.x, .16, .84, px.x * 8.) * band(q.y, .16, .82, px.y * 3.);
        vec3 col = mix(vec3(.85, .95, 1.), mix(g * g * 1.3, vec3(.9, .15, .12), step(.7, g.z)), can * .9);
        col *= 1. - .5 * band(q.y, 0., .1, px.y * 3.);
        w.light = window * col * 1.5 * night;
        float slot = frame(at, vec2(.18, .22), vec2(size.x - .18, .50), px);
        w.paint = mix(w.paint, vec3(.01), max(window, slot));
        w.light += vec3(.2, 1., .5) * frame(at, vec2(size.x - .34, a.y - .20), vec2(size.x - .20, a.y - .10), px) * night;
        w.rough = mix(.35, .08, window);
      }
    } else if (s.style == 2 && abs(face.y) < .5) {
      float seam = lines(at.x + .01, size.x * .5, .02, px.x) + band(at.y, size.y - .12, size.y - .09, px.y) + band(at.y, .08, .11, px.y);
      float vent = lines(at.y, .06, .025, px.y) * frame(at, vec2(size.x * .1, size.y * .68), vec2(size.x * .4, size.y * .84), px);
      w.paint *= 1. - .65 * min(1., seam + vent);
      vec3 note = dice(vec2(s.seed, floor(at.x / size.x * 2.)));
      float sticker = frame(at, vec2(size.x * (.55 + .2 * note.x), size.y * .4), vec2(size.x * (.70 + .2 * note.x), size.y * .52), px);
      w.paint = mix(w.paint, note, sticker * .8);
    } else if (s.style == 3) {
      if (face.y > .5) {
        vec2 span = vec2(halfSize.x, halfSize.z) * 2., p = local.xz + .5 * span;
        float n = max(1., floor(max(span.x, span.y) / 1.7 + .5)), along = span.x > span.y ? p.x : p.y, across = span.x > span.y ? local.z : local.x;
        float pitch = max(span.x, span.y) / n, r = length(vec2(mod(along, pitch) - .5 * pitch, across)), full = min(pitch, min(span.x, span.y)) * .42;
        float fan = smoothstep(full, full - .04, r);
        w.paint = mix(w.paint, vec3(.02) + .16 * lines(r, .09, .03, .02), fan);
      } else w.paint *= 1. - .55 * lines(at.y, .16, .07, px.y) * frame(at, vec2(.12), size - vec2(.12, .18), px);
    } else if (s.style == 4) {
      float gap = lines(at.y, .16, .035, px.y);
      w.paint *= (1. - .75 * gap) * (.8 + .4 * dice(vec2(floor(at.y / .16), s.seed)).x);
    } else if (s.style == 5) {
      // Glazing of a station roof: warm from outside, dark sky from within.
      vec2 p = abs(face.y) > .5 ? local.xz + halfSize.xz : at, n = abs(face.y) > .5 ? vec2(1.2, 2.1) : vec2(.8, 1.55), cell = floor(p / n);
      px = abs(face.y) > .5 ? max(fwidth(local.xz) * 1.4, vec2(.002)) : px;
      vec3 g = dice(cell + s.seed);
      float bars = max(lines(p.x, n.x, .08, px.x), lines(p.y, n.y, .10, px.y)), pane = 1. - bars;
      float away = smoothstep(.25, .8, max(px.x / n.x, px.y / n.y)), tone = mix(.45 + .75 * g.x * g.x, .70, away);
      vec3 glow = mix(vec3(1., .62, .30), vec3(1., .78, .52), g.y * (1. - away)) * tone * (.10 + .62 * s.night);
      if (face.y < -.3) glow = mix(vec3(.05, .075, .12), vec3(.55, .62, .70), 1. - s.night) * tone;
      w.light = glow * pane;
      w.paint = mix(w.paint, vec3(.03, .035, .04), pane);
      w.rough = mix(w.rough, .12, pane);
      w.cavity *= 1. - .4 * bars;
    }
  }

  // Cab of a train. The windscreen lies on the sloping front, style 1 has
  // the red lamps of a tail.
  void trainNose(inout Wall w, Side s, vec3 local, vec3 face, vec3 tint) {
    vec3 px = max(fwidth(local) * 1.2, vec3(.004));
    float side = abs(local.z), front = smoothstep(.12, .30, face.x);
    float screen = front * band(local.y, 1.42, 2.78, px.y) * band(side, -1., 1.08, px.z) * (1. - band(side, -.03, .03, px.z));
    float door = (1. - front) * band(local.x, .55, 1.35, px.x) * band(local.y, 1.25, 2.25, px.y);
    float belt = band(local.y, .62, .74, px.y), skirt = band(local.y, -1., .34, px.y);
    w.paint = mix(tint, vec3(.03), max(max(screen, door), skirt * .85));
    w.paint = mix(w.paint, vec3(.75, .30, .06), belt);
    w.metal = .2 * (1. - screen);
    w.rough = mix(.28, .05, max(screen, door));
    vec2 lamp = vec2(side - .62, local.y - .98);
    float on = front * smoothstep(.17 + px.z, .13, length(lamp * vec2(.62, 1.)));
    w.light = on * (s.style == 1 ? vec3(1.5, .06, .03) : vec3(2.6, 2.4, 1.95));
    w.light += door * vec3(.9, .85, .7) * (.25 + .75 * smoothstep(1.2, 2.2, local.y)) * (.03 + .4 * s.night) + screen * vec3(.10, .12, .14) * s.night;
    w.bump = s.n;
  }

  // Ballast, sleepers and rails. The width of the slab sets the tracks.
  void trackField(inout Wall w, vec3 local, vec3 halfSize, float px, float night) {
    float n = max(1., floor(halfSize.z / 2.3 + .5)), pitch = 2. * halfSize.z / n, along = local.x + halfSize.x;
    float id = floor((local.z + halfSize.z) / pitch), t = local.z + halfSize.z - (id + .5) * pitch;
    float fine = 1. - smoothstep(.05, .22, px);
    vec3 g = mix(texture(grain, vec2(along, local.z) * .41).rgb, texture(grain, vec2(local.z, -along) * .93 + .37).gbr, .5), k = dice(vec2(floor(along / .62), id));
    vec3 wear = texture(grain, vec2(along * .013, local.z * .09)).rgb;
    w.paint *= (1. + (smoothstep(.30, .70, g.x) - .5) * 1.1 * fine) * (.70 + .6 * wear.g);
    float sleeper = band(abs(t), -1., 1.28, px) * lines(along, .62, .25, px);
    w.paint = mix(w.paint, vec3(.19, .178, .162) * (.75 + .4 * mix(.5, k.x, fine)), sleeper * .9);
    w.paint *= 1. - .45 * exp(-t * t * 9.) * wear.r;
    float foot = band(abs(abs(t) - .75), -1., .11, px), rail = band(abs(abs(t) - .75), -1., .036 + .25 * px, px);
    w.paint = mix(w.paint, vec3(.10, .055, .035), foot * .8);
    w.paint = mix(w.paint, vec3(.62, .64, .66), rail);
    w.rough = mix(.9, .22, rail);
    w.metal = .85 * rail;
    // Dwarf signals and pools of yard light between the tracks.
    float post = (fract(along / 21. + id * .37) - .5) * 21.;
    vec3 colour = mod(id, 3.) < 1. ? vec3(.35, .62, 1.) : mod(id, 3.) < 2. ? vec3(1., .85, .6) : vec3(1., .22, .10);
    vec2 d = vec2(post, abs(t) - .5 * pitch);
    if (n > 2.) w.light += colour * (2.2 * smoothstep(.13 + px, .08, length(d)) + .10 * exp(-2.2 * length(d))) * (.25 + .75 * night);
    w.bump = normalize(vec3((g.y - .5) * .5 * fine * (1. - rail), 1., (g.z - .5) * .5 * fine * (1. - rail)));
    w.cavity = mix(1., .6, foot * (1. - rail));
  }

  // Awnings: 0 broad stripes, 1 plain, 2 short curtain with slits.
  void clothSheet(inout Wall w, Side s, vec3 local, vec3 halfSize, vec3 face) {
    float px = max(s.px.x, .002), along = local.x + halfSize.x;
    if (s.style == 0) w.paint = mix(w.paint, vec3(.62, .58, .50), lines(along, .9, .45, px));
    if (s.style == 2) w.paint *= 1. - .85 * lines(along, .62, .03, px);
    w.paint *= .88 + .12 * sin(along * 7.);
    // Shop light shines through the cloth.
    w.light += w.paint * (face.y > .5 ? .10 : .55) * s.night;
    w.rough = .85;
  }

  // Train side: doors, a band of windows and passengers under white light.
  void carriageWall(inout Wall w, Side s, vec2 at, vec2 size, vec3 tint) {
    vec2 px = s.px;
    float n = max(1., floor(size.x / 4.6 + .5)), bay = size.x / n, id = floor(at.x / bay);
    vec2 q = vec2(at.x - id * bay, at.y);
    vec3 r = dice(vec2(id, s.seed));
    float half2 = bay * .5, door = band(abs(q.x - half2), 0., .68, px.x);
    float low = size.y * .42, high = size.y * .80;
    w.paint = mix(tint, vec3(.50, .52, .54), band(at.y, .22 * size.y, .34 * size.y, px.y));
    w.paint *= 1. - .5 * band(abs(q.x - half2), .66, .70, px.x) - .5 * band(abs(q.x - half2), 0., .015, px.x);
    float pane = max(door * band(abs(abs(q.x - half2) - .33), 0., .20, px.x) * band(at.y, size.y * .36, high, px.y),
      (1. - door) * band(at.y, low, high, px.y) * (1. - lines(q.x + .05, half2 * .5, .10, px.x)));
    float along = at.x + s.ray.x / max(s.ray.z, .08) * 1.1, y = at.y + s.ray.y / max(s.ray.z, .08) * 1.1;
    float seat = floor(along / .92);
    vec3 g = dice(vec2(seat, s.seed + 9.));
    // Rows of seats with some heads and shoulders, in front of the far wall
    // with its windows and a strip of light under the ceiling.
    float x = along - (seat + .5) * .92, foot = size.y * .10, sharp = 1. - smoothstep(.05, .25, px.x);
    float back = smoothstep(.30, .27, abs(x)) * smoothstep(foot + 1.30, foot + 1.24, y + 1.5 * x * x);
    float rest = max(back, smoothstep(foot + .84, foot + .80, y));
    vec2 at2 = vec2(x - .05 * (g.y - .5), y - foot - 1.46 - .07 * g.z);
    float person = max(smoothstep(1., .8, length(at2 / vec2(.105, .14))),
      smoothstep(1., .85, length((at2 + vec2(0., .40)) / vec2(.25, .27)))) * step(.52, g.x);
    vec3 col = mix(vec3(.40, .38, .34), vec3(.50, .47, .42), smoothstep(foot + .9, foot + 2., y));
    col *= 1. - .72 * smoothstep(.36, .32, abs(fract(along / 1.84) - .5)) * band(y, foot + 1.0, foot + 1.85, .03);
    col = mix(col, vec3(1.25, 1.2, 1.1), band(y, size.y * .72, size.y * .76, .03));
    col = mix(col, mix(vec3(.05, .045, .04), mix(vec3(g.y), g, .4) * .14, .6), person * sharp);
    col = mix(col, vec3(.045, .06, .10) * (.7 + .6 * smoothstep(foot + .5, foot + 1.2, y)), rest * sharp * .94);
    w.light = pane * col * vec3(1., .96, .88) * (.07 + .85 * s.night);
    w.paint = mix(w.paint, vec3(.02), pane);
    w.rough = mix(.28, .06, pane);
    w.metal = .25 * (1. - pane);
    w.bump = s.n;
  }

  // Streets of the lower city: lanes, lamps and traffic a long way down.
  void streetPlan(inout Wall w, vec3 site, float px, float night) {
    const float pitch = 42.;
    vec2 g = site.xz / pitch, cell = floor(g), q = (fract(g) - .5) * pitch;
    vec2 lane = pitch * .5 - abs(q);                      // metres from the middle of the nearest street
    float road = max(band(lane.x, -9., 4.2, px), band(lane.y, -9., 4.2, px));
    float walk = max(band(lane.x, -9., 6.6, px), band(lane.y, -9., 6.6, px));
    w.paint = mix(w.paint * .8, mix(vec3(.10, .095, .09), vec3(.022, .023, .026), road), walk);
    float dash = max(band(lane.x, 0., .12, px) * step(.5, fract(site.z / 6.)), band(lane.y, 0., .12, px) * step(.5, fract(site.x / 6.)));
    w.paint = mix(w.paint, vec3(.35), dash * .6 * road);
    // Pools under the lamps, warm in one direction and cool in the other.
    vec2 post = (fract(site.xz / 14.) - .5) * 14.;
    float pool = exp(-dot(post, post) * .045);
    vec3 glow = mix(vec3(1., .50, .20), vec3(.45, .55, 1.), step(lane.x, lane.y) * .55);
    w.light = walk * glow * (.05 + .30 * pool) * night;
    for (int i = 0; i < 2; i++) {
      float off = i == 0 ? lane.x : lane.y, along = i == 0 ? site.z : site.x, row = i == 0 ? q.x : q.y;
      float way = row > 0. ? 1. : -1., id = i == 0 ? cell.x : cell.y;
      float at = along / 17. - way * climate.z * .55 + dice(vec2(id, way + float(i) * 5.)).x * 9., car = fract(at) - .5;
      float beam = exp(-pow((off - 1.9) * 1.5, 2.)) * (exp(-pow(car * 34., 2.)) + .22 * smoothstep(.30, 0., car * way) * step(0., car * way));
      w.light += beam * (way > 0. ? vec3(1.5, 1.35, 1.1) : vec3(1.7, .10, .05)) * step(.35, dice(vec2(floor(at), id)).y) * night;
    }
    w.rough = mix(w.rough, .5, road);
  }

  // The square round a bend. The style names the corner the road turns about.
  void plazaTop(inout Wall w, vec3 local, vec3 halfSize, float px, float night, int style) {
    if (style >= 8) { trackField(w, local, halfSize, px, night); return; }
    vec2 corner = halfSize.xz * vec2((style & 1) == 1 ? 1. : -1., (style & 2) == 2 ? 1. : -1.), d = abs(local.xz - corner);
    float r = length(d), a = atan(d.y, d.x), bend = 2. * halfSize.x - 6., ring = floor(r / 1.1);
    float arc = max(1., floor((ring + .5) * 1.1 * 1.5708 / 1.5)), stone = floor(a / 1.5708 * arc);
    vec3 tone = dice(vec2(ring, stone + 7.));
    float joint = max(lines(r, 1.1, .035, px), lines(a / 1.5708 * arc, 1., .035 / 1.5, px / 1.5));
    w.paint *= (.78 + .34 * tone.x) * mix(1., .62, step(3., mod(ring, 5.))) * (1. - .5 * joint);
    vec3 inside = style < 4 ? vec3(1., .16, .55) : vec3(1., .50, .16), outside = style < 4 ? vec3(.10, .78, 1.) : vec3(.34, .60, 1.);
    float in1 = bend - 6.35, out1 = bend + 6.35, power = .3 + .9 * night;
    vec2 off = abs(vec2(r - in1, r - out1));
    w.light = (inside * band(off.x, -.09, .09, px) + outside * band(off.y, -.09, .09, px)) * 1.9 * power;
    w.light += w.paint * (inside * exp(-off.x * 1.9) + outside * exp(-off.y * 1.9)) * .8 * power;
    // Spots in the floor behind the line, and a still basin round the pivot.
    float beads = floor(out1 * 1.5708 / 1.6), bead = (fract(a / 1.5708 * beads) - .5) * 1.6;
    w.light += outside * smoothstep(.16 + px, .10, length(vec2(bead, r - out1 - 1.6))) * 1.6 * power;
    float rim = bend - 9.;
    if (rim > 2.) {
      float water = smoothstep(rim + px, rim - px, r);
      w.paint = mix(w.paint * (1. + .5 * band(r, rim, rim + .5, px)), vec3(.006, .012, .018), water);
      w.rough = mix(w.rough, .03, water);
      vec2 g = local.xz / 2.6, cell = floor(g);
      vec3 k = dice(cell + 3.);
      vec2 q = (g - cell - .3 - .4 * k.xy) * 2.6 + .12 * sin(climate.z * .5 + k.z * 40.);
      float bowl = step(.45, k.z) * water;
      w.light += bowl * mix(vec3(1., .55, .22), inside, step(.8, k.z)) * (1.8 * smoothstep(.17 + px, .11, length(q)) + .20 * exp(-2.4 * length(q))) * power;
      vec2 wave = texture(grain, local.xz * .06 + climate.z * vec2(.004, .003)).rg - .5;
      w.bump = normalize(mix(w.bump, vec3(wave.x * .10, 1., wave.y * .10), water));
      w.cavity = mix(w.cavity, 1., water);
    }
  }
`;

// Runs after the common surface has set paint, rough and bump.
export const cityBranch = f => `
  if (kind >= ${f.flats} && kind <= ${f.plaza}) {
    Wall wall = Wall(diffuseColor.rgb, vec3(0.), bump, rough, 0., cavity);
    vec2 extent = 2. * vec2(abs(face.x) > .5 ? vHalf.z : vHalf.x, vHalf.y), at = facade + .5 * extent;
    Side side = Side(toFace, face, vec3(dot(viewLocal, toFace), viewLocal.y, max(.03, -dot(viewLocal, face))),
      max(2. * fwidth(facade), vec2(.002)), seed, 1. - climate.w, vTag.w);
    if (kind == ${f.streets}) streetPlan(wall, vSite, max(.02, length(fwidth(vSite.xz)) * .7), side.night);
    else if (kind == ${f.plaza}) { if (face.y > .5) plazaTop(wall, vLocal, vHalf, max(.01, length(fwidth(vLocal.xz)) * .7), side.night, side.style); }
    else if (kind == ${f.lantern}) {
      // Paper around a lamp: brightest where it faces the eye, with wire ribs.
      float towards = max(0., dot(-normalize(vAirRay), normalize(vFrame * vFace)));
      float up = vLocal.y / vHalf.y * .5, rib = .82 + .18 * cos(up * 44.);
      towards = smoothstep(0., 1., towards);
      float cap = smoothstep(.40, .43, abs(vLocal.y) / (2. * vHalf.y));
      wall.light = mix(vColor.rgb * (.16 + 1.95 * towards * towards) * rib * (.45 + .62 * side.night), vec3(0.), cap);
      wall.paint = mix(vColor.rgb * .5, vec3(.03), cap);
      wall.rough = .7;
    }
    else if (kind == ${f.gadget}) gadgetBox(wall, side, at, extent, face, vLocal, vHalf);
    else if (kind == ${f.cloth}) clothSheet(wall, side, vLocal, vHalf, face);
    else if (kind == ${f.carriage} && !boxy) trainNose(wall, side, vLocal, face, vColor.rgb);
    else if (walls) {
      if (kind == ${f.flats}) flatsWall(wall, side, at, extent);
      else if (kind == ${f.shop}) shopWall(wall, side, at, extent);
      else if (kind == ${f.tower}) towerWall(wall, side, at, extent, vColor.rgb);
      else if (kind == ${f.brickwork}) brickWall(wall, side, at, extent);
      else if (kind == ${f.carriage}) carriageWall(wall, side, at, extent, vColor.rgb);
      else screenWall(wall, side, at, extent);
    }
    diffuseColor.rgb = wall.paint;
    light = wall.light;
    bump = wall.bump;
    rough = wall.rough;
    metal = wall.metal;
    cavity = wall.cavity;
  }`;
