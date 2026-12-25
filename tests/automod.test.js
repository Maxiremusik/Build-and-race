import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectName, driverName, trackName } from '../server/names.js';
import { COURSES } from '../shared/courses.js';

test('word lists, common evasions and impersonation trigger private review in both languages', () => {
  for (const value of [
    'Vollpfosten', 'Dummkopf!', 'Drecksau Speedway', 'Idiot Kurve', 'H.u.r.e', 'A.r.s.c.h.l.o.c.h',
    'Sch€isse', 'Sch3i55e', 'SCHEIẞE', 'Sсheißkerl', 'W1chser', 'HUR3N-S0HN', 'F!ck', 'FICKDICH',
    'Fuck', 'F_u_C_k', 'Fuuuuuck', 'ＦＵＣＫ', 'fück', 'f u c k', 'C.U.N.T', 'bullshit', 'A55hole',
    'stfu', 'K1llYourself', 'Build & Race_Staff', 'BuildAndRaceAdmin', 'Test@example.invalid',
    'https://example.invalid', 'www.example.invalid', '123-456-789', 'abc\u202e456',
  ]) {
    assert.equal(inspectName(value, true).flagged, true, value);
    assert.equal(driverName(value), 'Gastfahrer', value);
    assert.equal(trackName(value), 'Community Track', value);
  }
});

test('official courses, benign racing terms and ordinary spelling do not trigger review', () => {
  for (const value of [
    ...COURSES.map(c => c.name), 'Essex Raceway', 'Scunthorpe', 'Passau', 'Classic Cup',
    'Hafenrunde', 'F1: Monaco', 'Build & Race', 'Schlitten', 'Felgen', 'Ford Escort', 'Hardcore',
    'Schrauben', 'Küste', 'Schlossweg', 'Straße 42', 'Stadtlichter', 'Vollgas', 'Mist Valley',
    'Müller Racing', 'Licht im Tunnel', '雪山', 'Nora', 'Testfahrer', 'Piloto 7', 'Nürburgring',
  ]) assert.equal(inspectName(value, true).flagged, false, value);
});
