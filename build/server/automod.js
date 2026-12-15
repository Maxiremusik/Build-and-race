import { createHash } from 'node:crypto';
import { inspectName } from './names.js';

// Hold only the upload, never the shared geometry. Otherwise a malicious
// rename of a copy could take someone else's course or a series board offline.
export function autoMod(db) {
  const current = db.prepare('SELECT signature,approved FROM automod WHERE track_id=?');
  const remove = db.prepare('DELETE FROM automod WHERE track_id=?');
  const hold = db.prepare('INSERT INTO automod(track_id,signature,reason) VALUES(?,?,?)');
  const report = db.prepare("INSERT INTO reports(kind,target,label,created) VALUES('automod',?,?,?)");
  const hidden = db.prepare('SELECT 1 FROM held_tracks WHERE owner=? AND layout=?');
  function inspect(author, name) {
    const title = inspectName(name, true);
    const driver = inspectName(author);
    const reason = title.flagged ? 'title' : driver.flagged ? 'author' : null;
    return {
      name: title.name, author: driver.flagged ? 'Gastfahrer' : driver.name,
      reason, label: reason === 'author' ? driver.name : title.name,
      signature: reason && createHash('sha256').update(JSON.stringify([name, author])).digest('hex'),
    };
  }
  // Called inside the same transaction as the upsert. A changed submission
  // always gets a new case ID so a stale review cannot clear its replacement.
  function evaluate(id, check) {
    const previous = current.get(id);
    if (previous && previous.signature === check.signature) return !previous.approved;
    if (previous) remove.run(id);
    if (!check.reason) return false;
    hold.run(id, check.signature, check.reason);
    report.run(String(id), check.label, Date.now());
    return true;
  }
  return { inspect, evaluate, pending: (owner, layout) => !!hidden.get(owner, layout) };
}
