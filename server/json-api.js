import { isIP } from 'node:net';

export const problem = (status, message) => Object.assign(new Error(message), { status });

export function bearerKey(req) {
  return /^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization ?? '')?.[1];
}

export async function readBody(req, max) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw problem(415, 'Bitte JSON senden.');
  if (Number(req.headers['content-length']) > max)
    throw problem(413, 'Die Daten sind zu groß.');
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > max) throw problem(413, 'Die Daten sind zu groß.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

export async function readJson(req, max) {
  const raw = await readBody(req, max);
  try { return JSON.parse(raw.toString()); }
  catch { throw problem(400, 'Ungültiges JSON.'); }
}

// Caddy replaces X-Forwarded-For with the direct client by default. Never
// trust arbitrary chains or a header from a different/unconfigured peer.
export function clientAddress(req, trusted = process.env.TRUSTED_PROXY_IP) {
  const peer = req.socket.remoteAddress?.replace(/^::ffff:/, '');
  const value = req.headers?.['x-forwarded-for'];
  return trusted && peer === trusted && isIP(value) ? value : peer;
}

export function jsonEndpoint(label, isWrite, handle, ownerOf) {
  const rates = new Map();
  let pending = 0;
  function allow(ip, write, factor = 1) {
    const now = Date.now();
    if (rates.size >= 4096) {
      for (const [key, entry] of rates) if (entry.end <= now) rates.delete(key);
      if (!rates.has(ip) && rates.size >= 4096) return false;
    }
    let entry = rates.get(ip);
    if (!entry || entry.end <= now) {
      entry = { end: now + 60000, reads: 0, writes: 0 };
      rates.set(ip, entry);
      // Also forget an idle peer after its window, even on a quiet server.
      setTimeout(() => {
        if (rates.get(ip) === entry) rates.delete(ip);
      }, 60000).unref();
    }
    return write ? ++entry.writes <= 48 * factor : ++entry.reads <= 360 * factor;
  }
  return async (req, res, url) => {
    function json(status, object) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(object));
    }
    pending++;
    try {
      const ip = clientAddress(req);
      const write = isWrite(req, url);
      // Separate only server-issued identities. Keep an aggregate ceiling
      // for shared addresses and a single anonymous bucket per address.
      const owner = ownerOf?.(bearerKey(req));
      if (pending > 32 || !allow('ip:' + ip, write, 8) ||
          !allow(owner ? 'guest:' + owner : 'anonymous:' + ip, write))
        throw problem(429, 'Zu viele Anfragen. Bitte kurz warten.');
      json(200, await handle(req, url, res));
    } catch (error) {
      if (res.destroyed) return;
      if (!req.complete) res.setHeader('Connection', 'close');
      if (!error.status) console.error(label, 'Interner Fehler');
      json(error.status || 500, { error: error.status ? error.message : label + ' derzeit nicht verfügbar.' });
    } finally {
      pending--;
    }
  };
}
