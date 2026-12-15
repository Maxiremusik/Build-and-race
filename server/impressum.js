import publicContact from './impressum.public.json' with { type: 'json' };

const fields = {
  provider: 'Anbieter',
  address: 'Anschrift',
  contact: 'Kontakt',
  representative: 'Vertretung',
  register: 'Register',
  identifiers: 'Identifikationsnummern',
  editorial: 'Redaktionelle Verantwortung',
  additional: 'Weitere Angaben',
};

export function imprintSections(raw, address = '', contact = publicContact) {
  // A custom deployment replaces the entire public record to avoid mixing operators.
  if (!raw) {
    const postal = address.trim();
    const sections = [
      [fields.provider, contact.provider],
      postal ? [fields.address, postal] : ['Land', contact.country],
      [fields.contact, contact.contact],
    ];
    if (!postal) sections.push(['Hinweis', 'Die vollständige Postanschrift fehlt noch.']);
    return sections;
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    // Do not include the input in error logs.
    throw Error('IMPRESSUM_JSON enthält ungültiges JSON.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.entries(data).some(([key, value]) => !Object.hasOwn(fields, key) || typeof value !== 'string'))
    throw Error('IMPRESSUM_JSON enthält unbekannte Felder oder ungültige Werte.');
  for (const key of ['provider', 'address', 'contact']) {
    if (!data[key]?.trim()) throw Error('IMPRESSUM_JSON benötigt das Feld ' + key);
  }
  return Object.entries(fields)
    .filter(([key]) => data[key]?.trim())
    .map(([key, title]) => [title, data[key].trim()]);
}
