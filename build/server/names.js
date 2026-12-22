import { Profanity } from '../vendor/profanity/dist/index.js';
// Shutterstock / LDNOOBW contributors, CC BY 4.0. See ASSETS.md.
import de from '../vendor/naughty-words/de.json' with { type: 'json' };
import en from '../vendor/naughty-words/en.json' with { type: 'json' };

// Whole words for the general dictionary. Partial matching on a multilingual
// list would flag ordinary names such as "Essex", "Scunthorpe" and "Passau".
const words = new Profanity({ languages: ['de', 'en'], wholeWord: true, unicodeWordBoundaries: true });
words.addWords([...de, ...en]);
// Some automatic translations are common German words or racing vocabulary.
words.removeWords([
  'ausleger', 'bälle', 'blasen', 'eier', 'esel', 'fehler', 'felgen', 'flansch', 'flat', 'glocke',
  'huhn', 'hunde', 'hündchen', 'knochen', 'knospen', 'kokos', 'kummer', 'kümmel', 'lust', 'lustig',
  'metzger', 'mist', 'nüsse', 'pfoten', 'phantasievoll', 'scherben', 'schlitten', 'schrauben',
  'splitter', 'stiche', 'verzögert', 'wahnsinn', 'ziegen', 'willy', 'wang', 'cox', 'fanny',
  'domination', 'escort', 'hardcore', 'hard core', 'big black', 'rosy palm', 'xx', 'mufti',
]);
words.addWords(['arsch', 'depp', 'vollidiot', 'dummkopf', 'spast', 'kys', 'stfu', 'wtf', 'missgeburt', 'hundesohn', 'lutscher']);

// Only high-confidence stems are matched inside joined usernames. Do not
// replace the displayed spelling with this lossy comparison form.
const stems = /fuck|fick|shit|bitch|nigg[ae]|neger|faggot|missgeburt|hundesohn|pimmel|nutten|hackfresse|hitler|nazi|porn|hurensohn|hurenkind|fotze|arschloch|scheiss|wichser|schlampe|schwuchtel|verpiss|drecksau|bastard|asshole|motherfucker|killyourself|build(?:and)?race(?:admin|staff)|discord|https?|www/;
const aliases = {
  '0':'o', '1':'i', '3':'e', '4':'a', '5':'s', '7':'t', '!':'i',
  'а':'a', 'е':'e', 'і':'i', 'о':'o', 'р':'p', 'с':'c', 'х':'x', 'у':'y', 'ѕ':'s', 'к':'k',
};
function flagged(name) {
  const plain = name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss');
  const folded = plain.replace(/[013457!аеіорсхуѕк]/gu, c => aliases[c]);
  const joined = folded.replace(/[^a-z]/g, '');
  const shortened = joined.replace(/(.)\1{2,}/g, '$1');
  const repeated = joined.replace(/(.)\1{2,}/g, '$1$1');
  return words.exists(name) || words.exists(plain.replace(/\d+/g, ' ')) || words.exists(folded) ||
    words.exists(joined) || words.exists(shortened) || stems.test(joined) ||
    stems.test(shortened) || stems.test(repeated) || /^(?:cunt|sex(?:track|race|rennen|chat|cam))/.test(shortened);
}

// Never keep rejected contact information or control characters in reports.
// A reviewable word in a course title can be shown to its owner and operators.
export function inspectName(value, title = false) {
  const fallback = title ? 'Community Track' : 'Gastfahrer';
  const name = typeof value === 'string' ? value.normalize('NFKC').trim().replace(/ +/g, ' ') : '';
  if (name.length > (title ? 80 : 24) || !/^[\p{L}\p{N} ._!'()&+:,?\-]+$/u.test(name) ||
      !/[\p{L}\p{N}]/u.test(name) || /(?:\d[ .()-]*){7}|\.\s*(?:com|net|org|de|io|gg|me|xyz)\b|www\.|https?:/i.test(name))
    return { name: fallback, flagged: true };
  return { name, flagged: flagged(name) };
}
export function driverName(value) {
  const result = inspectName(value);
  return result.flagged ? 'Gastfahrer' : result.name;
}
export function trackName(value) {
  const result = inspectName(value, true);
  return result.flagged ? 'Community Track' : result.name;
}
