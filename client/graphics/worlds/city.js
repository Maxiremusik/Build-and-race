const colors = ['#313658', '#3d4559', '#514264', '#2d4155'];

function highRise(b, x, z, width, height, futuristic) {
  const i = Math.floor(b.random() * 4);
  const glass = futuristic ? ['#204863', '#235b70', '#154665', '#31425e'][i] : colors[i];
  const trim = futuristic ? (i === 1 ? '#a28fff' : '#6be2ff') : (i < 2 ? '#fc6e96' : '#8abacc');
  const w = width, d = width * .85;
  b.site(x, -33, z, 0);
  b.box(glass, 0, height / 2, 0, w, height, d, futuristic ? 'office' : 'windows');
  b.box('#4a5063', 0, height + .45, 0, w + .65, .93, d + .65, 'metal');
  if (futuristic) {
    const tier = height * (.14 + .04 * i);
    b.box('#275771', 0, height + tier / 2, 0, .71 * w, tier, .73 * d, 'office');
    b.box(trim, 0, height + tier, 0, .72 * w, .56, .74 * d, 'light');
    for (const side of [-1, 1]) {
      b.box('#456276', side * w * .48, height / 2, side * d * .48, 1.58, height + 2.9, 1.58, 'metal');
      b.box(trim, side * w * .48, height * .61, side * (d * .48 + .8),
        .48, height * .72, .16, 'light');
    }
    b.detail(() => {
      if (i === 0)
        for (let y = 21; y < height; y += 12)
          b.box('#44829b', 0, y, 0, w + .6, .62, d + .6, 'glass');
      for (const side of [-1, 1])
        b.box(trim, side * (w / 2 + .08), height * .56, -side * d * .46,
          .17, height * .76, .37, 'light');
    });
  } else {
    b.box('#454962', -2, height + 2, .6, w * .72, 3.6, d * .48);
    if (i === 1) b.box(trim, 0, height - 1.47, 0, w + .35, .44, d + .35, 'light');
  }
  if (i === 2) {
    b.box('#747280', 3, height + 6, 1, .37, 18, .37);
    b.box('#ff5640', 3, height + 15, 1, .58, .76, .58, 'light');
  }
}

// Full skyline beyond the perimeter and a second row in the larger blocks.
// Keep open corridors through the centre for the elevated train and flyovers.
export function city(b, express) {
  b.site(0, 0, 0, 0);
  b.shape('plane', '#202438', 0, -33, 0, 2400, 1, 2400);
  for (let i = 0; i < 63; i++) {
    const angle = 2.4 * i, r = 430 + b.random() * 200;
    highRise(b, Math.cos(angle) * r, Math.sin(angle) * r,
      21 + b.random() * 26, 70 + b.random() * (express ? 230 : 92), express);
  }
  for (let i = -7; i <= 7; i++)
    for (let j = -7; j <= 7; j++) {
      const x = i * 47 + 11, z = j * 47 + 1;
      const w = 19 + b.random() * 15;
      if (!b.clear(x, z, w + (express ? 9 : 34))) continue;
      if (express && (Math.hypot(x - 90, z + 144) < 31 || Math.abs(z - 236) < 27 || Math.abs(z + 204) < 26 && x < 15 ||
          Math.abs(z - 144) < 26 || Math.abs(x + 148) < 21)) continue;
      highRise(b, x, z, w, 48 + b.random() * (express ? 109 : 48), express);
    }
}
