import { transaction } from './cases.js';

const batchSize = 16;
const hour = 3600000;

// Only the next deadline is needed. A 29 February anniversary falls on
// 28 February in a non-leap year, at the same UTC time.
export function guestExpiry(now = Date.now()) {
  const date = new Date(now);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + 24);
  if (date.getUTCDate() !== day) date.setUTCDate(0);
  return date.getTime();
}

export function migrateGuestRetention(db, version) {
  if (version >= 8) return;
  // Earlier versions did not record guest activity. Old publications and
  // race results cannot establish that the owner has stopped playing.
  db.exec('ALTER TABLE guests ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0');
  db.prepare('UPDATE guests SET expires_at=?').run(guestExpiry());
  db.exec(`
    CREATE INDEX guest_expiry ON guests(expires_at);
    CREATE INDEX guest_votes ON community_votes(owner);
    CREATE INDEX guest_results ON results(owner);
    CREATE INDEX reported_run ON reported_runs(run);
    PRAGMA user_version=8;
  `);
}

export function guestRetention(db, eraseGuest) {
  const renew = db.prepare('UPDATE guests SET expires_at=? WHERE owner=? AND expires_at<?');
  const due = db.prepare('SELECT owner FROM guests WHERE expires_at<=? ORDER BY expires_at LIMIT ?');
  function renewGuest(owner, deadline = guestExpiry()) {
    renew.run(deadline, owner, deadline);
  }
  function purgeInactiveGuests(connected = []) {
    return transaction(db, () => {
      const now = Date.now(), deadline = guestExpiry(now);
      for (const owner of connected) renewGuest(owner, deadline);
      // Select and erase under the same write lock. Never queue credentials
      // or a stale list of candidates between batches.
      const owners = due.all(now, batchSize).map(row => row.owner);
      for (const owner of owners) eraseGuest(owner);
      return owners;
    });
  }
  return { renewGuest, purgeInactiveGuests };
}

export function startGuestCleanup(store, rooms, refreshRooms) {
  let timer;
  function sweep(continuation = false) {
    let more = false;
    try {
      const connected = new Set();
      if (!continuation) {
        for (const room of rooms.values())
          for (const slot of room.slots.values()) if (slot.ws) connected.add(slot.owner);
      }
      const removed = store.purgeInactiveGuests(connected);
      for (const target of removed) refreshRooms({ scope: 'driver', target, action: 'erase' });
      more = removed.length === batchSize;
    } catch {
      console.error('Inaktive Gastprofile konnten nicht bereinigt werden.');
    }
    // Yield to races and new requests between batches, including on restart.
    timer = setTimeout(sweep, more ? 25 : hour, more).unref();
  }
  sweep();
  return () => clearTimeout(timer);
}
