// The browser loader and the portal's script-src policy must agree on the exact file.
export const CRAZYGAMES_SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

// Only the entry path selects a platform, regardless of query or embedding.
export function getPlatformProfile(pathname = location.pathname) {
  return pathname === '/crazygames' || pathname === '/crazygames/'
    ? 'crazygames'
    : 'web';
}
