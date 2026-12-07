const paths = {
  landscape: 'M3 4h18v16H3zM3 16l5-6 4 5 3-3 6 6M15 8h1',
  publish: 'M12 15V3m-5 5 5-5 5 5M4 15v6h16v-6',
  exit: 'M10 4H4v16h6M8 12h13m-5-5 5 5-5 5',
  blocks: 'm3 8 6-3 6 3-6 3zM3 8v6l6 3 6-3V8M9 11v6m3 0 5 3 5-3v-6l-5-3',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  top: 'm3 6 9-4 9 4-9 4zM3 12l9 4 9-4M3 18l9 4 9-4',
  move: 'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4',
  select: 'm5 3 14 10-7 1-4 7z',
  multi: 'M4 3h6v6H4zM14 3h6v6h-6zM4 13h6v6H4zm10 4 3 3 5-7',
  rotate: 'M4 10a8 8 0 1 1 1 8m-1-8V4m0 6h6',
  rotateRight: 'M20 10a8 8 0 1 0-1 8m1-8V4m0 6h-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  trash: 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M9 10v7m6-7v7',
  duplicate: 'M8 8h13v13H8zM4 16H3V3h13v1',
  undo: 'm8 3-5 5 5 5M3 8h11a7 7 0 0 1 0 14',
  redo: 'm16 3 5 5-5 5m5-5H10a7 7 0 0 0 0 14',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0m-1 5 6 6',
  star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  play: 'm7 3 13 9-13 9z',
  check: 'm3 12 6 6L21 6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3c-1 1-1 1-1 3m0 3h.01',
  down: 'm5 9 7 7 7-7',
  close: 'm5 5 14 14M19 5 5 19',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M8 13h8m-8 4h6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 5v7l4 2',
  flag: 'M5 22V3m0 0c6-4 8 4 15 0v10c-7 4-9-4-15 0',
  menu: 'M3 6h18M3 12h18M3 18h18',
};
export function icon(name) {
  return (
    '<svg class="ed-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    (paths[name] || paths.blocks) +
    '"/></svg>'
  );
}

// Isometric catalogue diagrams. Tile types use the same orientation as their +Z sockets.
export function tilePreview(def) {
  const label = (def.id + ' ' + def.name).toLowerCase();
  const color =
    {
      Effekte: '#79dac0',
      Hindernisse: '#ff9e67',
      Tore: '#a2c9ef',
      Höhenbau: '#e6bd85',
    }[def.category] || '#c1c4bd';
  const obstacle = def.category === 'Hindernisse',
    effect = def.category === 'Effekte';
  let path = 'M-26 0H26';
  if (/kurve|curve|bend|u-turn|hairpin/.test(label))
    path = /eng|turn|hairpin/.test(label)
      ? 'M-26 9h21a10 10 0 1 0 0-20h-21'
      : /45/.test(label)
        ? 'M-26 0h18q8 0 14-5l16-13'
        : 'M-26 0h19q10 0 10-11v-13';
  if (def.sideSpan) {
    const up = def.sideSpan > 0 ? -1 : 1;
    const r = Math.abs(def.sideSpan) >= 2 ? 24 : 18;
    path =
      'M-26 0h' +
      (27 - r) +
      'q' +
      r +
      ' 0 ' +
      r +
      ' ' +
      up * r +
      'v' +
      up * (26 - r);
  }
  if (def.id.startsWith('diagonal')) {
    const sign = def.sideSpan > 0 ? -1 : 1;
    path =
      'M-25 ' +
      -sign * 13 +
      'q7 0 13 ' +
      6 * sign +
      'l13 ' +
      13 * sign +
      'q7 ' +
      7 * sign +
      ' 15 ' +
      7 * sign +
      'h9';
  }
  if (def.id.startsWith('esses')) {
    const sign = def.sideSpan > 0 ? -1 : 1;
    path =
      'M-26 0c10 0 12 ' +
      15 * sign +
      ' 25 ' +
      15 * sign +
      's17 ' +
      -15 * sign +
      ' 27 ' +
      -15 * sign;
  }
  if (/cross|kreuz/.test(label)) path += 'M0 -24v48';
  if (/fork|merge|abzweig|mündung|zusammen/.test(label))
    path += 'M-10 0Q1 0 13-15l9-8';
  const wide = /breit|wide/.test(label)
    ? 25
    : /schmal|narrow/.test(label)
      ? 10
      : 17;
  let detail = '';
  if (effect || obstacle) {
    if (/boost|förder|conveyor|jump.?pad|sprungpad/.test(label))
      detail =
        '<path d="m-7-6 5 6-5 6m8-12 5 6-5 6" fill="none" stroke="' +
        color +
        '" stroke-width="3"/>';
    else if (/ice|eis|gravel|schotter|brake|brems|danger|gefahr/.test(label))
      detail =
        '<path d="M-12-7v14m6-14v14M0-7v14m6-14v14m6-14v14" stroke="' +
        color +
        '" stroke-width="3"/>';
    else if (/poller|bollard|bumper/.test(label))
      detail =
        '<g fill="' +
        color +
        '" stroke="#333d40"><circle cx="-8" cy="0" r="4"/><circle cx="1" cy="-4" r="4"/><circle cx="8" cy="3" r="4"/></g>';
    else if (/balken|spinner|rotor|fan|ventilator/.test(label))
      detail =
        '<g stroke="' +
        color +
        '" stroke-width="5"><path d="m-10-9 20 18m-19 0L9-9"/></g><circle r="3" fill="#333"/>';
    else
      detail =
        '<path d="M-7 9V-8L6-15V2Z" fill="' +
        color +
        '" stroke="#303b3b" stroke-width="2"/>';
  } else if (/start|ziel|finish|check|tunnel|gate/.test(label))
    detail =
      '<path d="M-5 8v-14l7-7h5v15" fill="none" stroke="' +
      color +
      '" stroke-width="4"/>';
  else if (/spring|sprung|ramp|steig|gefäll|slope|übergang/.test(label))
    detail =
      '<path d="m-14 6 26-13v13z" fill="' + color + '" stroke="#64675e"/>';
  else if (/brück|bridge|leitplanke|rail/.test(label))
    detail =
      '<path d="M-22-10h44m-44 20h44" stroke="' +
      color +
      '" stroke-width="3"/>';
  return (
    '<svg viewBox="0 0 76 52" aria-hidden="true" class="ed-thumb"><path d="m5 32 33-17 33 17-33 17z" fill="#11191a" opacity=".48"/><g transform="translate(38 27) matrix(.85,-.4, .62,.46,0,0)"><path d="' +
    path +
    '" fill="none" stroke="#798184" stroke-width="' +
    (wide + 4) +
    '"/><path d="' +
    path +
    '" fill="none" stroke="#485254" stroke-width="' +
    wide +
    '"/><path d="' +
    path +
    '" fill="none" stroke="#ddd9bc" stroke-width="1.7" stroke-dasharray="5 5"/>' +
    detail +
    '</g></svg>'
  );
}
