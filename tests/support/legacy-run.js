import { randomUUID } from 'node:crypto';

// Simulate a database written before car contact was retired.
export function insertContactRun(db, layout, ruleset, owner) {
  const id = randomUUID();
  const { report } = db.prepare(`
    INSERT INTO best_runs(layout,ruleset,mode,owner,name,millis,report_id)
    VALUES(?,?,'contact',?,'Kontaktlauf',2000,lower(hex(randomblob(16)))) RETURNING report_id AS report
  `).get(layout, ruleset, owner);
  db.prepare(`INSERT INTO best_replays(id,layout,ruleset,mode,owner,start_tick,car,color,splits,samples)
    VALUES(?,?,?,'contact',?,0,'sport','#ff9900','[2]','[[0],[120]]')`).run(id, layout, ruleset, owner);
  return { id, report };
}
