// An embedded browser can silently ignore a write. Treat that like a blocked
// store, keeping the caller's session fallback and the original quota errors.
export function writeChecked(storage, key, value) {
  if (value === null) storage.removeItem(key);
  else storage.setItem(key, value);
  if (storage.getItem(key) !== value) throw Error('Speicherung nicht bestätigt.');
}
