// Only public, operator-reviewed text belongs here. Keep evidence and review notes private.
const fields = {
  bases: ['Zwecke und Rechtsgrundlagen', 'Purposes and legal bases'],
  recipients: ['Verantwortung, Dienste und Empfänger', 'Responsibilities, services and recipients'],
  transfers: ['Internationale Übermittlungen', 'International transfers'],
  retention: ['Aufbewahrung und Sicherungen', 'Retention and backups'],
  rights: ['Deine Rechte', 'Your rights'],
  minors: ['Kinder und Jugendliche', 'Children and teens'],
};

function readSupplement(raw) {
  if (!raw) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw Error('DATENSCHUTZ_JSON enthält ungültiges JSON.');
  }
  const matches = (object, keys) => object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
  const keys = Object.keys(fields);
  if (!matches(data, ['approved', 'de', 'en']) || typeof data.approved !== 'boolean' ||
      !['de', 'en'].every(lang => matches(data[lang], keys) &&
        keys.every(key => typeof data[lang][key] === 'string' && data[lang][key].trim())))
    throw Error('DATENSCHUTZ_JSON benötigt approved und vollständige öffentliche Texte für de und en.');
  return data;
}

function german(contact) {
  return {
    title: 'Datenschutz',
    intro: 'Solo entscheidest du, welche Fahrt du teilst. Online können auch bei privatem Raumcode Bestzeiten und Replays öffentlich werden. Verwende einen Spitznamen.',
    sections: [
      ['Auskunft, Berichtigung und Löschung',
        'Für deine Serverdaten öffne im Race Hub das Fahrerprofil und wähle „Löschung beantragen“. Bestätige im selben Browser und Profil, bevor du dich abmeldest oder Browserdaten löschst. Bewahre die Vorgangsnummer privat auf.',
        'Die Nummer bestätigt den Eingang. Erst wenn der Betreiber die Löschung nach Prüfung ausführt, entfernt der Server dein Gastprofil samt Kursen, Stimmen, Wertungen, Replays und Rennarchiv. Lokale Spielstände, Kopien anderer und das CrazyGames-Konto bleiben bestehen.',
        'Für Auskunft, Korrektur, Rückfragen oder bei verlorenem Gastzugang schreibe dem Betreiber privat. Nenne dein Anliegen und bei Bedarf Kurs, Spitznamen und ungefähren Zeitpunkt. Der Betreiber prüft die Zuordnung. Ein Name allein reicht dafür nicht. Sende nie Gastschlüssel, Raumtickets, Passwörter oder Anmeldetoken. Nutze keine öffentlichen Kommentare.',
        'Betreiber und Kontakt aus dem Impressum\n' + contact,
        'Für dein Plattformkonto und dort gespeicherte Daten wende dich direkt an CrazyGames.'],
      ['Was löscht der Browser?',
        'Schliesse nach dem Antrag die Spieltabs und lösche in den Browsereinstellungen die Websitedaten des Spiels. Prüfe bei eingebetteten Spielen auch den Speicherbereich der Portalseite. Das kann mehrere Profile in diesem Browser betreffen.',
        'Dabei gehen lokale Einstellungen, Freigaben, Gastzugang, Entwürfe, Strecken, Spielstände und Ghosts in diesem Bereich verloren. Sichere eigene Strecken vorher als JSON. Veröffentlichungen, Serverdaten und Cloud-Kopien bleiben bestehen. Beim erneuten Abgleich können Daten zurückkehren.'],
      ['Freigaben ändern',
        'Unter Fahrerprofil → Freigabe ändern → Privat bleiben stoppst du künftige Veröffentlichungen und verlässt eine offene Lobby. Solofahrten und Strecken teilst du jeweils einzeln.',
        'Im Race Hub unter Einstellungen → Speicheroptionen kannst du „Bedienhilfen merken“ und im Portal den Spielstandabgleich getrennt erlauben oder ablehnen. Wähle „Speichern“. Beides ist anfangs aus. Ablehnen stoppt weitere optionale Zugriffe des Spiels. Frühere Daten und bereits übergebene Aufträge bleiben bestehen.'],
      ['Lokales Spiel',
        'Zum Weiterspielen merkt sich der Browser Profil, Auto, Einstellungen, Strecken, Editorentwurf, Serien, unterbrochene Fahrten mit Eingaben und Rekorde mit Fahrspuren (Ghosts). Mit deiner Erlaubnis bleiben auch Einführung, gelernte Steuerung und Editorfavoriten erhalten.',
        'Die Daten bleiben bis zum Ersetzen, Löschen oder Verdrängen durch den Browser. Bei gesperrtem Speicher können sie schon beim Schliessen verloren gehen. Der optionale Spielstandabgleich mit CrazyGames ist unabhängig von der Veröffentlichung.'],
      ['Geräte und geteilte Dateien',
        'Das Spiel passt Ansicht und Steuerung an dein Gerät an. In VR verarbeitet es Handbewegungen auf dem Gerät. Beim Onlinefahren erhält der Spielserver die Fahrbefehle. Exportierte Strecken, kopierte Einladungen und Raumcodes im Browserverlauf musst du gesondert löschen.'],
      ['Gastkennung und Konto',
        'Bei Raumbeitritt, Abstimmung oder Veröffentlichung kann der Spielserver einen geheimen Gastschlüssel vergeben. Der Browser nutzt ihn auch zum Abruf deiner Einträge und für Löschanträge. Der Server speichert einen Prüfwert zur Zuordnung, bis das Gastprofil gelöscht wird.',
        'Als Gast behältst du den Schlüssel im Browserspeicher. Mit CrazyGames-Konto gilt ein eigener Gastzugang nur für die aktuelle Sitzung. Die Plattformkennung trennt lokale Spielstände und dient nicht als Zugang zum Spielserver.'],
      ['CrazyGames und Spielstandabgleich',
        'Nur die Portalversion lädt beim Start die CrazyGames-Schnittstelle (SDK), auch für Gäste. Beim Abruf können Netzwerkadresse und Browserangaben an die Plattform gelangen. Das Spiel liest Sprache, Gerätetyp, Ton- und Chatvorgaben sowie gegebenenfalls Kontokennung und Spitznamen. Es meldet Lade- und Spielphasen sowie Raumkennung und Beitrittsstatus. Bei offenen öffentlichen Lobbys und beim Erstellen einer Einladung übermittelt es den Raumcode. Das SDK kann dabei selbst Daten vorladen.',
        'Nur mit deiner Freigabe gleicht das Spiel auch vorhandene Profil- und Fahrzeugeinstellungen, Rennoptionen, Serien, eigene Strecken und private Bestzeiten samt Layout und Sektoren über das SDK ab. Gaststände können lokal bleiben und bei Anmeldung ins Konto gelangen. Spielstände im Konto können auf mehreren Geräten verfügbar sein. Gastschlüssel, Raumtickets, Eingaben und Ghosts fehlen im Abgleich.'],
      ['Multiplayer und Rennarchiv',
        'Der Spielserver verarbeitet Raumcode, Zugang, Kurswünsche und Steuerung für die gemeinsame Fahrt. Mitspieler sehen deinen Namen (bei Anmeldung den CrazyGames-Namen), Auto, Fahrt, Strecke, Ping, Reaktionen und Ergebnisse. In offenen Räumen sind auch Code, Gastgeber und Kurs öffentlich.',
        'Ein Ticket im Tab hilft beim Wiederbeitritt bis zum Verlassen oder Sitzungsende. Leere Räume verfallen nach der eingestellten Wartezeit. Der Server behält Strecke und Ergebnis für dein Archiv bis zum Ersetzen oder Löschen. Auch private Räume können öffentliche Bestzeiten und Replays erzeugen.'],
      ['Ranglisten und Replays',
        'Beim Nachschlagen erhält der Server eine Kennzahl der Strecke, die Wertung und gegebenenfalls den Gastzugang für deinen Rang. Beim Teilen einer Solofahrt prüft er zusätzlich Strecke, Fahrzeug und Eingaben durch Nachfahren. Die Eingaben braucht er nur für die Prüfung.',
        'Bei neuen Replays auf selbst gebauten Strecken speichert der Server für die Moderation auch das Layout ohne den privaten Titel und die ursprünglichen Bauteilkennungen. Diese Kopie wird mit dem Replay gelöscht.',
        'Andere sehen deinen Spitznamen, deine Bestzeit, Sektoren, Auto und Farbe. Sie können die Fahrspur als Replay abspielen. Eine bessere Zeit ersetzt die bisherige Spur. Der Name kann sich auch bei langsamerer Fahrt ändern. Mit dem Eintrag entfällt sein Replay.'],
      ['Strecken und Stimmen',
        'Beim Veröffentlichen speichert der Server Autor, Titel, Umgebung und Layout. Sichtbare Kurse können alle abrufen und kopieren. Der Server ordnet dir pro Kurs eine Stimme zu, bis du sie zurücknimmst, die Moderation sie entfernt oder der Kurs oder Gast gelöscht wird. Öffentlich sind nur die Summen.'],
      ['Meldungen und Moderation',
        'Der Server prüft Namen und Titel mit eigenen Wortlisten. Auffällige Kurse sehen zunächst nur Ersteller und Moderation. Beim Melden schickst du Kategorie und Verweis. Der Server ergänzt Zeit und betroffenen Inhalt, gegebenenfalls das Layout. Die Meldung enthält keinen Absender.',
        'Berechtigte Personen prüfen Meldungen und Löschanträge. Sie können auch direkt Kurse, einzelne Stimmen, Zeiten, Replays und laufende Räume prüfen. Offene Fälle bleiben bis zur Entscheidung. Ausblenden erhält die Daten. Sperrvermerke für Layouts können auch nach Löschung ohne Gastbezug bestehen bleiben.',
        'Der Server protokolliert Entscheidungen mit Zeitpunkt, Bereich, Aktion, Ergebnis und gegebenenfalls einem internen Verweis. Das Protokoll enthält keine Fallinhalte. Einträge, die älter als 30 Tage sind, werden beim Start und danach stündlich gelöscht.'],
      ['Verbindungen und Serverprotokolle',
        'Beim Laden erreichen Netzwerkadresse, Pfad, eventuell Raumcode und Browserangaben die beteiligten Server. Zum Schutz vor Überlastung zählt der Spielserver Anfragen an Rangliste und Community je Netzwerkadresse und gegebenenfalls Gastkennung für 60 Sekunden. Bei einem fest eingestellten Proxy kann die übermittelte Client-Adresse zählen. Der Spielserver führt keine eigene Liste aller Zugriffe. Das Spiel setzt keine Cookies. Nur bei der Anmeldung in der Verwaltung erhalten Betreiber ein Sitzungscookie für höchstens 30 Minuten.',
        'Für den Betrieb erfasst der Server Fehlerkategorien und zusammengefasste Messwerte. Hosting, vorgeschaltete Server und Plattform können eigene Protokolle oder Cookies verwenden. Ausser dem Entscheidungsprotokoll werden Spiel- und Moderationsdaten in der Datenbank nicht automatisch nach Alter gelöscht.'],
    ],
  };
}

function english(contact) {
  return {
    title: 'Privacy',
    intro: 'You choose which solo runs to share. Online best times and replays can be public even with a private room code. Use a nickname.',
    sections: [
      ['Access, correction and deletion',
        'To request deletion of server data, open Driver profile in the Race Hub and choose “Request deletion”. Confirm in the same browser and profile before signing out or clearing browser data. Keep the request number private.',
        'The number confirms receipt. Once the operator reviews and approves deletion, the server removes your guest record, courses, votes, scores, replays and race archive. Local saves, copies held by others and your CrazyGames account remain.',
        'For access, corrections, questions or a lost guest login, contact the operator privately. Describe your request and, if needed, the course, nickname and approximate time. The operator checks ownership. A name alone is insufficient. Never send guest keys, room tickets, passwords or login tokens. Avoid public comments.',
        'Operator and contact from the legal notice\n' + contact,
        'For your platform account and data held there, contact CrazyGames directly.'],
      ['What does clearing browser data do?',
        'After requesting deletion, close the game tabs and clear site data for the game in your browser settings. For embedded games, check storage under the portal site too. This may affect several profiles in this browser.',
        'This removes local settings, permissions, guest access, drafts, tracks, saves and ghosts in that storage area. Export your tracks as JSON first. Publications, server data and cloud copies remain. Syncing again can restore data.'],
      ['Change your choices',
        'Use Driver profile → Change sharing → Stay private to stop future publishing and leave an open lobby. You share each solo run and track individually.',
        'In Race Hub → Settings → Storage options, allow or decline hints and, in the portal, save syncing separately. Choose “Save”. Both start off. Declining stops further optional access by the game. Previous data and requests already handed off remain.'],
      ['Local play',
        'To resume play, the browser keeps your profile, car, settings, tracks, editor draft, series, interrupted races with inputs and records with driving traces (ghosts). With permission it also remembers the introduction, learned controls and editor favourites.',
        'Data stays until replaced, cleared or evicted by the browser. If storage is blocked, it may be lost when you close the game. Optional save syncing with CrazyGames is separate from publishing.'],
      ['Devices and shared files',
        'The game adjusts the display and controls for your device. In VR, it processes hand movements on the device. The game server receives driving commands during online play. Clear exported tracks, copied invitations and room codes in your history separately.'],
      ['Guest access and accounts',
        'When you join a room, vote or publish, the game server can issue a secret guest key. The browser also uses it to retrieve your entries and request deletion. The server keeps a hash to identify your guest record until deletion.',
        'Guests keep this key in browser storage. With a CrazyGames account, separate guest access lasts only for the current session. The platform ID separates local saves and cannot sign you in to the game server.'],
      ['CrazyGames and save syncing',
        'Only the portal version loads the CrazyGames interface (SDK) at startup, including for guests. This may send your network address and browser details to the platform. The game reads language, device type, sound and chat settings and, when available, account ID and nickname. It reports loading and gameplay states, room ID and join availability. It shares the room code for open public lobbies and when you create an invitation. The SDK may preload data itself.',
        'Only with permission does the game sync existing profile and car settings, race options, series, custom tracks and private records with layouts and sectors via the SDK. Guest saves may stay local and transfer to an account at sign-in. Account saves may be available across devices. Sync excludes guest keys, room tickets, inputs and ghosts.'],
      ['Multiplayer and race archive',
        'The game server uses the room code, access details, course requests and controls to run the race. Other players see your name (your CrazyGames name when signed in), car, driving, course, latency, reactions and results. Open rooms also show the code, host and course publicly.',
        'A ticket in the tab lets you reconnect until you leave or the session ends. Empty rooms expire after a configured delay. The server keeps the course and result in your archive until replaced or deleted. Even private rooms can produce public best times and replays.'],
      ['Leaderboards and replays',
        'Viewing a board sends a track fingerprint, scoring mode and, if available, guest credentials for your rank. When you share a solo run, the server also checks the course, car and inputs by simulating the race. The raw inputs are only needed for verification.',
        'For new replays on custom tracks, the server also saves the layout for moderation without the private title or original tile IDs. This copy is deleted with the replay.',
        'Others can see the nickname, best time, sectors, car, colour and replay of the driving trace. A better time replaces the previous trace. Even a slower run can update the name. Deleting the entry removes its replay.'],
      ['Tracks and votes',
        'When you publish, the server stores the author, title, environment and layout. Anyone can view and copy visible courses. The server records one vote per guest and course until you withdraw it, a moderator removes it or the guest or course is deleted. Only totals are public.'],
      ['Reports and moderation',
        'The server checks names and titles with local word lists. Initially, only the creator and moderators see flagged courses. Reporting sends a category and reference. The server adds the time and relevant content, including the layout when needed. The report contains no sender.',
        'Authorised staff review reports and deletion requests. They can also review courses, individual votes, times, replays and live rooms directly. Open cases remain until a decision. Hiding content keeps the data. Layout restrictions can remain after deletion without a guest association.',
        'The server logs the time, scope, action, outcome and, where applicable, an internal reference for each decision. The log contains no case content. The server deletes entries older than 30 days at startup and then every hour.'],
      ['Connections and server logs',
        'Loading the game sends the network address, path, possibly a room code and browser details to the servers involved. To limit load, the game server counts requests to the leaderboard and community services by network address and, if available, guest ID in 60-second windows. A configured proxy may supply the client address. The game server keeps no individual access log. The game sets no cookies. Only operators signing in to the admin portal receive a session cookie for up to 30 minutes.',
        'The server records error categories and aggregate metrics for operations. Hosting providers, proxies and the platform may use their own logs or cookies. Apart from the decision log, game and moderation records in the database have no automatic age-based expiry.'],
    ],
  };
}

export function privacyNotices(imprint, raw) {
  const supplement = readSupplement(raw);
  const contact = imprint.slice(0, 3).map(([, value]) => value).join('\n');
  const notices = { de: german(contact), en: english(contact) };
  const missingAddress = imprint.some(([title]) => title === 'Hinweis');
  if (!supplement?.approved || missingAddress) {
    notices.de.warning = 'Entwurf · Die Freigabe des Betreibers für Kontakt und rechtliche Angaben steht aus.';
    notices.en.warning = 'Draft · The operator has yet to approve the contact and legal information.';
    if (missingAddress) {
      notices.de.warning += ' Die vollständige Postanschrift fehlt noch.';
      notices.en.warning += ' The full postal address is missing.';
    }
    notices.de.sections.push(['Offene Angaben', 'Der Betreiber muss Kontakt, Zuständigkeiten, Rechtsgrundlagen, Dienstleister, Übermittlungen, Fristen, Rechte und Regeln für Minderjährige je Land prüfen.']);
    notices.en.sections.push(['Pending information', 'The operator needs to verify contact details, roles, legal bases, providers, transfers, retention, rights and rules for minors in each country.']);
  }
  if (supplement) {
    for (const [key, [de, en]] of Object.entries(fields)) {
      notices.de.sections.push([de, supplement.de[key]]);
      notices.en.sections.push([en, supplement.en[key]]);
    }
  }
  return notices;
}
