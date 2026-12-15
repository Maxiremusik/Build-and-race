import { autoMod } from './automod.js';

// Both pre-release schema 5 variants used different table names. Upgrade
// either one in the same transaction and retain the greatest retired ID.
export function migrateModeration(db, version) {
  if (version >= 6) return;
  const alternate = version === 5 && db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='moderation_reports'").get();
  if (version < 5) db.exec(`
    ALTER TABLE best_runs ADD COLUMN report_id TEXT;
    UPDATE best_runs SET report_id=lower(hex(randomblob(16)));
  `);
  db.exec(`
    DROP VIEW IF EXISTS visible_tracks;
    DROP VIEW IF EXISTS visible_runs;
    CREATE UNIQUE INDEX IF NOT EXISTS run_reports ON best_runs(report_id);
    CREATE TABLE IF NOT EXISTS publication_ids(last_id INTEGER NOT NULL);
    INSERT INTO publication_ids SELECT coalesce(max(id),0) FROM community_tracks
      HAVING NOT EXISTS (SELECT 1 FROM publication_ids);
    CREATE TRIGGER IF NOT EXISTS remember_publication AFTER INSERT ON community_tracks
      BEGIN UPDATE publication_ids SET last_id=max(last_id,new.id); END;
    CREATE TABLE IF NOT EXISTS restrictions(
      scope TEXT, target TEXT, state TEXT NOT NULL, PRIMARY KEY(scope,target)
    );
    ALTER TABLE restrictions ADD COLUMN permanent INTEGER NOT NULL DEFAULT 0;
    UPDATE restrictions SET permanent=1 WHERE state='anonymous';
    CREATE TABLE IF NOT EXISTS reports(
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, target TEXT NOT NULL,
      label TEXT, track TEXT, created INTEGER NOT NULL, UNIQUE(kind,target)
    );
    ALTER TABLE reports ADD COLUMN receipt TEXT;
    ALTER TABLE reports ADD COLUMN uploader TEXT;
    UPDATE reports SET receipt=lower(hex(randomblob(16))) WHERE kind='erasure';
    CREATE TABLE automod(
      track_id INTEGER PRIMARY KEY REFERENCES community_tracks(id) ON DELETE CASCADE,
      signature TEXT NOT NULL, reason TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0
    );
    CREATE TRIGGER clear_review AFTER DELETE ON automod BEGIN
      DELETE FROM reports WHERE kind='automod' AND target=CAST(old.track_id AS TEXT);
    END;
    CREATE VIEW held_tracks AS SELECT t.* FROM community_tracks t
      JOIN automod a ON a.track_id=t.id WHERE a.approved=0;
    CREATE VIEW available_tracks AS SELECT t.*, coalesce(a.approved=0,0) AS hidden
      FROM community_tracks t LEFT JOIN automod a ON a.track_id=t.id
      WHERE owner NOT IN (SELECT target FROM restrictions WHERE scope='driver' AND state!='anonymous')
        AND layout NOT IN (SELECT target FROM restrictions WHERE scope='layout' AND state!='anonymous');
    CREATE VIEW visible_tracks AS SELECT * FROM available_tracks WHERE NOT hidden;
    CREATE VIEW visible_runs AS SELECT * FROM best_runs r
      WHERE owner NOT IN (SELECT target FROM restrictions WHERE scope='driver' AND state!='anonymous')
        AND (official(layout) OR (
          layout NOT IN (SELECT target FROM restrictions WHERE scope='layout' AND state!='anonymous')
          AND NOT EXISTS (SELECT 1 FROM held_tracks h WHERE h.owner=r.owner AND h.layout=r.layout)));
  `);
  if (alternate) db.exec(`
    UPDATE publication_ids SET last_id=max(last_id,(SELECT last_id FROM retired_tracks));
    INSERT INTO restrictions SELECT 'driver',owner,CASE WHEN hidden THEN 'hidden' ELSE state END,
      state='anonymous' FROM moderated_drivers WHERE hidden OR state!='open';
    INSERT INTO restrictions SELECT 'layout',layout,CASE WHEN hidden THEN 'hidden' ELSE state END,
      state='anonymous' FROM moderated_layouts WHERE hidden OR state!='open';
    INSERT OR IGNORE INTO reports(kind,target,label,track,created,receipt,uploader)
      SELECT CASE WHEN kind='deletion' THEN 'erasure' ELSE kind END,
      CASE WHEN kind IN ('driver','deletion') THEN owner ELSE layout END,
      label,track,created_at,CASE WHEN kind='deletion' THEN id END,
      CASE WHEN kind IN ('title','layout') THEN owner END
      FROM moderation_reports ORDER BY created_at DESC;
    DROP TRIGGER remember_track_id;
    DROP TABLE retired_tracks;
    DROP TABLE moderation_reports;
    DROP TABLE moderated_layouts;
    DROP TABLE moderated_drivers;
    DROP INDEX IF EXISTS run_report_id;
  `);

  const filter = autoMod(db);
  const update = db.prepare("UPDATE community_tracks SET author=?,name=?,track=json_set(track,'$.name',?) WHERE id=?");
  for (const row of db.prepare('SELECT id,author,name FROM community_tracks').iterate()) {
    const checked = filter.inspect(row.author, row.name);
    filter.evaluate(row.id, checked);
    update.run(checked.author, checked.name, checked.name, row.id);
  }
  db.exec(`
    UPDATE best_runs SET name=driver_name(name);
    UPDATE tracks SET track=json_set(track,'$.name',track_name(json_extract(track,'$.name')));
    UPDATE results SET summary=json_set(summary,'$.course',track_name(json_extract(summary,'$.course')))
      WHERE json_type(summary,'$.course')='text';
    UPDATE results SET summary=json_set(summary,'$.result.name',driver_name(json_extract(summary,'$.result.name')))
      WHERE json_type(summary,'$.result.name')='text';
    PRAGMA user_version=6;
  `);
}
