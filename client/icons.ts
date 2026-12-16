const paths: Record<string, string> = {
  rotate: '<rect x="4" y="7" width="16" height="10" rx="2"/><path d="M16 11v2M3 4a10 10 0 0 1 12-1M21 20a10 10 0 0 1-12 1"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
  like: '<path d="M3 10h4v11H3zm4 1 6-8c2 0 3 1 2 4l-1 3h5c2 0 2 2 2 3l-2 6c0 1-1 2-3 2h-5l-4-2"/>',
  dislike: '<path transform="rotate(180 12 12)" d="M3 10h4v11H3zm4 1 6-8c2 0 3 1 2 4l-1 3h5c2 0 2 2 2 3l-2 6c0 1-1 2-3 2h-5l-4-2"/>',
  podium: '<path d="M3 20v-7h6v7m0 0V7h6v13m0-10h6v10M2 20h20"/>',
  flag: '<path d="M4 21V4m0 1c5-4 10 4 16 0v11c-6 4-11-4-16 0"/><path d="M8 5v5h5V7m0 3v5h5v-5m-10 4v2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  wheel:
    '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.5"/><path d="m3 10 6.5 2.5L12 21l2.5-8.5L21 10"/>',
  people:
    '<circle cx="9" cy="8" r="3.1"/><path d="M2 20v-2a7 7 0 0 1 14 0v2zM16 5a3.2 3.2 0 1 1 0 6m2 3a5.5 5.5 0 0 1 4 5"/>',
  stack: '<path d="m2 9 10-6 10 6-10 6zM2 13l10 6 10-6M2 17l10 6 10-6"/>',
  timer:
    '<circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 0v4m6 2 2-2m-8 8 3-4"/>',
  track:
    '<path d="m4 17 5-12q1-2 4-1l6 3q3 2 1 4l-4 5q-2 2-4 0l-2-2-3 6q-4 3-3-3z"/>',
  car: '<path d="m3 13 2-6h14l2 6v6h-3v-2H6v2H3zm0 0h18M6 15h2m8 0h2"/>',
  settings:
    '<path d="m10 3 4 0 1 2 2 1 2-.3 2 3-1.5 2v2l1.5 2-2 3-2-.3-2 1-1 2h-4l-1-2-2-1-2 .3-2-3 1.5-2v-2L3 9l2-3 2 .3 2-1z"/><circle cx="12" cy="12" r="3"/>',
  full: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  refresh: '<path d="M20 5v5h-5M4 19v-5h5M5 8a8 8 0 0 1 15 2M4 14a8 8 0 0 0 15 2"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  camera: '<path d="m8 7 2-3h4l2 3h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/>',
  go: '<path d="M5 19 19 5M6 5h13v13"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  play: '<path d="m6 3 14 9-14 9z" fill="currentColor" stroke="none"/>',
  star: '<path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 18l-5.8 2.9 1.1-6.5-4.7-4.6 6.5-.9Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  user: '<circle cx="12" cy="7.5" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  down: '<path d="m5 8 7 7 7-7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zm13 0 6 6m0-6-6 6"/>',
  sound:
    '<path d="M3 9h4l5-4v14l-5-4H3zm13-2a6 6 0 0 1 0 10m3-13a10 10 0 0 1 0 16"/>',
  road: '<path d="m6 3-4 18M18 3l4 18M12 3v4m0 3v4m0 4v3"/>',
  headset: '<path d="M6 6h12c1.8 0 2.6.9 3 2.6l1 5.4c.3 2-1 3.7-3 3.7h-3c-1 0-1.6-.5-2.3-1.4l-.9-1.1a1 1 0 0 0-1.6 0l-.9 1.1C9.6 17.2 9 17.7 8 17.7H5c-2 0-3.3-1.7-3-3.7l1-5.4C3.4 6.9 4.2 6 6 6Z"/><path d="M6.5 10h3m5 0h3"/>',
};
export function icon(name: string, size = 20) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
    (paths[name] || '') +
    '</svg>'
  );
}
