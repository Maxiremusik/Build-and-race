# Technische Bestandsaufnahme für die Website

Die folgenden Angaben zu [#84](https://github.com/Maxiremusik/Build-and-race/issues/84) beschreiben den Spielcode, den Node-Server und lokale Browsertests. Die tatsächliche Konfiguration von Hosting, Proxy und Sicherungen muss der Betreiber separat prüfen.

## Speicherwahl im Race Hub

Unter **Einstellungen → Speicheroptionen** haben die optionalen Freigaben gleichwertige Felder für **Ablehnen** und **Erlauben**. Erst **Speichern** übernimmt eine Änderung. Schliessen verwirft sie.

Beim ersten Aufruf sind alle optionalen Freigaben aus. Solange eine Wahl fehlt, öffnet sich beim normalen Start ein modales Fenster. Das Intro wartet darauf, dass es geschlossen wird. Einladungen überspringen die Abfrage ohne neue Freigabe.

- **Erlauben** speichert Tipps und Favoriten im Browser. **Ablehnen** lässt diese Funktion ausgeschaltet.
- Bei aktiven Onlinefunktionen folgt die separate Frage **Solo-Bestzeiten teilen?**. Erst **Automatisch teilen** aktiviert die Automatik. **Privat bleiben** schaltet sie aus. Diese Wahl lässt sich im **Fahrerprofil** ändern.
- Jede Antwort wird sofort übernommen. **×** und **Escape** überspringen alle noch offenen Fragen. Nur diese erscheinen beim nächsten normalen Start erneut.

### Wirkung der einzelnen Einstellungen

- **Tipps und Favoriten** erlaubt das dauerhafte Speichern der Editorhilfe, der gelernten Steuerung, bereits gezeigter Tipps und der Editorfavoriten samt zuletzt verwendeten Teilen. Ohne Freigabe bleiben diese Angaben im laufenden Profil im Arbeitsspeicher.
- **Widerruf** über Ablehnen und Speichern sperrt weitere optionale Lese- und Schreibvorgänge. Vorhandene Daten bleiben gespeichert und können nach erneuter Freigabe wieder gelesen werden.
- **Unabhängig** bleiben funktionale Spielstände, ausdrücklich aufgerufene Onlinefunktionen und Veröffentlichungen. Die öffentliche Solo-Wertung erfordert eine eigene Wahl im Fenster oder den manuellen Aufruf im Ergebnis. Bedienhilfen erteilen keine Veröffentlichungsfreigabe.

## Browser und Gerät

Die Tabellen nennen nur feste Schlüsselnamen und Muster. **Lokal** bedeutet im jeweiligen Browserprofil unter dem Ursprung des Spiels.

**Dauerhaft** bedeutet in den folgenden Tabellen ohne automatische Zeitfrist bis zum Überschreiben, Löschen der Website-Daten oder zur Verdrängung durch den Browser. [web-storage.js](../client/web-storage.js) liest den betroffenen Schlüssel nach dem Schreiben oder Löschen zur Kontrolle zurück. Sperren oder Quoten können die Speicherung auf das laufende Dokument begrenzen. [local-saves.js](../client/local-saves.js) hält fehlgeschlagene Änderungen im Arbeitsspeicher pro Fahrer. Die technische Funktion einer Speicherung ist jeweils angegeben. Ob sie rechtlich unbedingt erforderlich ist, muss je Zweck separat geprüft werden.

### Antworten beim Spielstart und in der Lobby

[storage-options.js](../client/storage-options.js) liest die Entscheidungen für Tipps, automatisches Teilen und Veröffentlichungen einzeln. Die Wahl wird zuerst in `localStorage` gesichert, ersatzweise in `sessionStorage`. Bei widersprüchlichen gespeicherten Werten gilt die Ablehnung. Wenn beide Speicher gesperrt sind, bleibt die Antwort im Arbeitsspeicher bis zum Neuladen.

### Web Storage

| Schlüssel / Zugriff | Auslöser und Zweck | Bereich und Empfänger | Dauer und Löschkriterium | Technischer Bedarf |
| --- | --- | --- | --- | --- |
| `buildrace.allow.v1.autoShare` | `1` erlaubt die automatische Übermittlung neuer vollständiger Solofahrten zur Prüfung. `0` oder fehlend bedeutet aus | Bei Onlinebetrieb lokal pro Profil | Bis Änderung oder Löschung, Ersatz wie oben beschrieben | Eigene Wahl für Solofahrten, unabhängig von Kursen und Lobby |
| `buildrace.allow.v1.hints` | [storage-options.js](../client/storage-options.js) liest die passende Freigabe vor optionalem Zugriff. Erlauben setzt `1`, Ablehnen oder Widerruf setzt `0`. Bei Platzmangel wird versucht, die alte Freigabe zu entfernen. | Lokal pro Profil | Dauerhaft bis Änderung oder Löschung, Ersatz wie oben beschrieben | Auswahl durchsetzen. Fehlend, unlesbar oder unbekannt bedeutet aus |
| `buildrace.profile` | [main.ts](../client/main.ts) und [preferences.js](../client/preferences.js) laden und sichern Fahrername, Bestätigung, Auto, Farbe nach Namenswahl, Profiländerung oder Beitritt | Lokal. Ausgewählte Angaben separat bei Onlineaktionen | Dauerhaft | Wiedererkennung und Fahrzeugwahl. Kein Kontonachweis |
| `buildrace.settings` | Beim Start lesen, bei Bedienung z. B. Sprache, Tasten, Grafik, Kamera oder Ton schreiben. Ein altes Gasfeld kann beim Lesen entfernt werden | Lokal | Dauerhaft | Gewählte Einstellungen wiederherstellen |
| `buildrace.race-series-2`, `buildrace.selected-course-2` | Letzte Rennoptionen, ausgewählter eigener Kurs oder Community-Verweis | Lokal | Dauerhaft bis neue Auswahl | Gewählte Konfiguration wiederverwenden |
| `buildrace.controls-learned`, `build-race:editor-preferences:v1` | Gelernte Steuerung und geöffnete Editorhilfe auch bei späterer Freigabe in derselben Sitzung merken. Dazu kommen Favoriten und Werkzeugverlauf | Lokal | Nur bei Freigabe dauerhaft, sonst Arbeitsspeicher. Bei Widerruf bleiben alte Werte ungenutzt | Optional, Bedienhilfen |
| `buildrace.tips.v1` | [tips.js](../client/tips.js) merkt sich nur die Namen der bereits gezeigten Tipps für Bildschirmdrehung, Fahrt und VR. Eine spätere Freigabe übernimmt auch die Tipps aus dem laufenden Profil | Lokal pro Profil | Nur bei Freigabe dauerhaft, sonst Arbeitsspeicher. Bei Widerruf bleiben alte Werte ungenutzt | Optional, Bedienhilfen |
| `buildrace.single.race.v2` | [progress.js](../client/progress.js) und [play.js](../client/play.js) sichern und lesen Rennstand, Strecke, Fahrer, Position, Sektoren und ggf. Eingaben oder Ergebnis beim Rennen, Unterbrechen, Verlassen und Fortsetzen | Lokal. Kein Versand durch Wiederaufnahme | Dauerhaft bis Ersetzen, Neustart oder Gesamtwertung. Aufzeichnung über 1 MiB oder bei Platzmangel entbehrlich | Unterbrochene Solofahrt fortsetzen |
| `buildrace.series.v1` | [series.js](../client/series.js) liest und schreibt Zwischenstand, Reihenfolge, Punkte oder Abschluss einer Serie auf mitgelieferten Kursen | Lokal | Dauerhaft bis Fortschreibung oder Abschlussmarkierung | Serie ab offener Runde fortsetzen |
| `buildrace.finished.v1` | [progress.js](../client/progress.js) ermittelt die Kennungen abgeschlossener Serienstrecken aus Zieleinläufen und früheren Bestzeiten | Lokal | Dauerhaft, höchstens ein Eintrag pro Serienstrecke | Fortschritt und nächstes Ziel im Hub |
| `buildrace.records.v1` | [progress.js](../client/progress.js) liest Rekorde pro Layout und Physik, schreibt bessere Zeiten mit Sektoren, Zeitstempel, Kennzeichen für eigene Strecken und Ghost | Lokal | Dauerhaft, maximal zwölf Ghosts mit je 3601 Posen. Älteste Spuren entfallen zuerst | Persönliche Bestzeiten und Vergleich, unabhängig von öffentlicher Rangliste |
| `build-race:track:<ID>` | [storage.js](../client/storage.js) durchsucht mittels `length` und `key()` die Schlüsselnamen und liest passende Strecken. Editor, Import und Archiv schreiben Layout, Namen und Revision | Lokal. Online nur nach entsprechender Aktion | Dauerhaft. Vorschau bis 128 KiB, bei Platzmangel zuerst entfernt | Eigene Bibliothek und Konflikterkennung |
| `build-race:editor-draft:v1` | [editor.js](../client/editor.js) schreibt Entwurf samt Ansicht, Suche und Auswahl bei Änderungen und Verlassen. Editor kann letzten Entwurf lesen | Lokal | Dauerhaft bis Ersetzen oder Entfernen | Arbeit am Entwurf fortsetzen |
| `buildrace.publication.v1` | [publication.js](../client/publication.js) prüft die separate Freigabe vor dem Teilen, Raumbeitritt und Wiederverbinden. `true` erlaubt die Veröffentlichung. Bei `false` bleibt die Lobby ohne erneute Frage gesperrt. Änderung im Multiplayer-Dialog oder Fahrerprofil | Lokal pro Profil. Nur die Freigabeversion geht beim Teilen oder Beitritt an den Spielserver | Bis Änderung, Löschung oder neuer Freigabeversion, Ersatz wie oben beschrieben | Verhindert ungewollte Veröffentlichungen. Widerruf beendet die Lobby, bestehende Veröffentlichungen separat löschen lassen |
| `br.local-driver` | Beim Solo-Aufzeichnen oder der Zuordnungsprüfung lesen, bei Bedarf zufälliges Merkmal erzeugen. Der Spielstand enthält das Merkmal, um fremde Aufnahmen vom Teilen auszuschliessen | Lokal. Kein Berechtigungsnachweis für den Server | Bis zum Rücksetzen bei erkannter Gastlöschung oder Wechsel der Gastkennung im anderen Tab, sonst wie Gastkennung | Aufnahme der aktuellen Sitzung zuordnen |
| `br.guest` in `localStorage` | [guest-api.js](../client/guest-api.js) und [net.js](../client/net.js) lesen für eigene ausgeblendete Kurse, Stimmen, persönliche Wertung, Schreiben, Löschantrag und Raumbeitritt samt Wiederverbindung. Eine erfolgreiche Schreibantwort oder ein Beitritt kann eine Kennung setzen | Lokal und Spielserver per Authorization-Header oder Beitrittsnachricht | Gast dauerhaft bis erkannte Gastlöschung. Gesperrter Speicher führt zur Sitzungslösung | Besitz, persönliche Wertung, Abstimmung und Archiv. Die öffentliche Raumliste braucht keine Kennung |
| `br.room.<Code>` in `sessionStorage` | Bei freigegebener Einladung und Beitritt lesen, zugeteiltes Raumticket sichern. Wiederverbindung nutzt das Ticket im Arbeitsspeicher. Bei verlorenem Ticket kann der Gastschlüssel einen getrennten Platz zurückholen und das alte Ticket ersetzen | Pro Tab und Spielursprung. Nur an eigenen WebSocket | Austritt entfernt den Eintrag. Sonst Ende der Tabsitzung, ggf. Browserwiederherstellung. Serverseitige Gültigkeit endet unabhängig mit dem Platz | Denselben Platz wiederfinden. Ohne Speicherung keine Garantie nach Reload |

### Cookies und sonstige Browserfunktionen

| Zugriff | Auslöser und Zweck | Bereich und Empfänger | Dauer und Löschkriterium | Technischer Bedarf |
| --- | --- | --- | --- | --- |
| Weitere Browserfunktionen | Keine eigene IndexedDB- oder Cache-API und kein eigener Service Worker. Auf den Spielrouten setzt Node kein Cookie. [backend.js](../client/backend.js) schliesst Cookies bei API-Aufrufen aus | Browser können passende Cookies bei Dokumenten, Ressourcen oder WebSocket-Handshake an den jeweiligen Host senden | Proxy und Browser separat prüfen | Keine weitere Cookie-Abhängigkeit des Spiels |
| `__Host-br-admin` | Anmeldung über [admin.js](../server/admin.js), nur für Betreiber. Zufällige Kennung mit HttpOnly, Secure und SameSite Strict. CSRF-Wert und Fallansicht nur im Arbeitsspeicher | Eigener Host, für alle Pfade des Hosts. Betrieb in einem eigenen Browserprofil empfohlen | Maximal 30 Minuten. Abmeldung oder Prozessneustart entwertet die Sitzung serverseitig | Geschützte Verwaltung. Admin-Routen mit `no-store` und Frame-Verbot |
| HTTP-Cache | [http.js](../server/http.js) liefert HTML und Ressourcen, einschliesslich lokaler Schriften und Bilder | Browser und ggf. Proxy | Gehashte JS-, CSS-, Textur-, Modell- und WASM-Dateien ein Jahr, sonst Revalidierung. API, Impressum, Datenschutz, Verwaltung, Health und Metriken mit `no-store` | Auslieferung und Wiederverwendung von Ressourcen |
| URL und Verlauf, Zwischenablage, JSON-Dateien | Raumcode beim Aufruf lesen, bei Beitritt und Austritt URL ersetzen. Einladung kopieren, Strecken laden, exportieren oder als Text auswählen jeweils auf Wunsch | Browser, Betriebssystem, ggf. ausgewählter Empfänger. URL samt Parametern erreicht beim Abruf Proxy und Server | Bis Ersetzen oder Löschen durch Nutzer oder System. Ausgetretene Räume können noch in geteilten Links stehen | Nur für Beitritt, Teilen oder Dateiaustausch |
| Sprache, Touch, Bildschirm, Eingabegeräte und Name des Grafiktreibers | Oberfläche, Grafik und Steuerung anpassen. Der Treibername zeigt nur, ob ein Grafikchip rechnet, und wird weder gespeichert noch gesendet. VR-Unterstützung prüfen, Headset-Sitzung auf Aktion starten | Im Spiel. Online gehen Fahrbefehle an den Server, keine Handgelenkkoordinaten | Laufzeit, individuelle Einstellungen wie oben. Betriebssystem-Berechtigungen separat | Bedienung und gewählter VR-Modus |

## Spielserver, flüchtige Daten und Übermittlung

[backend.js](../client/backend.js) verbietet bei API-Anfragen Weiterleitungen, Cookies und Referrer. Eine explizite Gastberechtigung wird getrennt davon übermittelt. [http.js](../server/http.js) setzt die Referrer-Richtlinie. Bei eigenen Anfragen erhält der Betreiber samt vorgeschalteten Diensten Verbindungsdaten. Zusätzliche Empfänger und dauerhafte Einträge stehen in den Tabellen.

| Zugriff | Auslöser und Zweck | Empfänger | Dauer und Löschkriterium | Technischer Bedarf |
| --- | --- | --- | --- | --- |
| Dokumente, Ressourcen, Impressum und Datenschutz einschliesslich der JSON-Fassungen | Aufruf der jeweiligen Seite. Angeforderter Pfad, ggf. Raumparameter, Netzwerk- und HTTP-Metadaten | Auslieferungsdienste, Proxy und Node | Anfrage, Cache und ggf. Infrastrukturprotokolle | Auslieferung, Anbieterinformation und Datenschutz |
| [community.js](../server/community.js), `GET /api/community/rooms` und `tracks` | Onlineansicht und Bibliothek. Öffentliche Raumliste ohne Gastkennung. Katalog mit Seitenposition und ggf. Gastberechtigung für eigene zurückgehaltene Kurse. Detailabfrage mit ID auch für eigene Stimme | Spielserver, Antwort an Abfragenden | Anfrage und laufende Ansicht. Personalisierte Katalogabrufe erneuern die Frist des bestehenden Gastprofils | Räume finden, Strecken wählen, privaten Prüfstatus und Stimmen anzeigen |
| Strecken- und Stimmabgabe | Veröffentlichen mit Freigabeversion, Autor und Kurs oder bewusstes Abstimmen mit Kurs-ID und Stimme | Spielserver, lokaler Wortfilter, sichtbare Kurse und Stimmensummen an Öffentlichkeit | Anfrage, danach SQLite | Nur für gewählte Veröffentlichung oder Stimme |
| [leaderboard.js](../client/leaderboard.js), `GET /api/leaderboard` und Replay | Lokaler SHA-256-Wert der Streckenversion, ggf. Gastberechtigung für eigene Position. Bei aktivierten Onlinefunktionen lädt [firstResult](../client/main.ts) die Rangliste nach dem Fahrtraining auf Palm Sprint automatisch. Der Abruf sendet keine Fahrzeit oder Eingaben. Replay per ID ohne Gastberechtigung. Ältere Schnittstelle `POST /query` akzeptiert auch die ganze Strecke | Spielserver, öffentliche Wertungen und Spuren an Abrufende | Anfrage und Anzeige. Abrufe des eigenen Rangs erneuern die Frist des bestehenden Gastprofils | Rangliste und Wiedergabe. Bekannte Layouts können über den Hash erkennbar sein |
| `POST /api/community/guest` | Beim ersten ausdrücklich freigegebenen Teilen einer Solofahrt ohne Gastschlüssel. Sendet zunächst nur die Freigabeversion. | Spielserver und eigenes Profil | Gastzuordnung in SQLite auch bei nachfolgend abgebrochener Fahrt, Schlüssel gemäss `br.guest` | Dieselbe Fahrt nach einer verlorenen Antwort demselben Gast zuordnen |
| [server/leaderboard.js](../server/leaderboard.js) und [replay-worker.js](../server/replay-worker.js) | Beim manuellen oder automatisch freigegebenen Teilen. Name, Auto, Farbe, Kurs, Regelstand und Eingaben nachsimulieren | Spielserver, öffentliche Bestleistung an Abrufende | Rohdaten bis zur Verarbeitung. Bis zwölf wartende Aufträge und zwei aktive Prüfungen, Abbruch nach 45 Sekunden je aktiver Prüfung. Ergebnis ggf. SQLite | Gültigkeit einer öffentlichen Solofahrt prüfen |
| [net.js](../client/net.js) und [index.js](../server/index.js), `/ws` | Nach Freigabe Raum eröffnen, beitreten oder wiederverbinden. Raumcode, ggf. Gastberechtigung und Ticket, Name, Auto, Kurs, Wünsche, Steuerung, Ping, feste Reaktionen, Archivabruf | Server, Spielzustand und Strecke an Mitspieler. Öffentliche Liste mit Host und Kurs bei offenen Räumen. Auch aus privaten Räumen können Bestzeiten und Replays öffentlich werden | Arbeitsspeicher je Verbindung und Raum, bis 512 Antwortmerker je Platz. Verwaiste Räume standardmässig nach 300 Sekunden abgeräumt (`ROOM_TTL`), spätestens bei Prozessende. Archiv und Wertung separat | Gemeinsame Simulation, Platzwiederherstellung und Ergebnis |
| [reports.js](../client/reports.js) und [moderation.js](../server/moderation.js) | Melden per Kategorie und Verweis ohne Gastberechtigung oder Freitext. Bestätigter Löschantrag mit Gastberechtigung, Vorgangsnummer zur Anzeige. Betreiberzugriff für Prüfung und Entscheidung mit eigener Berechtigung | Spielserver und befugte Moderation | Berechtigungsprüfung je Anfrage. Betreibergeheimnis in der Serverkonfiguration bis zum Austausch. Fälle in SQLite | Missbrauch bearbeiten und Löschauftrag zuordnen |

### Serverprotokolle und Betriebsdaten

| Zugriff | Auslöser und Zweck | Bereich und Empfänger | Dauer und Löschkriterium | Technischer Bedarf |
| --- | --- | --- | --- | --- |
| [json-api.js](../server/json-api.js) | API-Anfrage. Lese- und Schreibzähler je bestätigter Gastkennung bzw. anonym je Adresse sowie Gesamtlimit je Adresse. Standard ist die direkte Gegenstelle. Nur bei [fest konfiguriertem Proxy](../DEPLOYMENT.md#limits-am-reverse-proxy) kann eine einzelne weitergeleitete Adresse zählen | Im Node-Prozess pro Community- und Ranglisten-API. Keine IP-Spalte in SQLite | Bis Ablauf des 60-Sekunden-Fensters, Bereinigung per Timer auch bei Inaktivität. Höchstens 4096 Zählereinträge pro API | Anfragelast begrenzen |
| Node-Ausgaben, `/health` und `/metrics` | Start mit Port, feste Fehlerkategorien bei unerwarteten Fehlern. Keine eigene Liste einzelner Zugriffe. Aggregierte Raum-, Verbindungs-, Last-, Fehler- und Bytezähler | Betreiber. Health öffentlich, Metriken direkt per Loopback im Spielcontainer. Caddy sperrt deren Pfad, Node verwirft weitergeleitete Metrikanfragen | Zähler bis Prozessende. Ziel für eigene Serverprotokolle sind höchstens 14 Tage ab Erstellung. Umsetzung und Dauer externer Messreihen prüfen | Betrieb und Störungsanalyse. Keine Berechtigungen, Nutzereingaben oder Fehlerobjekte ins Anwendungslog übernehmen |
| [Caddy](../Caddyfile), [Container](../docker-compose.yml), Hosting und ggf. [Cloudflare](../deploy/cloudflare/README.md) | Verbindungsaufbau, TLS, Proxy, ggf. Fehlersuche, Filter, Bot-Schutz und Zugriffsstatistik. Mögliche IP-, Header-, Pfad- und Zeitangaben sowie zusätzliche Cookies | Betreiber und tatsächlich eingesetzte Dienstleister | Im Caddyfile kein Zugriffslog aktiviert. Fehlerprotokolle möglich. Keine Rotation in Compose festgelegt. Externe Protokolle bei Netzdachs und Cloudflare, Unterauftragnehmer und Fristen getrennt prüfen | Auslieferung erforderlich. Zusatzfunktionen einzeln begründen, deaktivieren oder vorab freigeben lassen |

### SQLite und Sicherungen

[store.js](../server/store.js), [moderation-schema.js](../server/moderation-schema.js), [automod.js](../server/automod.js) und [moderation.js](../server/moderation.js) verwenden auf beiden Routen dieselbe Datenbank. Der Betreiber hat Zugriff. Andere Empfänger sind je Zeile aufgeführt. Die Zuordnung über Hashes ist pseudonym. Automatisch ablaufen können [Gastprofile mit ihren zugehörigen Daten](DATENSCHUTZ.md#inaktive-gastprofile) und Entscheidungsnachweise.

| Tabelle | Auslöser und Zweck | Weitere Empfänger | Dauer und Löschkriterium | Technischer Bedarf |
| --- | --- | --- | --- | --- |
| `guests` | Bei erster Identifikation für Beitritt, Wertung, Veröffentlichung oder Stimme SHA-256 der vom Server erzeugten Berechtigung und separaten zufälligen Profilverweis ablegen, später nachschlagen. Einen Löschzeitpunkt in UTC-Millisekunden pro Profil in `expires_at` halten | Keine Weitergabe des Hashs als öffentlicher Spielername | Nach 24 Monaten ohne erneute Nutzung automatisch, vorher auf ausgeführten Löschantrag. Eine bestehende Verbindung schützt das Profil. Lokales Löschen kann die Zuordnung für den Nutzer unmöglich machen | Besitz und Berechtigungen |
| `tracks`, `results` | Online-Rundenende. Strecke je Gast und Layout, Zeitstempel, Partie, Runde, Spielerbezug und Zusammenfassung mit Kurs, Regelsatz, Format, Punkten, Siegen und Ergebnis | Eigenes Archiv über den zugeordneten Raumzugang | Bis Ersetzen, Gastlöschung oder zugehöriger Layoutentfernung. Jeweils 50 beim Abruf sind ein Leselimit | Späteres Abrufen des Archivs, für die Live-Simulation entbehrlich |
| `best_runs`, `best_replays` | Bestleistung pro Gast, Layout und Physik aus Onlinefahrt oder geprüfter Soloeinreichung. Spitzname, Zeit, Meldeverweis, Replay-ID, Startzeitpunkt, Auto, Farbe, Sektoren und Fahrspur. Bei neuen Aufzeichnungen auf eigenen Strecken zusätzlich Geometrie ohne Titel und ursprüngliche Bauteil-IDs | Sichtbare Wertungen und Replays öffentlich abrufbar. Archivierte Fahrten und gespeicherte Geometrie nur zur Prüfung | Bessere Zeit ersetzt frühere Spur, Name auch separat aktualisierbar. Löschung des Eintrags entfernt das Replay. Ausblenden behält den Datensatz | Bestenliste, persönliche Platzierung, Wiedergabe und Meldung |
| `community_tracks`, `publication_ids` | Kurse hochladen oder aktualisieren. ID, Eigentümer, Autor, Titel, Geometrie, Umgebung, Veröffentlichungszeit und Stimmensummen. Separater Höchstwert gegen ID-Wiederverwendung | Sichtbare Inhalte öffentlich, automatisch zurückgehaltene nur für Eigentümer und Moderation | Bis Korrektur, Entfernung oder Gastlöschung. Zahlenzähler bleibt dauerhaft. Lokale Kopien Dritter unabhängig | Katalog, stabile Verweise und Eigentümeransicht |
| `community_votes` | Stimme pro Kurs und Gast mit zufälligem Verweis setzen, ersetzen oder zurücknehmen | Eigene Stimme privat, Summen öffentlich, Einzelstimmen für die Moderation | Bis Rücknahme, Kursentfernung oder Gastlöschung | Mehrfachstimmen vermeiden |
| `reports` | Meldung, AutoMod-Fall oder Löschantrag. Kategorie, Ziel und Zeitpunkt, ggf. Titel, Geometrie, Hochladender oder Vorgangsnummer. Keine Spalte für Meldenden oder dessen Adresse | Berechtigte Moderation, Vorgangsnummer an Antragsteller | Bis Erledigung oder Löschung der zugehörigen Daten. Bei Gastlöschung ggf. verbleibender Sperrbezug ohne Titel, Geometrie und Hochladenden | Prüfung und Bearbeitung von Anträgen |
| `reported_runs` | Verknüpfung einer gemeldeten Wertung mit einem Fahrerfall | Moderation | Bis Fallabschluss, Ersetzung oder Entfernung der Wertung | Einzelprüfung der Fahrspur |
| `decisions` | Zeit, Bereich, Aktion, Ergebnis und ggf. interner Verweis ohne Fallinhalt | Nur berechtigter Datenbankbetrieb | Nach 30 Tagen beim Start und stündlich bereinigt | Entscheidungen nachvollziehen |
| `automod`, `restrictions` | Lokale Prüfung von Titel und Autor bei Übermittlung. Signatur, Grund und Freigabestatus je Kurs. Manuelle Entscheidung zu Fahrer, Layout, Upload oder Wertung mit Zustand und ggf. dauerhafter Sperre | Berechtigte Moderation, Sichtbarkeit beeinflusst öffentliche Abfragen | AutoMod bis Korrektur oder Entfernung, Freigabe kann für gleiche Signatur fortbestehen. Manuelle Sperre bis Freigabe, dauerhafter Vermerk ggf. über Inhaltsentfernung hinaus. Gastlöschung entfernt Fahrerbeschränkung | Wiederholung und Umgehung von Sperren begrenzen. Filter ohne Übermittlung an einen externen Prüfdienst |
| Datenbankdatei, WAL und externe Sicherungen | Transaktionen, Wiederanlauf und Backup aller enthaltenen Daten | Betreiber und Netzdachs | Logische Löschung garantiert keine sofortige physische Überschreibung. Ziel sind [höchstens 30 Tage](DATENSCHUTZ.md#löschfristen-im-betrieb) je Sicherung, Frist des Hosters unbestätigt. Vor Restore spätere Löschungen und Sperren nachziehen | Wiederherstellung und Datenintegrität |

**Löschwege getrennt behandeln.** Vor dem Löschen der Website-Daten bei Bedarf unter **Fahrerprofil → Löschung beantragen** den zugeordneten Serverbestand anfragen. Der Antrag selbst löscht noch keine Daten. Die automatische Löschung nach 24 Monaten Inaktivität läuft unabhängig weiter. Lokale Daten über den jeweiligen Browser entfernen. Entzug einer Freigabe, Anonymisierung eines Namens und Ausblenden einer Veröffentlichung haben jeweils andere Wirkungen.

## Anonymisierte Prüfmatrix

Messung mit Chromium, lokalem Produktionsbuild und frischen Browserprofilen.

| Prüfschritt | Ergebnis |
| --- | --- |
| Frisches Profil vor Speicherwahl | Keine dauerhaften Bedienhilfen |
| Ablehnen, JSON importieren und privat ins Ziel fahren | Lokale Strecke, Aufnahmemerkmal und Rekord. Keine Veröffentlichung |
| Erlauben und Editor öffnen | Bedienhilfen werden dauerhaft gespeichert |
| Im zweiten Tab widerrufen und altes Formular speichern | Der Widerruf bleibt wirksam, auch nach Neuladen |
| Raum anfordern und Veröffentlichungsfreigabe ablehnen | Kein Beitritt und keine neuen Datenbankzeilen |
| Raum nach separater Freigabe öffnen und verlassen | Gastberechtigung und Tabticket geschrieben, Ticket beim Austritt entfernt |
| Mit gesperrtem Browser- und Sitzungsspeicher importieren und fahren | Ziel und Bibliothek erreichbar. Änderungen bleiben in dieser Sitzung verfügbar |

### Testfälle wiederholen

Nach der [Testeinrichtung](../TESTING.md) mit Node 24 oder 26, Chromium und Python mit Playwright im Projektverzeichnis ausführen.

```sh
npm run build
node --test tests/storage-options.test.js tests/net-recovery.test.js
python3 tests/browser/storage_access.py
```

- [storage_access.py](../tests/browser/storage_access.py) startet pro Profil einen verpackten Spielserver mit leerem Datenverzeichnis. Es zählt Operationen nach Zweck, prüft Header, Cookie- und Verbindungsarten sowie Zeilenzahlen aller Nutzertabellen. Der technische ID-Zähler bleibt ausgenommen. Es speichert keine HAR-Dateien, Mitschnitte, Schlüsselwerte oder Datenbankauszüge.
- [storage-options.test.js](../tests/storage-options.test.js) prüft unter anderem ungültige Freigaben, Tabwechsel, gesperrten Speicher, Platzmangel und lokale Spielstände.
- Weitere Prüfungen betreffen [Veröffentlichungen](../TESTING.md#freigabe-und-moderation) und die [Wiederherstellung](../TESTING.md#website-und-wiederherstellung).

## Offene Abnahme vor der Veröffentlichung

### Tatsächliche Umgebung prüfen

1. Spielrevision, geplante Länder, Browser und beteiligte Dienste festhalten.
2. Die Website über die tatsächliche Proxy-Kette mit normalem und blockiertem Speicher prüfen.
3. Vor der Auswahl sowie nach Ablehnung, Zustimmung und Widerruf die Speicherzugriffe, Cookies und ausgehenden Verbindungen vergleichen.
4. Nur Kategorien, Empfänger, Zweck, Frist, Zähler und Abweichungen festhalten. Keine echten Werte, Kontoangaben, Headerinhalte, Rohprotokolle, Datenbankkopien oder unbereinigten Bildschirmbilder in GitHub. Löschung auf Gerät, in SQLite, in Sicherungen und beim Anbieter mit den Berechtigten überprüfen.

### Zuständigkeit und Rechtsprüfung

Die Zuordnung der Spielstände als funktional und der Bedienhilfen als optional ist eine **technische Arbeitsannahme**. Für jeden Tabellenpunkt sind Endgerätezugriff, anschliessende Datenverarbeitung, tatsächlicher Bedarf, Empfängerkreis und Aufbewahrung getrennt freizugeben. Dies gilt insbesondere für automatisch gespeicherte Rekorde, Wiederaufnahme, Gastkennung und Archiv.

| Prüfbereich | Zuständigkeit und offene Entscheidung |
| --- | --- |
| Betreiberstandort | Der Schweizer Betreiber hat seine Zuständigkeit und den Standort Deutschland für Spielserver und Backups bestätigt. [DSG](https://www.fedlex.admin.ch/eli/cc/2022/491/de) zu Verhältnismässigkeit, Voreinstellungen, Auftragsbearbeitung, Auslandbekanntgabe und Information sowie [FMG Art. 45c](https://www.fedlex.admin.ch/eli/cc/1997/2187_2187_2187/de) zum Umgang mit Daten auf fremden Geräten beachten. Erforderliche Information, Ablehnung und ggf. Einwilligung je Zweck klären. |
| Zielmärkte | Das Angebot richtet sich weltweit auch an Minderjährige. Bei EU/EWR-Bezug räumliche Anwendbarkeit und Anforderungen der [DSGVO](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=de) u. a. nach Art. 3, 5–8, 13, 17 und 44 ff. sowie die jeweilige Umsetzung von [Art. 5 Abs. 3 der ePrivacy-Richtlinie](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02002L0058-20091219) prüfen. Für Deutschland ggf. [§ 25 TDDDG](https://www.gesetze-im-internet.de/tdddg/__25.html). Weitere Länder und [Schutzmassnahmen für Kinder](DATENSCHUTZ.md#rechtliche-einordnung-vor-der-freigabe) getrennt prüfen. |
| Spielbetreiber | Eigene Zwecke, Server, Proxy, Veröffentlichung, Löschverfahren, Fristen, Verantwortliche, Auskunft, Widerruf und ggf. erforderliche Nachweise festlegen. Daten mit der Datenschutzerklärung in #85 abgleichen. Eine lokale Freigabemarkierung allein ist kein vollständiger Nachweis einer rechtlichen Einwilligung. |

Nach dieser Prüfung das passende Informations- und gegebenenfalls Einwilligungsverfahren für die Website festlegen.
