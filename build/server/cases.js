import { problem } from './json-api.js';

export const kinds = ['driver', 'title', 'layout', 'automod', 'erasure'];

export function scopeOf({ kind, target }) {
  if (kind === 'driver' || kind === 'erasure') return 'driver';
  if (kind === 'automod' || target.startsWith('upload-')) return 'upload';
  return 'layout';
}

// Shared by both operator interfaces. An erasure request remains open even
// when the guest's public entries have already been removed.
export function actionsFor(kind, restriction) {
  if (kind === 'erasure') return ['dismiss', 'erase'];
  if (kind === 'automod') return ['restore', 'anonymize', 'remove'];
  if (restriction?.state === 'removed') return ['dismiss'];
  const actions = restriction?.state === 'hidden' ? ['restore'] : ['dismiss', 'hide'];
  if (kind !== 'layout' && !restriction?.permanent) actions.push('anonymize');
  return [...actions, 'remove'];
}

export function caseList(db, filters, erasure = true) {
  const { kind, status, from, until, number, after = 0, offset = 0 } = filters;
  const where = ['r.id > ?'], values = [after];
  const invalid = () => problem(400, 'Bitte Filter und Fallnummer prüfen.');
  if (![after, offset].every(n => Number.isSafeInteger(n) && n >= 0)) throw invalid();
  if (!erasure) where.push("r.kind!='erasure'");
  if (kind === 'manual') where.push("r.kind IN ('driver','title','layout')");
  else if (kind) {
    if (!kinds.includes(kind)) throw invalid();
    where.push('r.kind=?');
    values.push(kind);
  }
  if (status) {
    if (!['open', 'hidden', 'held'].includes(status)) throw invalid();
    where.push(status === 'held' ? "r.kind='automod'" : status === 'hidden'
      ? "s.state='hidden' AND r.kind!='automod'"
      : "coalesce(s.state,'')!='hidden' AND r.kind!='automod'");
  }
  for (const [field, value] of [['r.id=', number], ['r.created>=', from], ['r.created<', until]]) {
    if (value == null) continue;
    if (!Number.isSafeInteger(value) || value < 0) throw invalid();
    where.push(field + '?');
    values.push(value);
  }
  const reports = db.prepare(`SELECT r.id,kind,label,created,
    CASE WHEN kind='automod' THEN 'hidden' ELSE state END AS state FROM reports r
    LEFT JOIN restrictions s ON r.target=s.target AND s.scope=CASE
      WHEN kind='driver' THEN 'driver' WHEN kind='title' AND r.target LIKE 'upload-%' THEN 'upload'
      WHEN kind IN ('title','layout') THEN 'layout' END
    WHERE ${where.join(' AND ')} ORDER BY r.created,r.id LIMIT 51 OFFSET ?`).all(...values, offset);
  return { reports: reports.slice(0, 50), more: reports.length > 50 };
}

export function decisionLog(db) {
  const insert = db.prepare('INSERT INTO decisions(created,scope,action,outcome,reference) VALUES(?,?,?,?,?)');
  const prune = db.prepare('DELETE FROM decisions WHERE created < ?');
  function purge() { prune.run(Date.now() - 30 * 86400000); }
  purge();
  // Keep a case number or a short digest of a random internal object ID.
  // Never record a target, request payload, receipt, credential or error text.
  function record(scope, action, outcome, reference = null) {
    insert.run(Date.now(), scope, action, outcome, reference);
  }
  return { purge, record };
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
