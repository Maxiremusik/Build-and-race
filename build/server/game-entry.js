export function backendMode(value) {
  if (!value) return 'online';
  if (value !== 'online' && value !== 'solo') throw Error('GAME_BACKEND: online, solo');
  return value;
}

// A deployment can also disable online features in an existing online build.
export function configureEntry(html, value) {
  if (backendMode(value) === 'online' || html.includes('data-backend="solo"')) return html;
  return html.replace('<html ', '<html data-backend="solo" ');
}
