// The browser loader and the portal's script-src policy must agree on the exact file.
export const CRAZYGAMES_SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

// Only the entry path selects a platform, regardless of query or embedding.
export function getPlatformProfile(pathname = location.pathname) {
  return pathname === '/crazygames' || pathname === '/crazygames/'
    ? 'crazygames'
    : 'web';
}

export function backendMode(value) {
  if (!value) return 'online';
  if (!['online', 'solo', 'web-only'].includes(value)) throw Error('GAME_BACKEND: online, web-only, solo');
  return value;
}

// A runtime restriction can narrow a static build, never re-enable its backend.
export function configureEntry(html, value) {
  const mode = backendMode(value);
  if (mode === 'online' || html.includes('data-backend="solo"')) return html;
  if (html.includes('data-backend="web-only"'))
    return html.replace('data-backend="web-only"', 'data-backend="' + mode + '"');
  return html.replace('<html ', '<html data-backend="' + mode + '" ');
}
