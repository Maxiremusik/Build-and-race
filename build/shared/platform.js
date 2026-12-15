// Only the entry path selects a platform, regardless of query or embedding.
export function getPlatformProfile(pathname = location.pathname) {
  return pathname === '/crazygames' || pathname === '/crazygames/'
    ? 'crazygames'
    : 'web';
}
