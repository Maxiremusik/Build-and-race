// Public names are labels, never credentials. Apply the same rules to legacy
// data, lobby edits and verified runs. Human review also covers other languages.
const unsafe = /fuck|shit|bitch|cunt|nigg[ae]r?|faggot|hitler|nazi|porn|sex|hure|fotze|arschloch|scheiss|wichser|schlampe|schwuchtel|verpiss|drecksau|bastard|asshole|motherfucker|discord|https?|www/;
function label(value, fallback, max) {
  if (typeof value !== 'string') return fallback;
  const name = value.normalize('NFKC').trim().replace(/ +/g, ' ');
  const folded = name.toLowerCase().normalize('NFKD').replaceAll('ß', 'ss')
    .replace(/[013457]/g, n => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[n])
    .replace(/[^a-z]/g, '');
  if (name.length > max || !/^[\p{L}\p{N} ._!'()\-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name) ||
      /(?:\d[ ._-]*){7}|\.(?:com|net|org|de|io|gg)\b/i.test(name) || unsafe.test(folded))
    return fallback;
  return name;
}
export const driverName = value => label(value, 'Gastfahrer', 24);
export const trackName = value => label(value, 'Community Track', 80);
