import projectNotice from './datenschutz.public.json' with { type: 'json' };

// Only public text belongs here. Keep evidence and review notes private.
const fields = {
  bases: ['Zwecke und Rechtsgrundlagen', 'Purposes and legal bases'],
  recipients: ['Verantwortung, Dienste und Empfänger', 'Responsibilities, services and recipients'],
  transfers: ['Internationale Übermittlungen', 'International transfers'],
  retention: ['Aufbewahrung und Sicherungen', 'Retention and backups'],
  rights: ['Deine Rechte', 'Your rights'],
  minors: ['Kinder und Jugendliche', 'Children and teens'],
};

function readSupplement(raw, project) {
  if (!raw && !project) return null;
  let data;
  try {
    // A deployment override replaces the project text and its approval together.
    data = raw ? JSON.parse(raw) : projectNotice;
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
    intro: 'Solofahrten kannst du einzeln oder automatisch teilen. Online können auch bei privatem Raumcode Bestzeiten und Replays öffentlich werden. Verwende einen Spitznamen.',
    sections: [
      ['Kontakt, Auskunft, Berichtigung und Löschung',
        'Betreiber und Kontakt aus dem Impressum\n' + contact,
        'Wenn Onlinefunktionen verfügbar sind, öffne im Race Hub das Fahrerprofil und wähle „Löschung beantragen“. Bestätige im selben Browser und Profil, bevor du dich abmeldest oder Browserdaten löschst. Bewahre die Vorgangsnummer privat auf.',
        'Im reinen Solo-Modus fehlen Online-Rennen, Veröffentlichungen und der Löschknopf. Für frühere Serverdaten kannst du dich direkt an den Betreiber wenden. Der Portalstart und ein erlaubter Spielstandabgleich mit CrazyGames sind auch in diesem Modus möglich.',
        'Die Nummer bestätigt den Eingang. Führt der Betreiber die beantragte Löschung aus, entfernt der Server dein Gastprofil samt Kursen, Stimmen, Wertungen, Replays und Rennarchiv. Lokale Spielstände, Kopien anderer und das CrazyGames-Konto bleiben bestehen.',
        'Für Auskunft, Korrektur, Rückfragen oder bei verlorenem Gastzugang schreibe dem Betreiber privat. Nenne dein Anliegen und bei Bedarf Kurs, Spitznamen und ungefähren Zeitpunkt. Der Betreiber prüft die Zuordnung. Ein Name allein reicht dafür nicht. Sende nie Gastschlüssel, Raumtickets, Passwörter oder Anmeldetoken. Nutze keine öffentlichen Kommentare.',
        'Wenn du uns schreibst, erhalten wir deine Absenderadresse, Nachricht und freiwillige Nachweise, um die Anfrage zuzuordnen und zu beantworten. Dabei sind auch die beteiligten E-Mail-Dienste eingebunden. Schicke nur das Nötige.',
        'Für dein Plattformkonto und dort gespeicherte Daten wende dich direkt an CrazyGames.'],
      ['Widerspruch und Widerruf',
        'Soweit die DSGVO gilt, kannst du einer Verarbeitung auf Grundlage berechtigter Interessen aus Gründen deiner besonderen Situation jederzeit widersprechen (Art. 21). Dann muss sie enden, ausser es gibt zwingende überwiegende Gründe oder die Daten sind für Rechtsansprüche nötig. Gegen Direktwerbung kannst du jederzeit ohne Begründung widersprechen.',
        'Schreibe dafür an den Kontakt oben. Eine Einwilligung kannst du jederzeit für die Zukunft widerrufen. Die Rechtmässigkeit der Verarbeitung bis dahin bleibt unberührt. Die Einstellungen findest du unter «Freigaben ändern».'],
      ['Was löscht der Browser?',
        'Schliesse nach dem Antrag die Spieltabs und lösche in den Browsereinstellungen die Websitedaten des Spiels. Prüfe bei eingebetteten Spielen auch den Speicherbereich der Portalseite. Das kann mehrere Profile in diesem Browser betreffen.',
        'Dabei gehen lokale Einstellungen, Freigaben, Gastzugang, Entwürfe, Strecken, Spielstände und Ghosts in diesem Bereich verloren. Sichere eigene Strecken vorher als JSON. Veröffentlichungen, Serverdaten und Cloud-Kopien bleiben bestehen. Beim erneuten Abgleich können Daten zurückkehren.'],
      ['Freigaben ändern',
        'Unter Fahrerprofil → Freigabe ändern → Privat bleiben stoppst du künftige Veröffentlichungen und verlässt eine offene Lobby. Wenn du beim Spielstart oder im Fahrerprofil das automatische Teilen einschaltest, sendet das Spiel nach jedem neuen Solo-Zieleinlauf samt Fahrtraining und Zeitfahren die Strecke, Eingaben, deinen Spitznamen und das Fahrzeug zur Prüfung. Bestzeit, Sektoren, Name, Auto und Replay können öffentlich werden. Du kannst das dort jederzeit abschalten. Sonst teilst du Fahrten einzeln. Kurse veröffentlichst du immer einzeln. Ohne Freigabe kannst du solo fahren und bauen. Für Online-Rennen und Veröffentlichungen musst du die Freigabe erteilen.',
        'Beim Start und im Race Hub unter „Speicheroptionen“ entscheidest du, ob sich das Spiel Tipps und Favoriten merken darf. Im Portal kannst du zusätzlich deinen Spielstand mit CrazyGames abgleichen. „Alle akzeptieren“ erlaubt alle angebotenen Speicheroptionen. „Alle ablehnen“ schaltet sie aus. Im Portal kannst du über „Einzeln auswählen“ nur eine Funktion erlauben. Auf die separate Frage „Solo-Bestzeiten teilen?“ kannst du mit „Privat bleiben“ oder „Automatisch teilen“ antworten. Die Automatik ist anfangs aus. Der Browser merkt sich jede Antwort sofort, auch eine Ablehnung. Schliessen überspringt offene Fragen. Frühere Daten und bereits übergebene Aufträge bleiben bestehen.'],
      ['Lokales Spiel',
        'Für eine private Solofahrt brauchst du keinen öffentlichen Eintrag. Dein Rekord bleibt im Browser, sofern du den Spielstand nicht über CrazyGames abgleichst. Das Laden der Seite und im Portal der Start der Spielschnittstelle erzeugen trotzdem Verbindungen.',
        'Zum Weiterspielen merkt sich der Browser Profil, Auto, Einstellungen, Strecken, Editorentwurf, Serien, abgeschlossene Serienstrecken, unterbrochene Fahrten mit Eingaben und Rekorde mit Fahrspuren (Ghosts). Mit deiner Erlaubnis merkt sich der Browser auch die Editorhilfe, die gelernte Steuerung, bereits gezeigte Tipps und deine Favoriten und zuletzt verwendeten Bauteile im Editor.',
        'Auf CrazyGames speichert der Browser für dein Profil beim Starten oder Überspringen des Fahrtrainings automatisch, dass du beim nächsten Besuch im Race Hub weiterspielst. Unter Einstellungen → Speicheroptionen kannst du das ausschalten und speichern. Dann bleibt nur die Einstellung „aus“. Dieser Wert wird nicht mit CrazyGames abgeglichen. Andere Spielstände können dich weiterhin direkt zum Hub führen.',
        'Deine Speicher- und Veröffentlichungswahl gilt für das jeweilige Profil in diesem Browser. Du kannst den Website-Speicher auch in den Browsereinstellungen sperren. Das ist getrennt von den zwei optionalen Speicherfreigaben. Spielstand, Auswahl und Gastzugang bleiben dann unter Umständen nur bis zum Schliessen erhalten.',
        'Wenn der lokale Speicher im eingebetteten Spiel ausfällt, versucht das Spiel, deine Antworten in getrennten Cookies für dieses Portal zu speichern. Sie gelten höchstens 365 Tage. Beim Spielstart im Portal können der Spielserver und vorgeschaltete Dienste diese Cookies erhalten. Sie enthalten die Antwort und bei Konten einen Prüfwert der Profilkennung. Liefert die Plattform nur einen Namen, merkt sich das Spiel mit einem Prüfwert des Namens lediglich, welche Fragen du beantwortet hast. Freigaben gelten dann nur für die Sitzung.',
        'Sonst bleiben die lokalen Daten bis zum Ersetzen, Löschen oder Verdrängen durch den Browser. Das Spiel behält höchstens zwölf lokale Ghosts. Der optionale Spielstandabgleich mit CrazyGames ist unabhängig von der Veröffentlichung.'],
      ['Geräte und geteilte Dateien',
        'Das Spiel passt Ansicht und Steuerung an dein Gerät an. In VR verarbeitet es Handbewegungen auf dem Gerät. Beim Onlinefahren erhält der Spielserver die Fahrbefehle. Exportierte Strecken, kopierte Einladungen und Raumcodes im Browserverlauf musst du gesondert löschen.'],
      ['Gastkennung und Konto',
        'Auch ohne echten Namen kann der Server mehrere Einträge demselben Gast zuordnen. Die Gastkennung ist deshalb ein Pseudonym.',
        'Wenn du dein Gastprofil 24 Monate lang nicht nutzt, löscht der Spielserver es automatisch samt zugehörigen Strecken, Stimmen, Bestzeiten, Replays und Rennarchiv. Deine lokalen Spielstände und dein CrazyGames-Konto bleiben dabei erhalten. Du kannst die Löschung auch früher beantragen.',
        'Die Frist beginnt mit dem Anlegen des Profils. Sie beginnt erneut, wenn du mit deinem Gastzugang online mitspielst, eine Veröffentlichung vorbereitest oder teilst, abstimmst oder die Rangliste oder den Streckenkatalog mit deiner Kennung abrufst. Rein lokales Spielen und Aufrufe deiner Beiträge durch andere verlängern die Frist nicht.',
        'Für die Bereinigung speichert der Server pro Profil den nächsten Löschzeitpunkt. Bei älteren Profilen ohne Nutzungszeitpunkt beginnt die Frist einmalig mit der Einführung dieser Regel. Der Server prüft die Fristen beim Start und danach stündlich. Er löscht fällige Profile in kleinen Gruppen.',
        'Bei Raumbeitritt, Abstimmung oder Veröffentlichung kann der Spielserver einen geheimen Gastschlüssel vergeben. Beim ersten Teilen einer Solofahrt kann das bereits vor dem Hochladen der Eingaben geschehen. Auch bei einem abgebrochenen Upload kann daher ein Gastprofil bestehen. Der Browser nutzt den Schlüssel auch zum Abruf deiner Einträge und für Löschanträge. Der Server speichert einen Prüfwert zur Zuordnung, bis das Gastprofil gelöscht wird.',
        'Als Gast behältst du den Schlüssel im Browserspeicher. Mit CrazyGames-Konto gilt ein eigener Gastzugang nur für die aktuelle Sitzung. Die Plattformkennung trennt lokale Spielstände und dient nicht als Zugang zum Spielserver.'],
      ['CrazyGames und Spielstandabgleich',
        'Nur die Portalversion lädt beim Start die CrazyGames-Schnittstelle (SDK), auch für Gäste. Beim Abruf können Netzwerkadresse und Browserangaben an die Plattform gelangen. Das Spiel liest Sprache, Gerätetyp, Ton- und Chatvorgaben sowie gegebenenfalls Kontokennung und Spitznamen. Es meldet Lade- und Spielphasen sowie Raumkennung und Beitrittsstatus. Bei offenen öffentlichen Lobbys und beim Erstellen einer Einladung übermittelt es den Raumcode. Das SDK kann dabei selbst Daten vorladen.',
        'Nur mit deiner Freigabe gleicht das Spiel auch vorhandene Profil- und Fahrzeugeinstellungen, Rennoptionen, Serien, abgeschlossene Serienstrecken, eigene Strecken und private Bestzeiten samt Layout und Sektoren über das SDK ab. Gaststände können lokal bleiben und bei Anmeldung ins Konto gelangen. Spielstände im Konto können auf mehreren Geräten verfügbar sein. Gastschlüssel, Raumtickets, Eingaben und Ghosts fehlen im Abgleich.'],
      ['Multiplayer und Rennarchiv',
        'Der Spielserver verarbeitet Raumcode, Zugang, Kurswünsche und Steuerung für die gemeinsame Fahrt. Mitspieler sehen deinen Namen (bei Anmeldung den CrazyGames-Namen), Auto, Fahrt, Strecke, Ping, Reaktionen und Ergebnisse. In offenen Räumen sind auch Code, Gastgeber und Kurs öffentlich.',
        'Ein Ticket im Tab hilft beim Wiederbeitritt bis zum Verlassen oder Sitzungsende. Leere Räume verfallen nach der eingestellten Wartezeit. Der Server behält Strecke und Ergebnis für dein Archiv bis zum Ersetzen oder Löschen. Auch private Räume können öffentliche Bestzeiten und Replays erzeugen.'],
      ['Ranglisten und Replays',
        'Bei aktivierten Onlinefunktionen lädt das Spiel nach dem ersten Fahrtraining automatisch die Rangliste von Palm Sprint. Dieser Abruf übermittelt die Streckenkennung und gegebenenfalls deinen Gastzugang. Deine eigene Zeit, dein Name und dein Replay werden erst öffentlich, wenn du die Fahrt teilst.',
        'Beim Nachschlagen erhält der Server eine Kennzahl der Strecke und gegebenenfalls den Gastzugang für deinen Rang. Beim Teilen einer Solofahrt prüft er zusätzlich Strecke, Fahrzeug und Eingaben durch Nachfahren. Die Eingaben bleiben bis zur Verarbeitung im Arbeitsspeicher. Eine laufende Prüfung bricht nach 45 Sekunden ab. Wartezeit in der Warteschlange kommt hinzu.',
        'Bei neuen Replays auf selbst gebauten Strecken speichert der Server für die Moderation auch das Layout ohne den privaten Titel und die ursprünglichen Bauteilkennungen. Diese Kopie wird mit dem Replay gelöscht.',
        'Bestzeiten und Replays aus dem früheren Rennmodus mit Fahrzeugkontakt sind archiviert. Nur die Moderation kann sie im Spiel einsehen. Sie werden mit dem jeweiligen Eintrag oder dem Gastprofil gelöscht.',
        'Andere sehen deinen Spitznamen, deine Bestzeit, Sektoren, Auto und Farbe. Sie können die Fahrspur als Replay abspielen. Eine bessere Zeit ersetzt die bisherige Spur. Der Name kann sich auch bei langsamerer Fahrt ändern. Mit dem Eintrag entfällt sein Replay.'],
      ['Strecken und Stimmen',
        'Beim Veröffentlichen speichert der Server Autor, Titel, Umgebung und Layout. Sichtbare Kurse können alle abrufen und kopieren. Der Server ordnet dir pro Kurs eine Stimme zu, bis du sie zurücknimmst, die Moderation sie entfernt oder der Kurs oder Gast gelöscht wird. Öffentlich sind nur die Summen.'],
      ['Meldungen und Moderation',
        'Der Server gleicht Namen und Titel automatisch mit lokalen Wortlisten ab. Treffer können zu einem Ersatznamen führen oder einen Kurs zunächst nur für dich und die Moderation sichtbar machen. Bei einem Fehler kannst du den Namen ändern, den Kurs erneut einreichen oder den Betreiber um persönliche Prüfung bitten.',
        'Beim Melden schickst du Kategorie und Verweis. Der Server ergänzt Zeit und betroffenen Inhalt, gegebenenfalls das Layout. Die Meldung enthält keinen Absender. Andere können so auch deine Inhalte melden. Gemeldete Wertungen bleiben mit dem Fall verknüpft, bis sie ersetzt oder gelöscht werden oder der Fall endet.',
        'Berechtigte Personen prüfen Meldungen und Löschanträge. Sie können auch direkt Kurse, einzelne Stimmen, Zeiten, Replays und laufende Räume prüfen. Offene Fälle bleiben bis zur Entscheidung oder zur Löschung der zugehörigen Daten. Ausblenden erhält die Daten. Sperrvermerke für Layouts können auch nach Löschung ohne Gastbezug bestehen bleiben.',
        'Der Server protokolliert Entscheidungen mit Zeitpunkt, Bereich, Aktion, Ergebnis und gegebenenfalls einem internen Verweis. Das Protokoll enthält keine Fallinhalte. Einträge, die älter als 30 Tage sind, werden beim Start und danach stündlich gelöscht.'],
      ['Verbindungen und Serverprotokolle',
        'Beim Laden erreichen Netzwerkadresse, Pfad, eventuell Raumcode und Browserangaben die beteiligten Server. Zum Schutz vor Überlastung zählt der Spielserver Anfragen an Rangliste und Community je Netzwerkadresse und gegebenenfalls Gastkennung für 60 Sekunden. Bei einem fest eingestellten Proxy kann die übermittelte Client-Adresse zählen. Der Spielserver führt keine eigene Liste aller Zugriffe. Bei der Anmeldung in der Verwaltung erhalten Betreiber ein Sitzungscookie für höchstens 30 Minuten.',
        'Für den Betrieb erfasst der Server Fehlerkategorien und zusammengefasste Messwerte. Hosting, vorgeschaltete Server und Plattform können eigene Protokolle oder Cookies verwenden. Für Gastprofile und Entscheidungsnachweise gelten die oben beschriebenen automatischen Löschfristen.'],
    ],
  };
}

function english(contact) {
  return {
    title: 'Privacy',
    intro: 'You can share solo runs individually or automatically. Online best times and replays can be public even with a private room code. Use a nickname.',
    sections: [
      ['Contact, access, correction and deletion',
        'Operator and contact from the legal notice\n' + contact,
        'When online features are available, open Driver profile in the Race Hub and choose “Request deletion”. Confirm in the same browser and profile before signing out or clearing browser data. Keep the request number private.',
        'Solo-only mode has no online races, publishing or deletion button. You can contact the operator directly about earlier server data. The portal can still start its SDK and sync saves with CrazyGames if you have enabled syncing.',
        'The number confirms receipt. Once the operator reviews and approves deletion, the server removes your guest record, courses, votes, scores, replays and race archive. Local saves, copies held by others and your CrazyGames account remain.',
        'For access, corrections, questions or a lost guest login, contact the operator privately. Describe your request and, if needed, the course, nickname and approximate time. The operator checks ownership. A name alone is insufficient. Never send guest keys, room tickets, passwords or login tokens. Avoid public comments.',
        'If you email us, we receive your sender address, message and any evidence you choose to include to identify and answer your request. The mail providers involved also handle the message. Send only what is necessary.',
        'For your platform account and data held there, contact CrazyGames directly.'],
      ['Objections and withdrawal',
        'Where the GDPR applies, you can object at any time to processing based on legitimate interests on grounds relating to your particular situation (Art. 21). Processing must then stop unless there are compelling overriding grounds or the data is needed for legal claims. You can object to direct marketing at any time without giving reasons.',
        'Use the contact above. You can withdraw consent at any time. This does not affect the lawfulness of processing before withdrawal. See “Change your choices” for the in-game controls.'],
      ['What does clearing browser data do?',
        'After requesting deletion, close the game tabs and clear site data for the game in your browser settings. For embedded games, check storage under the portal site too. This may affect several profiles in this browser.',
        'This removes local settings, permissions, guest access, drafts, tracks, saves and ghosts in that storage area. Export your tracks as JSON first. Publications, server data and cloud copies remain. Syncing again can restore data.'],
      ['Change your choices',
        'Use Driver profile → Change sharing → Stay private to stop future publishing and leave an open lobby. If you turn on automatic sharing when starting the game or in your driver profile, every new solo finish, including training and time trials, sends the track, inputs, nickname and car for verification. Your best time, sectors, name, car and replay can become public. Turn it off there at any time. Otherwise you share runs individually. Publishing a track always takes a separate action. Without sharing, you can still race solo and build tracks. Joining online races and publishing require sharing to be enabled.',
        'Choose whether to remember tips and favourites when you start the game or under Storage options in the Race Hub. In the portal you can also sync progress with CrazyGames. “Accept all” enables all available storage options. “Reject all” turns them off. In the portal, use “Choose individually” to allow just one feature. You can answer the separate question “Share your best solo times?” with “Stay private” or “Share automatically”. Automatic sharing is off by default. Your browser remembers each answer immediately, including a refusal. Closing the window skips unanswered questions. Existing data and requests already sent are unaffected.'],
      ['Local play',
        'You can race solo without a public entry. Your private record stays in the browser unless you sync saves with CrazyGames. Loading the page and starting the SDK on the portal still involve network connections.',
        'To resume play, the browser keeps your profile, car, settings, tracks, editor draft, series, completed series courses, interrupted races with inputs and records with driving traces (ghosts). With permission it also remembers the editor introduction, learned controls, tips you have seen and your favourite and recently used parts in the editor.',
        'On CrazyGames, starting or skipping training automatically saves a setting in this browser for your profile so you can continue in the Race Hub next time. To turn this off, uncheck it under Settings → Storage options and save. Only the off setting is then retained. This setting never syncs with CrazyGames. Other saved progress can still take you directly to the hub.',
        'Storage and sharing choices apply to the current profile in this browser. You can also block site storage in your browser settings, separately from the two optional permissions. Saves, choices and guest access may then last only until you close the game.',
        'If local storage fails in the embedded game, the game tries to remember your answers in cookies partitioned by portal for up to 365 days. The game server and its proxies may receive them when you open the game in the portal. They contain your answer and, for accounts, a hash of the profile ID. If the platform provides only a name, the game uses a hash of that name to remember which questions you answered. Permissions then last only for the session.',
        'Otherwise local data stays until replaced, cleared or evicted by the browser. The game keeps up to twelve local ghosts. Optional save syncing with CrazyGames is separate from publishing.'],
      ['Devices and shared files',
        'The game adjusts the display and controls for your device. In VR, it processes hand movements on the device. The game server receives driving commands during online play. Clear exported tracks, copied invitations and room codes in your history separately.'],
      ['Guest access and accounts',
        'Even without a real name the server can link several records to the same guest. The guest ID is therefore a pseudonym.',
        'After 24 months without use, the game server automatically deletes your guest profile along with its tracks, votes, scores, replays and race archive. Your local saves and CrazyGames account remain. You can request deletion earlier.',
        'The period starts when the profile is created. It restarts when you use your guest access to play online, prepare or share a publication, vote or view the leaderboard or track catalogue with your guest ID. Playing entirely locally or someone else viewing your contributions does not extend it.',
        'The server keeps the next deletion deadline for each guest profile. For older profiles without an activity timestamp, the period starts once when this rule is introduced. The server checks at startup and then hourly, deleting profiles that are due in small batches.',
        'When you join a room, vote or publish, the game server can issue a secret guest key. When you first share a solo race, this can happen before your inputs are sent. A guest record can therefore exist even after an interrupted upload. The browser also uses the key to retrieve your entries and request deletion. The server keeps a hash to identify your guest record until deletion.',
        'Guests keep this key in browser storage. With a CrazyGames account, separate guest access lasts only for the current session. The platform ID separates local saves and cannot sign you in to the game server.'],
      ['CrazyGames and save syncing',
        'Only the portal version loads the CrazyGames interface (SDK) at startup, including for guests. This may send your network address and browser details to the platform. The game reads language, device type, sound and chat settings and, when available, account ID and nickname. It reports loading and gameplay states, room ID and join availability. It shares the room code for open public lobbies and when you create an invitation. The SDK may preload data itself.',
        'Only with permission does the game sync existing profile and car settings, race options, series, completed series courses, custom tracks and private records with layouts and sectors via the SDK. Guest saves may stay local and transfer to an account at sign-in. Account saves may be available across devices. Sync excludes guest keys, room tickets, inputs and ghosts.'],
      ['Multiplayer and race archive',
        'The game server uses the room code, access details, course requests and controls to run the race. Other players see your name (your CrazyGames name when signed in), car, driving, course, latency, reactions and results. Open rooms also show the code, host and course publicly.',
        'A ticket in the tab lets you reconnect until you leave or the session ends. Empty rooms expire after a configured delay. The server keeps the course and result in your archive until replaced or deleted. Even private rooms can produce public best times and replays.'],
      ['Leaderboards and replays',
        'With online features enabled, the game automatically loads the Palm Sprint leaderboard after the first driving lesson. This request sends the track ID and any existing guest credentials. Your time, name and replay only become public if you share the run.',
        'Viewing a board sends a track fingerprint and, if available, guest credentials for your rank. When you share a solo run, the server also checks the course, car and inputs by simulating the race. It keeps raw inputs in memory until processed. Active verification times out after 45 seconds, in addition to any time spent in the queue.',
        'For new replays on custom tracks, the server also saves the layout for moderation without the private title or original tile IDs. This copy is deleted with the replay.',
        'Best times and replays from the former racing mode with car collisions are archived. Only moderators can view them in the game. They are deleted with the entry or the guest profile.',
        'Others can see the nickname, best time, sectors, car, colour and replay of the driving trace. A better time replaces the previous trace. Even a slower run can update the name. Deleting the entry removes its replay.'],
      ['Tracks and votes',
        'When you publish, the server stores the author, title, environment and layout. Anyone can view and copy visible courses. The server records one vote per guest and course until you withdraw it, a moderator removes it or the guest or course is deleted. Only totals are public.'],
      ['Reports and moderation',
        'The server automatically checks names and titles against local word lists. It may substitute a name or initially show a flagged track only to you and the moderators. If the filter makes a mistake, you can change the name, resubmit the track or ask the operator for a human review.',
        'Reporting sends a category and reference. The server adds the time and relevant content, including the layout when needed. The report contains no sender. Other players can also report your content. Reported scores remain linked to the case until replaced or deleted or the case closes.',
        'Authorised staff review reports and deletion requests. They can also review courses, individual votes, times, replays and live rooms directly. Open cases remain until a decision or the associated data is erased. Hiding content keeps the data. Layout restrictions can remain after deletion without a guest association.',
        'The server logs the time, scope, action, outcome and, where applicable, an internal reference for each decision. The log contains no case content. The server deletes entries older than 30 days at startup and then every hour.'],
      ['Connections and server logs',
        'Loading the game sends the network address, path, possibly a room code and browser details to the servers involved. To limit load, the game server counts requests to the leaderboard and community services by network address and, if available, guest ID in 60-second windows. A configured proxy may supply the client address. The game server keeps no individual access log. Operators signing in to the admin portal receive a session cookie for up to 30 minutes.',
        'The server records error categories and aggregate metrics for operations. Hosting providers, proxies and the platform may use their own logs or cookies. The automatic deletion periods for guest records and decision logs are described above.'],
    ],
  };
}

export function privacyNotices(imprint, raw, { project = false } = {}) {
  const supplement = readSupplement(raw, project);
  const contact = imprint.slice(0, 3).map(([, value]) => value).join('\n');
  const notices = { de: german(contact), en: english(contact) };
  const missingAddress = imprint.some(([title]) => title === 'Hinweis');
  if (supplement) {
    for (const [key, [de, en]] of Object.entries(fields)) {
      // Keep the child-friendly explanation next to the contact, before the technical details.
      const position = key === 'minors' ? 1 : notices.de.sections.length;
      notices.de.sections.splice(position, 0, [de, ...supplement.de[key].split(/\r?\n+/)]);
      notices.en.sections.splice(position, 0, [en, ...supplement.en[key].split(/\r?\n+/)]);
    }
  }

  if (!supplement?.approved || missingAddress) {
    const de = [], en = [];
    if (missingAddress) {
      de.push('Die vollständige Postanschrift fehlt noch.');
      en.push('The full postal address is missing.');
    }
    if (!supplement?.approved) {
      de.push('Die abschliessende Freigabe steht aus.');
      en.push('Final approval is pending.');
    }
    notices.de.warning = 'Entwurf · ' + de.join(' ');
    notices.en.warning = 'Draft · ' + en.join(' ');
  }
  if (!supplement) {
    notices.de.sections.push(['Offene Angaben', 'Für diese Installation fehlen Angaben zu Rechtsgrundlagen, Empfängern, Übermittlungen, Fristen, Rechten und Regeln für Minderjährige.']);
    notices.en.sections.push(['Pending information', 'This installation is missing legal bases, recipients, transfers, retention periods, rights and rules for minors.']);
  }
  return notices;
}
