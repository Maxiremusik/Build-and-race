export const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
export const randomId = (length = 16) => hex(crypto.getRandomValues(new Uint8Array(length)));
