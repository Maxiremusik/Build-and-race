# Abnahmeprotokoll

## Flimmern bei Kamerabewegungen

Bei laufendem Vite-Server prüfen `python3 tests/browser/shimmer.py` und `python3 tests/browser/graphics_auto.py` die Darstellung in Chromium mit Software-WebGL. Die Tests verwenden `http://127.0.0.1:5173` oder `BASE_URL`.

Der erste Test verschiebt die Projektion bei 640 × 360 Pixeln in acht Schritten um insgesamt einen Pixel. Fahrzeugposition, Wetter, Licht und Kulissen bleiben gleich. Für jedes Bildpaar misst er die Änderung des RGB-Mittelwerts pro Pixel. Ein kleinerer quadratischer Mittelwert der Änderungen bedeutet weniger Schwankung bei dieser Bewegung. Die Grenzwerte beziehen sich auf SwiftShader. Die Fahrbahn wird auf allen drei Strecken gemessen, die beleuchteten Fenster auf Neon Switchback.

Der zweite Test simuliert 20, 40 und 60 Bilder pro Sekunde. Er prüft die Rückkehr zur vollen Auflösung und zur ursprünglichen Detailstufe sowie die Kantenglättung beim Start auf Desktop und emulierten Touchgeräten. Die Simulation liefert keine Bildraten für echte Mobilgeräte.

## Erste Fahrt und CrazyGames

Nach `npm run build` prüfen `node --test tests/onboarding.test.js tests/game-entry.test.js tests/platform.test.js` die Tastenbelegung, den SDK-Lebenszyklus, die Portalrichtlinie und Teilabrufe des Introvideos. Der Browsertest benötigt eine eigene Testdatenbank, da er eine Fahrt nach ausdrücklicher Freigabe an den lokalen Server schickt.

```sh
DATA_DIR="$(mktemp -d)" npm run dev
# In einem zweiten Terminal mit Python Playwright und Chromium
python3 tests/browser/onboarding.py
```

Der Test verwendet die Website auf Port 5173 und einen iframe auf Port 3001. Mit `BASE_URL` und `BR_FRAME_HOST` können die Adressen angepasst werden. `BR_CAPTURE_DIR` speichert Ansichten der einzelnen Schritte. Tastatur und Touch lösen die Pausen aus. Ab der ersten Kurve fährt der Referenzfahrer mit der normalen Physik. Nach der letzten Übung beschleunigt der Test die Simulation und lässt Zwischenbilder aus.

Geprüft werden falsche und richtige Eingaben, die angehaltene Rennuhr, der Gaststart, das lokale Ergebnis bei gestörter Verbindung, die freiwillige Veröffentlichung mit serverseitiger Replay-Prüfung, beide Ausgänge und der nächste Besuch. Das SDK wird simuliert, blockiert oder antwortet nicht. Die echte Portalvorschau und Tests auf Android und iOS stehen noch aus.

## Automatische Prüfungen auf GitHub

Für Pull Requests nach `main` und für den Stand nach dem Merge laufen vier Jobs.
Die beiden Node-Jobs prüfen mit Node 24 und 26 die Installation, die Typen, den Build und die Tests.
Node 26 prüft zusätzlich, ob die ausgelieferten Dateien aktuell sind und ob npm Schwachstellen ab Schweregrad „high“ meldet.
Der dritte Job startet das ausgelieferte Docker-Image und prüft in Chromium das Impressum, die Spieleinstiege, Einladungen, Lobbys, Assets, Ladefehler und eine eingebettete Fahrt bis zum Ziel. Anschliessend prüft er die Einbettung über HTTPS, die WebSocket-Verbindungen und die Wiederherstellung der Datenbank.
Der vierte Job prüft parallel den Solomodus beider Einstiege, die SDK-Einladung im Testframe, Ausfälle und historische Ranglisten.

Vor dem Push mit Node 26 lokal prüfen:

```sh
npm ci --ignore-scripts --engine-strict
npm run typecheck
npm run build
npm test
git status --short -- build dist
```

Geänderte und gelöschte Dateien in `build/` und `dist/` mit dem Quellcode einchecken.
Das gilt auch für Paketupdates, die den ausgelieferten Server oder die Browserdateien verändern.

## Handy-Steuerung und Rennstart

Das [Prüfprotokoll für #87](docs/MOBILTEST.md) enthält die Touch- und Fenstermatrix, die Messungen mit kaltem und warmem Cache, die vier Lastszenen und den Verlauf über zehn Szenenwechsel. Es nennt auch die noch ausstehende Geräteabnahme für Android und iOS.

## Ergebnis, Bauaufgabe und Streckenfortschritt

Für [#65](https://github.com/Maxiremusik/Build-and-race/issues/65) nach `npm ci` im Projektverzeichnis ausführen. Die Browsertests benötigen Playwright und Chromium. `finish_build.py` und `multiplayer_solo.py` starten jeweils einen eigenen Server mit temporärer Datenbank.

```sh
npm run build
node --test tests/first-build.test.js tests/progress.test.js tests/sector-times.test.js tests/data-sync.test.js
python3 tests/browser/finish_build.py
python3 tests/browser/multiplayer_solo.py
```

- `finish_build.py` prüft im Soloportal per Tastatur und Touch das Platzieren, Drehen, ein falsches Teil, Rückgängig und Überspringen. Der Test fährt die geschlossene Strecke bis ins Ziel, speichert sie, lädt die Bibliothek erneut und fährt ein Einzelrennen mit einer langsameren Revanche. Er ändert und testet eine Kopie, speichert sie separat und vergleicht Original, Entwurf und Bestzeit. Im Tastaturtest beginnt ein fortgesetzter Lauf ohne vollständige Aufzeichnung kurz vor dem letzten Tor von Palm Sprint. Das Spiel prüft den Zieleinlauf selbst. Der Test kontrolliert auch die Empfehlung bei 0, 1 und 8 Abschlüssen, frühere Rekorde und den gespeicherten Cup.
- Bei laufendem `npm run dev` prüft `python3 tests/browser/ghost_competition.py` die erste Bestzeit, die Sichtbarkeit des Ghosts, den ausgeschalteten Ghost, Highlights, Rangliste und den Neustart nach Zeitüberschreitung. `multiplayer_solo.py` deckt Solo, SDK-Einladung, die Spielleitung und Netzfehler ab.
- Alte Rekorde enthalten das Layout ohne Kurskennung. Ein exakter Treffer auf eine Serienstrecke zählt beim Umstieg auch bei anderem Namen oder früherer Physik. Eine damals geometrisch identische Kopie ist rückwirkend nicht unterscheidbar. Neue eigene Fahrten tragen dafür ein Kennzeichen. Die Synchronisation vereinigt die abgeschlossenen Kurskennungen unabhängig davon, welche Bestzeit gewinnt.

### Balancing

Die vorliegenden Bestzeiten und automatisierten Testfahrten ergeben keine belastbare Verteilung echter Fahrversuche. Bronze, Silber und Gold bleiben offen, bis pro Kurs genügend reale Erstfahrten und Wiederholungen einschliesslich abgebrochener Versuche für eine Auswertung vorliegen. Auch für eine tägliche Aufgabe fehlt eine gemessene Wiederholungsrate. Dafür wäre zu prüfen, wie oft Spieler nach dem ersten Ziel einen weiteren Versuch starten und an einem anderen Tag zurückkehren. Dieser Stand führt keine zusätzliche Messung ein.

## Solomodus, Einladungen und Ausfälle

Stand 15. Dezember 2026 für [#59](https://github.com/Maxiremusik/Build-and-race/issues/59). Nach dem Build mit Playwright 1.66.0, Chromium und OpenSSL aus dem Projektverzeichnis ausführen. Die Tests starten ihre eigenen Server mit temporären Datenbanken. Für die Lastmessung braucht es zusätzlich Caddy 2 im Suchpfad oder den absoluten Pfad in `CADDY`.

```sh
npm run build
node --test tests/multiplayer.test.js tests/net-recovery.test.js tests/network.test.js
python3 tests/browser/multiplayer_solo.py
python3 tests/browser/unified_leaderboard.py
node tests/proxy-load.mjs
```

### Ergebnisse im Browser

Auf macOS 27.0.1 mit Chromium 160.0.8195.19 lief das gebaute Spiel in einem fremden lokalen HTTPS-Frame. Unter `/` blieb der Multiplayer mit `web-only` verfügbar und mit `solo` abgeschaltet. Das SDK-Offline-Signal schaltete ein sonst aktives Portal auf Solo. Die Portaltests sperren externe Zugriffe. Der SDK-Ersatz beantwortet ausschliesslich Aufrufe der lokalen Testprofile.

| Fall | Geprüftes Ergebnis |
| --- | --- |
| `GAME_BACKEND=web-only`, SDK blockiert und separat mit simuliertem Data Module | Ab Einstieg trotz Einladung und `?backend=online` jeweils **0** Anfragen an `/api/`, **0** WebSockets und keine Datenbankeinträge. Datenschutz und Impressum liessen sich im Frame öffnen. Acht Kurse, Vorlagen, Garage mit fünf Autos und Farbe sowie Auswahl von Einzelrennen, Cup und Best of Three blieben zugänglich. Das freigegebene Data Module erhielt Bestzeiten ohne Ghost-Samples. |
| Editor und Netztrennung | Eine gültige importierte Strecke erhielt einen neuen Namen und eine andere Umgebung. Lokal gespeichert, neu geöffnet und im Editor getestet. Danach Browser offline geschaltet. Je Variante zwei Zieleinläufe mit Tastatureingaben, je eine Zwischen- und Zielzeit, Bestzeit und Ghost-Spur im Browser. Highlights nach Fahrt eins, sichtbarer persönlicher Ghost in Fahrt zwei und beim Zeitfahren. Das fortgesetzte Ergebnis zeigte „Lokale Zielzeit“ ohne Rang oder Upload. |
| Einladung mit simuliertem [SDK v3](https://docs.crazygames.com/sdk/game/) | Zwei frische Chromium-Prozesse. Browser A erstellte eine öffentliche Lobby. Bei gesperrter Zwischenablage blieb der Link auswählbar. Browser B öffnete die simulierte Spielseite mit dem verpackten Raumparameter. Doppelte Beitrittsereignisse während und nach der Freigabe führten zu genau einer Verbindung pro Browser. Beide fuhren ins Ziel. Zwei bestätigte Zeiten und zwei Replays in SQLite. Ab Rennstart kein öffentlicher Beitritt. Nach Austritt und Profilwechsel kein erneuter Beitritt. |
| Raumliste | Eine leere Liste führte direkt zu einer steuerbaren Fahrt. Fehler und Zeitüberschreitung boten eine erneute Abfrage an. Private Lobby unsichtbar, eine und zwei öffentliche Lobbys sichtbar. Zwischen Anzeige und Klick gefüllte oder geschlossene Lobby abgewiesen. Nach Hostwechsel konnte der letzte Fahrer direkt solo starten. Der WebSocket-Test prüft zusätzlich den Start zwischen Anzeige und Beitritt sowie Zuschauer per direktem Code. |
| Abbruch nach dem letzten Checkpoint | Netz vor der Ziellinie getrennt. Die Bestfahrt lag vor dem ersten Teilen lokal vor. HTTP 503, danach serverseitig gespeicherte Fahrt mit verlorener Antwort. Beim bewussten Wiederholen blieben ein Gast, eine Bestzeit und dieselbe Replay-ID erhalten. Die nächste Startaufstellung brach den vorherigen Upload ab. Eine trotzdem verspätete Antwort veränderte den neuen Lauf nicht. Widerruf während der Gastreservierung verhinderte die Übertragung der Eingaben. |

**Vergleich der Zeiten.** Die gemeinsame historische Rangliste behält die schnellste bestätigte Zeit pro Gast und Layout. Die frühere Fahrt mit Fahrzeugkontakt (2,000 s) bleibt ausserhalb der Rangliste. Der Browsertest zeigt 4,050 s mit unbekanntem Regelstand, 4,550 s mit als `br-bicycle-v6` markierter Testspur und 5,550 s mit aktuellem Regelstand. Sektoren und Wiedergabe stammen von der gewerteten Fahrt. Für neue Wettbewerbe vorab dasselbe Layout und dieselbe aktuelle Physik festlegen. Frühere und unbekannte Regelstände bleiben für die Historie und den Ghost-Vergleich sichtbar. Lokale Bestzeiten erhalten erst nach erfolgreicher Serverprüfung eine öffentliche Platzierung.

### SDK und offene Portalabnahme

Zusätzlich wurde die [Originaldatei des HTML5-SDK v3](https://sdk.crazygames.com/crazygames-sdk-v3.js) lokal in Chromium geladen (SHA-256 `bb166a1a847b636cefb2b279b7751a83c89e2f834b9ff9dc19e05dac6b13f6f0`). Im SDK-Modus `local` erzeugte `game.inviteLink({room})` einen Platzhalter mit `czy_invite_params`. Das Spiel kopierte nur den Raumcode. Mit den vom SDK erzeugten Parametern am lokalen Einstieg lieferte `game.inviteParams.room` den richtigen Code. Das zweite Profil trat nach Freigabe demselben Raum bei.

**Noch offen im echten Portal.** Der Betreiber benötigt die zugelassene externe Spiel-URL und die reale Frame-Kette aus [dem Gesamtplan](https://github.com/Maxiremusik/Build-and-race/issues/32). In der [Portalvorschau](DEPLOYMENT.md#einbettung-unter-crazygames) mit zwei frischen Browsern den kopierten Link aufrufen. Er muss die CrazyGames-Spielseite öffnen, ohne Frame-URL, Spielserver-Gastschlüssel oder Ticket. Zielraum, einmaligen Beitritt, volle und private Lobby, Ende der Beitrittsmöglichkeit beim Start, zwei Zielzeiten und Austritt prüfen. Version, Datum und Ergebnis ohne Zugangsdaten festhalten.

### Last hinter Caddy

Der Test läuft ausschliesslich auf Loopback mit eigener Node-Instanz, eigener SQLite-Datei, temporärem TLS-Zertifikat und den Proxyregeln aus dem Caddyfile. Die Systemvertrauensliste bleibt unverändert. Apple M2 Pro, 10 Kerne, 16 GiB, macOS 27.0.1, Node 26.8.2, Caddy 2.11.9. Pro Stufe ein Rennen je Raum auf der kurzen Abnahmestrecke, 60 Simulationsschritte und 20 Eingaben je Fahrer und Sekunde. Gleichzeitig je Raum eine Veröffentlichung, eine nachsimulierte Fahrt, ein Replay-Abruf und sechs Ranglistenabfragen.

| Räume × Fahrer | Dauer | Node-CPU¹ | RSS Ende | WSS-Ping p95 | HTTPS p95 | WS aus / ein in KiB/s | Ausgelassene Schritte | Unerwartete Fehler |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 × 2 | 7,67 s | 3,54 % | 86,55 MiB | 1,21 ms | 44,62 ms | 19,37 / 2,64 | 0 | 0 |
| 1 × 8 | 7,88 s | 4,41 % | 87,58 MiB | 2,88 ms | 50,55 ms | 234,71 / 10,41 | 0 | 0 |
| 3 × 8 | 7,87 s | 7,51 % | 75,92 MiB | 5,97 ms | 51,53 ms | 703,49 / 30,52 | 0 | 0 |

¹ CPU-Zeit des Spielprozesses geteilt durch die Laufzeit, 100 % entspricht einem Kern. Die Bandbreite erfasst die WebSocket-Nutzdaten ohne TLS. Die Laufzeiten umfassen den Aufbau der Räume bis zur Ergebnisprüfung. HTTPS p95 umfasst bei einem Raum nur neun Anfragen. Weder Internetlatenz noch eine Dauerlast wurden gemessen.

**Abbruchkriterien.** Keine weitere Stufe bei fehlendem Zieleinlauf, unerwartetem HTTP- oder WebSocket-Fehler, Schreibfehler, ausgelassenem Schritt, WSS-p95 ab 250 ms, HTTPS-p95 ab 2 s oder mittlerer Node-CPU ab 85 % eines Kerns.

**Ausfall und Wiederanlauf.** Neunter Fahrer, Doppelbeitritt und fremdes Ticket wurden abgewiesen. Nach Verbindungsabbruch wechselte der Host. Mit gültigem Ticket kam derselbe Fahrer auf seinen Platz zurück. Der WebSocket-Test prüft, dass auch nach dem Rennstart die SDK-Raumkennung für alle Fahrer gleich bleibt. Ein neuer Tab mit demselben Gastschlüssel konnte einen getrennten Platz ohne gespeichertes Ticket zurückholen. Das alte Ticket, fremde Tickets und ein Doppelbeitritt bei aktiver Verbindung wurden abgewiesen. Der Moderationstest aus #109 prüft ausserdem, dass ein ausgeschlossener Fahrer mit und ohne Ticket abgewiesen wird. Nach Ablauf eines leeren Raums (`ROOM_TTL=1` im Test) war der alte Code ungültig. Hinter demselben Caddy erhielt Gast A beim 49. Schreibzugriff HTTP 429, Gast B unmittelbar danach HTTP 200. Vom Stoppsignal bis zum erfolgreichen HTTPS-Healthcheck nach dem Neustart vergingen 131,32 ms. Der laufende Raum war verloren. Rangliste, Replay und Streckenkatalog waren unverändert.

**Betriebsempfehlung.** Auf dem Zielsystem zunächst einen Raum freigeben und die Stufen mit langen Kursen, Hindernissen und realer Netzlatenz wiederholen. Erst bei stabilen Messwerten schrittweise erhöhen. Die drei gleichzeitig gefahrenen Räume zeigen einen kurzen Funktionstest. `MAX_ROOMS=32` ist die konfigurierte Obergrenze. Eine sichere Dauerkapazität ist offen.

## Impressum und Kontakt

Mit Node 24 oder 26, Chromium und Playwright nach `npm run build` ausschliesslich die synthetischen Testwerte laden.

```bash
node --test tests/impressum.test.js
IMPRESSUM_JSON="$(cat tests/support/impressum.json)" HOST=127.0.0.1 DATA_DIR="$(mktemp -d)" npm start
# In einem zweiten Terminal
python3 tests/browser/impressum.py
```

Der HTTP-Test prüft GET, HEAD, Methoden, Konfiguration und HTML-Escaping. Der Browser-Test prüft bei 640 × 320 ohne WebGL den Direktabruf mit deaktiviertem JavaScript, die Rücknavigation sowie beide Spieleinstiege mit Tastatur. Er kontrolliert Kontakt, Scrollen, Fokus, die noch ungespeicherte Namenseingabe und die Streckenauswahl nach der Rückkehr. Im simulierten iframe prüft er zusätzlich das Schliessen per Escape und Schaltfläche sowie die Wiederholung nach einem Ladefehler. Für Vite dieselbe Variable beim Start von `npm run dev` setzen und den Test mit `BR_URL=http://127.0.0.1:5173` ausführen.

Die eingebettete Ansicht enthält nur Text und Schaltflächen. Es gibt dort keine ausgehenden Links, Mail- oder Telefonlinks und keinen Fensterwechsel. Die Prüfung der aktuellen Portalvorgaben, der echten CrazyGames-Vorschau und der Betreiberangaben bleibt Teil der [privaten Freigabe](docs/IMPRESSUM-CHECKLISTE.md).

## Datenschutz und Löschweg

Nach `npm ci` mit Node 24 oder 26, Python Playwright und Chromium ausführen. Der Browsertest startet selbst den verpackten Server auf Loopback mit leerer Datenbank, fiktivem Impressum und einem nur für diesen Lauf erzeugten Betreiberzugang. Er schreibt weder Schlüssel noch Vorgangsnummern in das Protokoll.

```sh
npm run build
node --test tests/privacy.test.js tests/guest-retention.test.js tests/impressum.test.js tests/publication.test.js tests/moderation.test.js tests/admin.test.js
python3 tests/browser/privacy.py
```

Die [Tests zur Inaktivität](tests/guest-retention.test.js) verwenden temporäre Datenbanken und eine simulierte Uhr. Sie prüfen den Übergang von Schema 7 auf 8, die Fristgrenze am Schalttag, Neustart, stündliche Bereinigung, verbundene Fahrer, einen erneuten Zugriff zwischen Gruppen und das Zurückrollen einer fehlgeschlagenen Löschung. [HTTP und WebSocket](tests/moderation.test.js) decken die persönlichen Abrufe, Veröffentlichungen und Wiederbeitritte ab.

**Technischer Nachweis für [#85](https://github.com/Maxiremusik/Build-and-race/issues/85)**

| Prüfung | Beobachtung in Chromium 156 |
| --- | --- |
| Direktaufruf bei 320 × 568 | Ohne JavaScript und WebGL waren die deutsche Seite und der Kontakt lesbar, ohne horizontales Scrollen. Mit Tab, Enter und Leertaste liessen sich Sprache, Textabschnitte und Rückweg zum Spiel bedienen. |
| Website bei 568 × 320 | Die englische Verlinkung aus Hub und Einstellungen öffnete den Hinweis im eigenen Tab. Eine ungespeicherte Änderung und der Tastaturfokus blieben erhalten. |
| Simulierter Portal-Frame bei 640 × 320 | Ohne Popup-Recht waren Wiederholung nach Ladefehler, Schliessen und Escape möglich. Kursauswahl, Einstellungen, Multiplayer-Formular, Streckendetails und Editor blieben erhalten. Der Abruf nach einer Veröffentlichung enthielt weder Gastberechtigung noch Cookie oder Referrer. |
| Fahrt und Freigabe | Im Countdown pausiert, über Einstellungen die Hinweise geöffnet und bis ins Ziel weitergefahren. Im Ergebnis und über der Freigabe gelesen. Bis zur Bestätigung kein POST und keine Einträge in den geprüften Nutzertabellen. |
| Synthetischer Löschantrag | Die Testfahrt veröffentlicht und im Fahrerprofil die Löschung bestätigt. Die angezeigte Vorgangsnummer passte zum privaten Fall. Das Replay war vor der Entscheidung abrufbar. Nach `erase` durch den Testbetreiber lieferte es HTTP 404. Die geprüften Nutzertabellen waren leer, der lokale Rekord blieb erhalten. |

Die HTTP-Tests prüfen die Übereinstimmung der HTML- und JSON-Texte einschliesslich `/datenschutz.json`, GET und HEAD, abgewiesene Methoden, Textausgabe, Konfiguration und Entwurfsstatus. Sie prüfen auch, dass ein fremdes Impressum keine Dienstleister des Projekts übernimmt. Die beiden Sprachfassungen wurden zusätzlich mit Vite im Entwicklungs- und Vorschaumodus abgerufen.

Die Browserprüfung verwendet eine fiktive Kontaktadresse und den ausgelieferten zweisprachigen Text. Sie öffnet den Abschnitt für Kinder per Tastatur, prüft den Kontakt im reinen Solo-Modus ohne Spiel-API und unterscheidet die Löschung der Gastdaten vom zeitlich begrenzten Entscheidungsnachweis. Die Tests der Moderation und Verwaltung ergänzen die Prüfung von Löschung, Sperren und Protokollbereinigung.

Unter Node 24.22.3 und 26.15.0 bestanden Build, Typprüfung und alle 232 Tests. Beim ersten vollständigen Lauf mit Node 26 verfehlte `hand-crossplay.test.js` das Zeitfenster für das Ausrollen. Der Einzeltest und die vollständige Wiederholung bestanden ohne Änderung an diesem Test.

**Freigabe der Projekttexte.** Die HTTP-Tests vergleichen die freigegebene deutsche und englische Fassung mit einer fiktiven Postanschrift auf allen drei Routen. Eine fehlende Anschrift, ein eigenes Impressum ohne Ergänzungen und eine explizite Entwurfsfassung lösen weiterhin eine Warnung aus. Die Browserprüfung verwendet ein simuliertes SDK. Aktuelle Portalregeln, echte Einbettung, reale Kontaktwege, Betriebsfristen, Sicherungen und Rechtsprüfung sind in der [privaten Abnahme](docs/DATENSCHUTZ.md#private-abnahme-und-freigabe) separat festzuhalten.

**Freigabecheck für den Host.** `tests/privacy.test.js` prüft die [Abnahme](DEPLOYMENT.md#einbettung-unter-crazygames) mit synthetischen Kontaktdaten und einem lokalen HTTP-Server. Die Gegenproben umfassen einen abweichenden freigegebenen englischen Absatz, eine eigene Installation, ein nachträglich eingefügtes Skript, einen veralteten Schrägstrichpfad, andere Lizenztexte und ältere JS- oder CSS-Dateinamen. Die vor dem Test gebauten Dateien in `build/` und `dist/` dienen als Referenz.

## Spieleinstiege

`node --test tests/game-entry.test.js` prüft nach `npm run build` die HTML-Antworten für `GET` und `HEAD`, die Profilwahl, `/health`, die API und den WebSocket-Verbindungsaufbau unter `/ws`.

Der Browsercheck fügt auf `/`, `/crazygames` und `/crazygames/` nachträglich einen externen Link und eine Fußzeile in der bekannten Form des Hosters ein. Beide bleiben unsichtbar. Die spielinternen Einträge für Datenschutz und Impressum müssen weiterhin sichtbar sein.

`python3 tests/browser/game_entry.py` prüft mit Playwright und Chromium beide Profile, Einladungen, Neuladen und Lobby-Austritt. Der Test simuliert ausserdem einen Frame mit gesperrtem Sitzungsspeicher. Standard ist ein lokaler Testserver mit `npm start` auf Port 3000. Für Vite bei laufendem `npm run dev` den Test mit `BR_URL=http://127.0.0.1:5173 python3 tests/browser/game_entry.py` starten. Für Docker die lokal veröffentlichte Adresse als `BR_URL` angeben.

Nach `npm run build` und `npm start` prüft `python3 tests/browser/game_assets.py` mit Playwright und Chromium die Routen `/`, `/crazygames` und `/crazygames/` in je einem frischen Browserkontext. Der Test erfasst Netzwerkfehler und MIME-Typen vom ersten Aufruf bis zum Rennstart, öffnet alle acht Streckenbriefings, die Garage und den Editor und lädt alle sieben Schriftdateien. Bei simulierten 404-Antworten und abgebrochenen Downloads prüft er die deutsche und englische Fehlermeldung sowie das manuelle Neuladen mit unveränderter URL. Über `BR_URL` lässt sich ein anderer Produktionsserver angeben.

## Öffentliche Startseite und mobile Ladezeit

`node --test tests/game-entry.test.js` prüft zusätzlich die konfigurierte Domain, Canonical und JSON-LD, die Indexierungsheader, Sitemap, robots.txt und echte 404-Antworten. `tests/browser/game_assets.py` vergleicht den HTML-Quelltext mit dem gerenderten Einstieg und dem Race Hub. Vor der Namensbestätigung prüft der Test, dass die grossen 3D-Module noch nicht geladen wurden. `tests/browser/hub_layout.py` prüft auch die Position der Startschaltfläche.

Lokaler Vergleich mit `main` bei `36856c7`, jeweils Median aus fünf Erstbesuchen mit leerem Cache. Chromium 156, Playwright, 390 × 844 CSS-Pixel, Pixeldichte 2, Touch, vierfache CPU-Drosselung, 80 ms Latenz, 4 Mbit/s Download und 1 Mbit/s Upload. Beide Produktions-Builds liefen auf Loopback ohne Kompression. Mit `web-vitals` 5.3.0 im Testbrowser die grösste Inhaltsdarstellung (LCP), Layoutverschiebungen (CLS) und Interaktionslatenz (INP) aufgezeichnet. 3,4 Sekunden nach dem Laden des Formulars ins Namensfeld tippen, „Racer“ eingeben, den Race Hub öffnen und nach weiteren 1,5 Sekunden auswerten.

| Stand | LCP | CLS | INP | Übertragene Ressourcen vor Eingabe, ohne HTML |
| --- | ---: | ---: | ---: | ---: |
| Vorher | 2.736 ms | 0,0016 | 288 ms | 1.400 kB |
| Mit öffentlichem Einstieg | 1.736 ms | 0 | 320 ms | 562 kB |

Der erste sichtbare Inhalt (FCP) erschien nach 556 statt 492 ms. Die INP-Werte streuten bei CPU-Drosselung von 280 bis 648 ms vorher und von 248 bis 376 ms danach. Der Median stieg um 32 ms. Die Labormessung erfasst nur den Weg bis in den Race Hub. Felddaten echter Besuche nach dem Rollout separat auswerten.

Zur Wiederholung beide Produktionsserver auf getrennten Ports starten, beispielsweise 3103 und 3105. Das Messskript benötigt Playwright und Chromium. Die Messbibliothek wird nur im Testbrowser eingebunden.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" web-vitals@5.3.0
python3 tests/browser/mobile_vitals.py "$tools/node_modules/web-vitals/dist/web-vitals.iife.js" \
  http://127.0.0.1:3103 http://127.0.0.1:3105
```

## CrazyGames-Sitzung

`client/session.js` erzeugt pro Dokument einen Adapter aus `client/platform.js`. Nur unter `/crazygames` und `/crazygames/` lädt er das [HTML5-SDK v3](https://docs.crazygames.com/sdk/intro/). Download und Initialisierung haben zusammen acht Sekunden Zeit, die erste Nutzerabfrage weitere 2,5 Sekunden. Währenddessen ist eine Ladeanzeige sichtbar. Fehler einzelner Module lassen die übrigen Funktionen nutzbar. Ein späteres Ergebnis der Erstabfrage kann keinen zwischenzeitlichen Nutzerwechsel rückgängig machen.

| Zustand | Meldung an das Spielmodul |
| --- | --- |
| Erste Importe von Spiel und Renderer | Ein gemeinsames Paar `loadingStart()` und `loadingStop()`, auch bei einem Ladefehler. Ein bereits geladenes Modul löst keine neue Meldung aus. |
| Hub, Garage, Lobby, Countdown, Editor, Zuschauer, Ranglisten-Replay, Highlights und Ergebnisse | Keine aktive Spielzeit. |
| Steuerbares Fahrtraining, Rennen, Zeitfahren und Testfahrt im Editor | `gameplayStart()` nach dem ersten steuerbaren Bild und nach einer echten Fortsetzung. |
| Menü, Fokus- oder Trackingverlust, Verbindungsabbruch, Ziel, Zeitlimit und Verlassen | Einmal `gameplayStop()` beim Ende der Steuerbarkeit. Ein wieder fokussiertes Fenster allein beendet keine Pause. Beim Wiederbeitritt entscheidet der aktuelle Serverzustand. |
| Respawn oder Rücksetzen zum Start bei durchgehender Steuerung | Kein Ereignis. „Erneut fahren“ nach einem Ergebnis beginnt mit der nächsten steuerbaren Fahrt. |

Die optionale Erfolgsanimation `happytime()` bleibt aus. Die erste lokal gespeicherte Zeit kann auch nach einem Profilwechsel oder verlorenen Browserdaten entstehen.

**Nutzerdaten.** Die gespeicherte Sprachwahl hat Vorrang. Im Portal folgt die Sprache aus `user.systemInfo`. Ohne SDK-Sprachangabe und auf der Website gilt die Browsersprache. Fehlt die passende Übersetzung, ist die Standardsprache Englisch. Der SDK-Gerätetyp geht der Touch-Erkennung vor, auch bei Laptops mit Touchscreen. `game.settings` und sein Listener steuern Plattformsperren für Ton und Reaktionen. Der lokale Stummschalter und die Lautstärke bleiben getrennt. Der Gast behält die bisherigen lokalen Schlüssel. Vor dem Beitritt zeigt die Lobby den verfügbaren CrazyGames-Namen an. Für geteilte lokale Fahrten und Kurse gilt der separat gewählte Spitzname. Gastschlüssel und Raumtickets werden beim Login nicht übernommen. Eine serverseitige Zuordnung würde einen auf dem Server verifizierten Identitätsnachweis erfordern. Die Speicherbereiche sind unter [CrazyGames-Spielstände](#crazygames-spielstände) beschrieben.

**Werbung.** Im Web und im Basic Launch ist kein Anbieter konfiguriert. Der Test übergibt dem Adapter eine lokale Funktion für `midgame`. Sie ist nur nach einem abgeschlossenen Sololauf in der Ergebnisansicht zulässig. Eine spätere Aktivierung erfordert die Freigabe des Spiels und eine Änderung der Anwendung. URL und Spielstand können sie nicht einschalten.

`python3 tests/browser/refresh_rates.py` vergleicht die Zielzeit, die Zwischenzeiten und sämtliche Ghost-Posen derselben Fahrt auf einer kurzen Geraden in drei frischen Browserprofilen. Der Test variiert im Produktionsclient nur die Zeitstempel von `requestAnimationFrame` zwischen simulierten 60, 144 und 165 Hz. Das Ergebnis sagt nichts über die erreichbare Bildrate der Hardware aus.

Für eine zusätzliche lokale Kontrolle die [offizielle v3-Datei](https://sdk.crazygames.com/crazygames-sdk-v3.js) ausserhalb des Repositorys ablegen und `python3 tests/browser/crazygames_sdk_local.py /pfad/zur/crazygames-sdk-v3.js` aufrufen. Der Test setzt einen lokalen Build unter `BR_URL` voraus, bedient die Skriptanfrage aus der Datei und blockiert externe HTTP-Aufrufe. Er prüft den lokalen Modus, Ton- und Chatvorgaben, Einladungsformat, Data-API, Training, Pause und CSP. Bei einem neuen Hash die eingesetzten SDK-Stile und die echten Portalaufrufe erneut prüfen.

`python3 tests/browser/crazygames_launch.py` prüft mit einem lokalen SDK-Ersatz die zehn [vorgegebenen Fenstergrössen](https://docs.crazygames.com/requirements/gameplay/) bei DPR 1 sowie ein Hochformat. Es prüft den Startknopf, den Datenschutzzugang im Tablet-Profil, die vier Ränder, Überschneidungen, die Sprachauswahl, den Zustand der Steuerung und die Ereignisfolge. `CHROME_BIN` wählt eine konkrete lokale Browserdatei. Die CI nutzt Chromium, Chrome und Edge. Hintergründe und offene Prüfungen stehen im [Basic-Launch-Protokoll](docs/CRAZYGAMES.md).

**Automatische Prüfung.** `node --test tests/platform.test.js` prüft Ereignisfolgen, Ausfälle, verspätete Antworten, Kontowechsel, Datenbereiche und simulierte Anzeigen mit Fehler, Abbruch, Zeitüberschreitung und mehrfachen Rückrufen. Nach `npm run build` und `npm start` führt `python3 tests/browser/crazygames_session.py` auf einem lokalen Testserver eine Fahrt im sichtbaren Frame aus. Playwright beantwortet den SDK-Abruf selbst. Der Test prüft Ton, Eingaben, Scrollposition, überlagerte Pausen, Fahrzeugzustand, Zieleinlauf und Highlights. Er erwartet genau `Start → Stop → Start → Stop`. Die Tests für Spieleinstiege und Assets prüfen auch die Anzahl der SDK-Abrufe. Auf `/` muss sie null sein.

**Manuelle Abnahme.** In der echten Portalvorschau die Freigabe der Einbettung, die SDK-Ereignisanzeige, An- und Abmeldung sowie die Plattform-Stummschaltung prüfen. Auf echten Mobilgeräten und im Headset Fokusverlust und Rückkehr wiederholen. Die lokalen Tests verwenden simulierte Plattformdaten und erzeugen keinen Werbeverkehr.

## Speicherzugriffe

Die [Bestandsaufnahme mit Prüfmatrix](docs/SPEICHERZUGRIFFE.md) trennt Website, Frame, SDK, Serverbetrieb und SQLite. Nach dem Build mit Playwright und Chromium ausführen.

```sh
node --test tests/storage-options.test.js tests/data-sync.test.js tests/net-recovery.test.js
python3 tests/browser/storage_access.py
```

Der Browsertest startet selbst den ausgelieferten Server mit einer neuen Datenbank pro Profil. Zwei simulierte HTTPS-Websites prüfen den Portalstart mit gesperrtem Web Storage. Nach dem Neuladen bleiben Antworten für Gäste und Konten getrennt. Der Test kontrolliert die Cookie-Partition, den Pfad, abgelehnte und offene Fragen sowie den Neustart nach dem Löschen der Cookies. Er prüft die Zugriffe vor einer Wahl, nach Ablehnung, nach Zustimmung und nach Widerruf im zweiten Tab. Er prüft auch, ob der erste Portal-Tab nach erneuter Freigabe im zweiten Tab ohne Neuladen wieder liest und Änderungen schreibt. Weitere Fälle betreffen gesperrten Speicher und den separaten Dialog vor einem Raumbeitritt. Das SDK ist simuliert. [Ausstehende Abnahme in der echten Umgebung](docs/SPEICHERZUGRIFFE.md#offene-abnahme-vor-der-veröffentlichung).

## Freigabe und Moderation

`node --test tests/admin.test.js` prüft das Betreiberportal mit getrennten Rollen und Wegwerfdatenbanken. Nach `npm run build` startet `python3 tests/browser/admin.py` den ausgelieferten Server auf einem freien Loopback-Port und prüft zwei unabhängige Chromium-Sitzungen mit zur Laufzeit erzeugten Schlüsseln. Der Test umfasst alle fünf Fallarten, mehr als 50 Fälle, Direktzugriffe, Live-Räume, Tastaturfokus, 360 Pixel Breite, parallele Entscheidungen und eine nach dem Speichern verlorene Serverantwort. Die isolierten Tests benötigen keine produktiven Zugangsdaten.

`node --test tests/automod.test.js tests/moderation.test.js tests/publication.test.js tests/data-sync.test.js` prüft mit Wegwerfdaten die Freigabeversion, wartende Schreibaufträge, getrennte Profile, Namensfilter, Titeländerungen, Authentisierung, Sperren, Wiederfreigabe, Anonymisierung und Löschung. Die Tests kontrollieren auch Nutzer ohne Betreiberrechte, direkte Replay-URLs, laufende Räume, kopierte Layouts, Stimmen, Archiv und Streckenwünsche.

Nach dem Build auf einem **lokalen Testserver mit eigener leerer Datenbank** ausführen. Der erste Test stellt eine echte Löschanfrage für einen synthetischen Gast. Die ersten beiden Tests laufen in der CI gegen den isolierten Spielcontainer.

```sh
python3 tests/browser/publication.py
python3 tests/browser/automod.py
python3 tests/browser/community.py
```

Der erste Ablauf prüft die automatische Veröffentlichung nach Freigabe und das erneute Laden ohne doppelten Upload. Danach fährt er privat auf der Website ins Ziel, zählt Schreibanfragen und prüft Ablehnung, Wiederherstellung im Portal, fehlgeschlagenes Teilen, Widerruf, Kontowechsel im offenen Dialog und spätere Freigabe. Der zweite lädt einen auffälligen Titel hoch und vergleicht die Sichtbarkeit für den Ersteller und einen zweiten Gast nach einem Neuladen. Die Servertests prüfen zusätzlich erneutes Einreichen, Freigabe, Fremdkopien, Löschung und den Entzug bestehender Direktzugriffe. Der dritte prüft mit zwei Browserprofilen Editor und Bibliothek, Rangliste, Meldungen aus drei Ansichten, Lobby und Rennen. Die [Betriebsanleitung](docs/VEROEFFENTLICHUNG.md) nennt die noch ausstehenden Betreiber- und Portalprüfungen.

## Erste Fahrt im Portal

`node --test tests/first-drive.test.js` prüft Sprachpriorität, Übersetzungsschlüssel, Streckendaten, Bauteile, Serverfehler und die Hinweise für Kurven, Tore und Neustarts. Die deutschen Texte sind Schlüssel in `client/messages.js`. Übersetze nur Oberflächentexte mit `tr()`. Namen von Fahrern und eigenen Kursen bleiben unverändert.

Die Fahrtipps haben pro Profil jeweils ein durchgehendes Zeitfenster. Der Kurventipp endet spätestens nach vier Sekunden, die übrigen Fahrtipps nach sieben Sekunden. Prüfe zusätzlich mit `node --test tests/storage-options.test.js`, dass die gesehenen Tipps ohne Freigabe im Arbeitsspeicher bleiben, ein anderes Profil eigene Tipps erhält und ein voller Speicher keine Streckenvorschau oder Ghost-Aufzeichnung für einen Tipp verdrängt.

`tests/browser/first_drive.py` lässt das Auto nach der ersten Eingabe fünf Sekunden stehen. Es prüft auch das automatische Ausblenden im Hochformat, eine Pause während des Starttipps, einen zweiten Start nach Freigabe und Neuladen sowie den Richtungspfeil nach Ablauf des Checkpoint-Hinweises. `tests/browser/onboarding.py` prüft auf der Website und im Portal, dass pro Trainingsschritt genau eine zur Eingabe passende Anweisung sichtbar ist.

Nach `npm run build` einen lokalen Testserver mit einer eigenen Testdatenbank starten. `BR_URL=http://127.0.0.1:3000 python3 tests/browser/first_drive.py` legt dort eine bestätigte Bestzeit an. Playwright prüft den direkten Gaststart, den Kurswechsel, die Cup-Vorauswahl, eigene Tasten, Touch mit linken Pedalen, beide Reset-Fälle, verpasste Tore, automatische Bergung, Zeitlimit, Zeitfahren, eine lokale Fahrt mit erneut geöffnetem Ergebnis, Ghost, Einladung, zwei Fahrer, Editor und Offlinefehler. Das SDK wird simuliert oder blockiert. `tests/browser/hub_layout.py` und `tests/browser/mobile_landscape.py` ergänzen die Fenstergrößen und die Touchbedienung.

## CrazyGames-Spielstände

Zum Test des optionalen Abgleichs im Developer Portal unter **Progress Save** das Data Module auswählen. In der lokalen Umgebung kann es selbst ohne diese Auswahl funktionieren. Der Abgleich gilt erst nach erfolgreicher Vorschau mit Testkonten als geprüft. [Data Module](https://docs.crazygames.com/sdk/data/) und [User Module](https://docs.crazygames.com/sdk/user/) beschreiben das Vorladen und den Kontowechsel. Für die volle Integration fordert CrazyGames die durchgängige Nutzung der gewählten Speicherlösung für Gäste und angemeldete Personen. Der lokale Modus mit freiwilligem Abgleich deckt das nur teilweise ab.

Erst mit Freigabe im Startfenster oder unter **Race Hub → Einstellungen → Speicheroptionen → Spielstand mit CrazyGames abgleichen** und nach `await SDK.init()` samt eindeutiger Nutzerantwort liest der Adapter das vorgeladene Dokument synchron über `SDK.data.getItem`. Eine Zeitüberschreitung der Nutzerabfrage gibt keine SDK-Schreibrechte. Änderungen werden lokal sofort übernommen, für das SDK eine Sekunde gesammelt und bei `online`, verborgenem Dokument und `pagehide` erneut abgeglichen. Bei vorübergehenden SDK-Fehlern folgt nach drei Sekunden ein weiterer Versuch mit dem aktuellen Spielstand. Kontowechsel und Widerruf stoppen ausstehende Versuche. Für unlesbare Datenformate und erschöpfte Quoten läuft kein Wiederholungstimer. Vor `setItem` liest der Client den Stand nochmals. Er kontrolliert danach den SDK-Speicher. Die Sicherung auf dem Server kann das SDK um eine bis 30 Sekunden verzögern. Das lokale Zurücklesen bestätigt nur die Übergabe an das SDK.

**Identität und Grenzen**

- Unter `/` gibt es keinen SDK-Zugriff. Im Portal speichert das SDK Gastdaten lokal. Bei einer Anmeldung wählt es das Kontodokument oder übernimmt die Gastdaten in ein leeres Konto. Dafür bleibt `buildrace.v1.guest` im vom SDK gewählten Bereich lesbar. Ein vorhandenes Kontodokument unter `buildrace.v1.account` geht vor. Der Login übernimmt keine Freigabe. Beim Wechsel verfällt der ausstehende Schreibauftrag des vorigen Fahrers.
- Liefert das SDK eine `userId`, trennt diese die bisherigen lokalen Kontobereiche und SDK-Schlüssel. Ohne ID bestimmt das SDK den Kontobereich. Dessen Dokument enthält einen zufälligen Schlüssel für den lokalen Cache. Ein Anzeigename wählt niemals einen Spielstand. Ohne ID und ohne freigegebenes, lesbares SDK-Dokument bleibt dieses Konto im Arbeitsspeicher. Für die Startfragen kann eine lokale SDK-Kennung die Antworten zuordnen. Bei einem reinen Anzeigenamen merkt sich das Spiel nur, welche Fragen bereits beantwortet wurden. Freigaben enden dann mit der Sitzung. Ohne SDK startet der Gastmodus.
- Version 1 plant 900 KiB einschliesslich Schlüssel, JSON-Escapes und eines neben dem älteren Kontodokument vorhandenen Gasteintrags ein. Die Dokumentation nennt maximal 1 MB insgesamt und eine verzögerte Speicherung von gewöhnlich einer, teils bis zu 30 Sekunden. Weitere Schlüssel können den verfügbaren Platz reduzieren. Bei fehlgeschlagener Leseoperation oder unbekanntem Schema erfolgt kein blindes Überschreiben. Bei Fehlern wie `dataModuleDisabled` und `dataLimitExcedeed` bleibt der lokale Stand verfügbar, sofern der Browser ihn speichern konnte.
- Nur ausdrücklich ausgewählte Felder gelangen ins Dokument. Ausgeschlossen sind die beiden Speicherfreigaben, Veröffentlichungsfreigabe, Aufnahmemerkmal, `br.guest`, Raumtickets, Anmeldedaten, Diagnosewerte, erzwungene Plattformschalter und Serverantworten. Die öffentliche Rangliste hat eine eigene serverseitige Prüfung.

| Daten | Verhalten |
| --- | --- |
| Öffentlicher Fahrername, Auto, Farbe, Einstellungen samt Sprachwahl, Rennoptionen | Pro Gruppe gilt der neuere Änderungszeitpunkt. Die Geräteuhren beeinflussen die Reihenfolge. |
| Bestzeiten | Nur Zeiten mit identischem Layout und identischer Physik konkurrieren. Frühere Fahrten mit Fahrzeugkontakt zählen weiter für den Streckenfortschritt und liefern keine Bestzeiten oder Ghosts. Die schnellere Zeit behält ihre Zwischenzeiten. Eine langsamere Ghost-Spur wird ihr nie zugeordnet. |
| Cup und Best of Three | Auf Serienstrecken werden Reihenfolge, offene Runde und Punktestand übernommen. Ein lokaler Rennstand hat Vorrang. Exakte Position, Serien mit eigenen Strecken und Replay bleiben lokal. Über 1 MiB Aufzeichnung wird nur der Rennstand mit Zwischenzeiten gesichert. |
| Bibliothek | 320 KiB für Streckendaten im SDK-Dokument. Weitere Strecken bleiben lokal. Bei abweichenden Bearbeitungen bleiben beide Fassungen als Original und Konfliktkopie erhalten. Erkennt der Editor eine inzwischen geänderte Vorlage, bietet er das Speichern als Kopie an. Das SDK bietet keine atomare Sperre zwischen Geräten. Gleichzeitig offline erstellte Änderungen können erst nach erneutem Laden und Abgleich beider lokalen Stände erkannt werden. |
| Nur lokal | Schnellstartkurs, erster Portalbesuch, gelernte Steuerung, ein Entwurf mit Editoransicht, Werkzeugfavoriten, Vorschauen bis 128 KiB pro Strecke, maximal zwölf persönliche Ghost-Spuren mit je 3601 Posen. Bei Platzmangel entfallen zuerst Vorschauen und dann die ältesten Spuren. Bei gesperrtem Speicher bleiben Änderungen im Tab nutzbar. |

**Simulierter Nachweis**

1. `node --test tests/data-sync.test.js tests/platform.test.js tests/progress.test.js` prüft zwei Geräte, Gast, zwei Konten, Anmeldung ohne ID, spätes Lesen, unterbrochene Schreibzugriffe, Offline-Konflikt, Serienstand, Quoten, defekte Daten und die Auswahl der übertragenen Felder.
2. Nach `npm run build` und `npm start` mit Python, Playwright und Chromium `python3 tests/browser/crazygames_data.py` starten. Der Test prüft das modale Startfenster auf der Website und im Portal. Er prüft **Alle akzeptieren** und **Accept all**, den einzelnen Spielstandabgleich, das getrennte Teilen, Schliessen vor und nach der ersten Antwort, Ablehnen, Ändern im Hub und das Laden eines Spielstands. `crazygames_launch.py` prüft die Erreichbarkeit der Knöpfe bei unterschiedlichen Bildschirmgrössen und den Rückweg aus dem Datenschutz. Er prüft auch die automatische Rückkehr zum Hub nach übersprungenem Training ohne Freigabe der Bedienhilfen, das dauerhafte Abschalten und ein gesperrtes Vorschaubild beim Speichern im Editor. Er fährt im Frame eine kurze Strecke, schliesst Chromium nach einem fehlgeschlagenen Speichervorgang, öffnet dasselbe Browserprofil erneut und übergibt nur das simulierte SDK-Dokument an einen zweiten Browser. Trotz gesperrtem Browser- und Sitzungsspeicher zeigt dieser den gewählten Fahrernamen und die gefahrene Zeit in der gespeicherten Sprache. Anschliessend prüft der Test Kontowechsel, Gast, Import und den kopierbaren JSON-Export im Sandbox-Frame ohne Downloadrecht.
3. `BR_URL=http://127.0.0.1:3000 CHROMIUM_PATH=/usr/bin/chromium python3 tests/browser/editor_touch.py` prüft reguläre Downloads, Entwurf nach Reload und Touch-Bedienung. Bei Bedarf den Chromium-Pfad anpassen. `python3 tests/browser/game_entry.py` prüft zusätzlich Einladungen bei blockiertem Sitzungsspeicher.

**Echter SDK-Nachweis noch offen**

In einer freigegebenen CrazyGames-Version mit eingeschaltetem Data Module in Browser A anmelden, den Abgleich im Spiel erlauben und auf einer Serienstrecke eine neue persönliche Zeit fahren und Zwischenzeiten sowie Fahrzeugwahl festhalten. Die Sicherungsfrist abwarten. In einem unabhängigen, frischen Browser B mit demselben Testkonto das Spiel starten. Vor der Freigabe auf ausbleibende Data-Aufrufe des Spiels prüfen, dann dort den Abgleich erlauben. Die persönliche Zeit im Streckendialog, Sektoren im Rennen und das Fahrzeug vergleichen. Mit Gast und einem zweiten Konto die Trennung kontrollieren. Version, Browser, Strecke, Wertung, Zeit und Ergebnis ohne Kontodaten protokollieren. Eine QA-Simulation oder ein Treffer in der öffentlichen Rangliste genügt dafür nicht.

## Portal und Wiederherstellung

Der Browserjob führt nach den Einstiegstests auch `python -u tests/browser/portal.py` aus. Lokal braucht der Test die fertigen Dateien in `dist/` und `build/`, Docker Compose v2, Node 24 ab 24.13 oder Node 26, OpenSSL, Python mit Playwright und Chromium mit WebGL 2.

```sh
npm run build
node --test tests/game-entry.test.js tests/net-recovery.test.js
python3 -u tests/browser/portal.py
```

Der Test ignoriert `BR_URL` und die lokale `.env`. Er erstellt zufällig benannte Compose-Projekte mit eigenen SQLite- und Caddy-Volumes, veröffentlicht nur lokale Ports und entfernt die Testprojekte nach dem Lauf. Die Test-Elternseite läuft auf `127.0.0.1`, das Spiel hinter Caddy auf `localhost`. Nur die isolierten Browserkontexte akzeptieren die lokalen Testzertifikate ohne Vertrauensinstallation. Node und Python prüfen die HTTPS-Antworten des Spiels mit Caddys Test-CA.

- Die HTTP-Prüfung kontrolliert die endgültigen Header an beiden Spieleinstiegen, `/health` und den Schutz von `/metrics`. Chromium prüft getrennt einen fremden Ursprung, eine gesperrte äussere Seite mit erlaubtem Zwischenframe und den Einbettungsschutz von `/`.
- Mit leerem Cache lädt Chromium `/`, `/crazygames` und `/crazygames/`. Es öffnet alle acht Briefings, Garage und Editor und beschleunigt im Rennen auf mindestens 10 km/h. Im Portal prüft der Test ein bereits vorhandenes `CrazyGames.SDK` ohne weiteren Abruf und den Gastmodus bei einem von Playwright blockierten SDK-Download. Das echte SDK und die Kontofreigabe bleiben separat zu prüfen.
- Zwei Browserprofile öffnen über eine Einladung dieselbe Lobby. Ein erzwungener Caddy-Reload trennt die WSS-Verbindungen. Nach der Wiederverbindung müssen beide ursprünglichen Plätze und der Nachrichtenaustausch funktionieren. Die Elternadresse und fremde Ziele aus Einladungsparametern dürfen keine Backend-Anfragen erhalten.
- Ein Gast veröffentlicht eine Testgerade im Editor. Der andere bewertet sie und fährt bis ins Ziel. Der Server prüft die Eingaben und liefert Zeit, Zwischenzeit und Replay. Das erste Profil öffnet die Aufzeichnung. Die Abnahme vergleicht die vollständigen API-Ergebnisse einschliesslich persönlicher Wertung vor dem Stoppen, nach dem Neustart und nach einem Restore in ein frisches Volume.

Für die öffentliche Kontrolle nach dem Deployment die [HTTPS-Prüfung und Portalvorschau](DEPLOYMENT.md#einbettung-unter-crazygames) verwenden. Keine echten Gastschlüssel oder Raumtickets in Testprotokolle übernehmen.

## Streckenwelten

`node --test tests/courses.test.js tests/course-worlds.test.js` prüft alle acht Strecken, die Liefergasse, freie Fahrbahnen, Grafikstufen, die Wiedergabe bewegter Kulissen und das Freigeben der Grafikressourcen. Auch eine unveränderte Kopie im Editor verwendet die bisherige Umgebung. Die [21 Bildpaare](docs/streckenwelten/README.md) und das [Messprotokoll](docs/streckenwelten/MESSUNGEN.md) enthalten die Kamera- und Wetterbedingungen sowie die Befehle für die Wiederholung.

## Tempo und Rennhighlights

`node --test tests/race-effects.test.js` prüft das Streifen gedrehter Leitplanken und Brücken, den Unterschied zwischen normaler Kurvenfahrt und Drift, das Ein- und Ausfedern und die Speichergrenzen der Partikel und Ausschnitte. Bei einem Respawn oder einer Lücke in den Netzwerkdaten darf die Wiederholung keine Fahrt zwischen den beiden Positionen erfinden.

Für die folgenden Tests zuerst `npm run dev` starten. Die Skripte verwenden Python Playwright und Chromium. Mit `BASE_URL` kann ein anderer Vite-Server angegeben werden.

- `python3 tests/browser/speed.py` prüft die Kamerafahrt und beide Sichtfelder, vergleicht WebGL-Pixel mit und ohne Tempolinien, Funken und Rauch und kontrolliert Federweg, Regen, Tunnel, reduzierte Bewegung und Respawn. Mit `BR_CAPTURE_DIR` lassen sich die Testbilder speichern.
- `python3 tests/browser/xr_audio.py` misst den Fahrtwind auf beiden Kanälen ohne Rollgeräusch und vergleicht zwei Geschwindigkeiten sowie die Dämpfung im Tunnel.
- `python3 tests/browser/ghost_competition.py` fährt ein Zeitfahren und ein Einzelrennen. Der Test beendet die erste Wiederholung mit Esc, prüft Zeit und gespeicherten Ghost und lässt die zweite Wiederholung bis zum Ergebnisfenster laufen.
- `python3 tests/browser/online_ghost.py` startet mit zwei Gästen die Revanche während der Wiedergabe und unterbricht im nächsten Rennen die Verbindung. Beide Ghost-Tests benötigen einen frisch gestarteten Vite-Server, damit der Test und das Spiel dieselbe Renderer-Version importieren.

## Race Hub und Bedienung

Die folgenden Tests verwenden Python Playwright mit Chromium und einen laufenden Produktionsserver. `BR_URL` überschreibt `http://127.0.0.1:3000`. Die lokale Hostseite verwendet den erlaubten Ursprung des Spiels. Den Test mit fremdem Ursprung übernimmt `portal.py`.

- `python3 tests/browser/navigation.py` prüft die Streckenwahl, Raumcodefehler, Esc im Ersatzvollbild, Suche und Filter, einen unfertigen JSON-Import, Sprachwechsel, Tastenwechsel, die [aufklappbare Steuerungshilfe](docs/navigation/steuerung.webp) und die Rückkehr aus Editordialogen. Danach startet der Test das gewählte Rennen aus der Garage. In neun Größen auf Handy und Tablet vergleicht er die Positionen von Anzeigen und Touchzielen bei 150 % Touchgröße und prüft die Erreichbarkeit der Tasten. Auch ohne Beschriftung braucht das Zurücksetzen mindestens 48 × 48 CSS-Pixel.
- `python3 tests/browser/hub_layout.py` prüft Namenswahl, Tastaturbedienung, Navigation und Dialoge. Auf `/` und im kleineren `/crazygames`-Frame prüft es vor dem Start die Lage und je neun Trefferpunkte der Start- und Bautaste. Der Test verwendet deutsche und englische Beschriftungen, nachgeladene Schriften, einen langen Streckennamen und grössere Schrift.
- `python3 tests/browser/mobile_landscape.py` prüft die Freigaben des Frames, die Bedienelemente während der Fahrt, die Drehung mit gedrücktem Gas, die Rückkehr aus der Pause, den Editor mit Testfahrt und einen Zieleinlauf mit Neustart. Die Bildschirmtastatur wird durch Verkleinern und Verschieben von `visualViewport` simuliert, WebXR durch eine simulierte Sitzungsanfrage. Die Geräteabnahme auf iPhone und Android bleibt Teil von #69.

Die Querformatmatrix umfasst 568 × 320, 640 × 320, 640 × 360, 667 × 330, 740 × 360, 800 × 450, 844 × 390, 907 × 510, 915 × 412 und 1024 × 576 CSS-Pixel.

### Bildschirmvergleich der Navigation

Die Aufnahmen zeigen den lokalen Chromium-Test mit simuliertem Touch. Die erste Spalte verlinkt den Ausgangsstand `d13b5ed`. Für die [Streckensuche](docs/navigation/bibliothek-nachher.webp) ist die Serie nach „Küsteninsel“ gefiltert.

| Vorher | Nachher | Prüfung |
| --- | --- | --- |
| [Race Hub](docs/navigation/hub-vorher.webp) | [Race Hub](docs/navigation/hub-nachher.webp) | Bei 390 × 844 stehen Bauen und Lobby nebeneinander unter der Starttaste. |
| [Rennen](docs/navigation/rennen-vorher.webp) | [Starttipp](docs/navigation/fahrtipp.webp) und [nach dem Ausblenden](docs/navigation/rennen-nachher.webp) | Bei 320 × 568 nach dem Start stehen bleiben. Der Tipp verschwindet von selbst. Die Strecke, der Tacho und die Fahrknöpfe bleiben sichtbar. |
| [Editor](docs/navigation/editor-vorher.webp) | [Editor](docs/navigation/editor-nachher.webp) | Bei 960 × 600 eine Testfahrt mit leerem Baufeld starten. Der Hinweis auf fehlende Tore erscheint einmal. |

## Grafik, Wetter und Ton

- `npm test` prüft unter anderem die Wetterübergänge, das Abtrocknen der Fahrbahn, den Regenschutz in Tunneln und die Tonhöhen der fünf Motoren.
- `python3 tests/browser/weather.py` läuft bei aktivem `npm run dev`. Chromium wechselt im Rennmenü die Grafikstufe und prüft die gespeicherte Auswahl. Im anschliessenden Vergleich fahren zwei Autos mit denselben Eingaben ins Ziel. Nur eines wird bei Regen und wechselnden Grafikstufen gezeichnet. Der Test vergleicht den gesamten Fahrzeugzustand nach jedem Simulationsschritt einschliesslich der Zielzeit. Er prüft auch die Freigabe der Spiegelungen, Schatten und Nachbearbeitung auf der Stufe Niedrig.
- `python3 tests/browser/xr_audio.py` misst im Browser die beiden Tonkanäle bei Regen, im Tunnel und auf trockener und nasser Fahrbahn. Der Test prüft auch Stummschaltung und räumliche Motorgeräusche.
- `python3 tests/browser/unified_leaderboard.py` prüft nach `npm run build` historische und neue Bestzeiten, Replay, Sektoren und die Ghost-Herausforderung.

Die Browserprüfungen für dieses Update liefen mit Python Playwright und Chromium 156 unter Linux. Die Grafiktests verwendeten Software-WebGL 2. Die Bildrate auf einer physischen Grafikkarte und die Darstellung in einer echten VR-Brille wurden nicht gemessen.

## Community-Strecken

`npm test` prüft die Veröffentlichungsgrenzen, Wiederholungen, Like-Wechsel, die Sortierung über mehrere Katalogseiten und die Zuordnung bestätigter Bestzeiten. Zwei WebSocket-Gäste prüfen die öffentliche Lobbyliste, Streckenwünsche und die Streckenwahl durch den Host.

`BR_URL=http://127.0.0.1:3000 python3 tests/browser/community.py` läuft gegen einen gebauten Testserver mit eigener Datenbank. Zwei getrennte Chromium-Profile veröffentlichen aus Editor und Bibliothek, wechseln den Hintergrund, bewerten die Strecke, fahren eine bestätigte Zeit und starten ein gemeinsames Rennen auf der vorgeschlagenen Strecke.

## Streckenkatalog und Bestzeiten

`npm test` fährt alle acht Strecken und die Abkürzung auf Neon Switchback von allen acht Startplätzen. Der Ranglistentest hinterlegt für jede der sieben bisherigen Strecken eine Bestzeit unter dem vor Skyport Rush verwendeten Layoutschlüssel. Nach dem Öffnen derselben Testdatenbank ruft er die persönliche Bestzeit über die Streckenkennung ab.

`python3 tests/browser/hub.py` prüft am gebauten Server alle acht Strecken in Hub, Editorvorlagen, Zeitfahren, Lobby und Rangliste. Anschliessend starten zwei Browser gemeinsam auf Midnight Express.

## Skyport Rush

Mit `node scripts/course-network-acceptance.js skyport-rush` fuhren acht WebSocket-Clients in 142,056 bis 142,348 Sekunden ins Ziel. Alle acht überquerten die Schanze, passierten alle vier Checkpoints ohne Respawn und konnten ihre persönliche Zeit aus der Serverrangliste abrufen.

Bei laufendem Vite-Server erzeugt `python3 tests/browser/course_worlds.py /tmp/skyport skyport-rush` sechs Ansichten. Ein zweiter Lauf mit `python3 tests/browser/course_worlds.py /tmp/skyport-check skyport-rush --compare /tmp/skyport` prüft die Kamerapositionen und die freie Sicht zum Auto für beide Verfolgerkameras.

## Caldera Rift

`npm test` prüft den Einzelkurs, die fortsetzbaren Serien, die Fahrt von allen acht Startplätzen sowie die Verifikation einer aufgezeichneten Fahrt samt Zwischenzeiten und Replay. Chromium 156 fuhr die Strecke in 164,299 s. Der gebaute Node-Server bestätigte beim Nachfahren der Eingaben dieselbe Zeit auf die Millisekunde. Im Netzwerktest erreichten acht getrennte WebSocket-Fahrer alle vier Checkpoints und das Ziel ohne Respawn. Jeder Fahrer konnte seine gewertete Zeit über `/api/leaderboard?course=caldera-rift` abrufen.

Der Netzwerktest läuft mit `node scripts/course-network-acceptance.js caldera-rift`.

## Version 2.7.1 · Dauerhafte Streckenbestzeiten

Der vollständige Lauf mit Node 24.22.1 bestand alle 136 Tests. Die Tests lesen frühere SQLite-Daten zusammen mit aktuellen Fahrten. Sie prüfen je Gast die schnellste Zeit, Ranggleichheit an Platz 50, den persönlichen Rang ausserhalb der ersten 50 und die Zuordnung von Replay und Sektoren genau zu dieser Fahrt. GET, POST und die Antwort nach einer neuen verifizierten Fahrt verwenden dieselbe Wertung.

Der Browsertest `python3 tests/browser/unified_leaderboard.py` startet nach `npm run build` einen eigenen Spielserver auf Loopback mit temporärer Datenbank. Die Testdaten enthalten eine historische Zeit ohne Replay (4,050 s) und eine als historisch markierte Fahrspur (4,550 s). Derselbe Gast reicht einen langsameren aktuellen Lauf ein. Ein weiterer Gast fährt 5,550 s. Chromium 156 unter Linux mit emulierter Touchbedienung zeigte die drei Fahrer in dieser Reihenfolge, die persönlichen Sektorabstände und eine spielbare Herausforderung gegen die ältere Aufzeichnung. Für diese Änderung wurden keine physischen Endgeräte geprüft.

Eine lokale Messung mit SQLite, Node 24.22.1 und Intel Xeon Platinum 8573C verwendete 10.000 synthetische Gäste mit je fünf Zeiten auf derselben Strecke sowie zusätzlichen Daten aus zwei anderen Wertungen. Bei jeweils 20 Abfragen mit aufgewärmtem Cache lagen die Mediane je nach Gast zwischen 7,9 und 10,2 ms, die 95. Perzentile zwischen 9,7 und 12,1 ms. Die Messung erfasst die Datenbankabfrage im Serverprozess.

## Version 2.7 · Rangliste, Sektoren und Ghosts

- **Node 24.22.1 unter Debian Linux.** Der vollständige Lauf mit `npm test` bestand alle 134 Tests. Geprüft sind unter anderem acht verbundene Fahrer, Checkpoint-Zeiten nach Respawn und Neustart, getrennte Kontaktwertungen, begrenzte Aufzeichnungen und die Beibehaltung der persönlichen Ranglistenzeit nach einem langsameren Lauf. TypeScript-Prüfung und Produktionsbuild bestanden. Bei einem früheren Testlauf unter paralleler Build- und Browserlast verfehlte der zeitabhängige Handtracking-Netzwerktest sein Ausrollfenster. Der vollständige Wiederholungslauf bestand.
- **SQLite-Update.** Eine Datenbank mit dem Schema von 2.6.1 wurde mit dem neuen Server geöffnet. Rang, persönliche Zuordnung, Zeit und frühere Regelversion blieben abrufbar. Ein gleich schneller Lauf konnte ein fehlendes Replay ergänzen, ein schnellerer ersetzte nur die zugehörige Bestfahrt. Ein Browser prüfte den Wechsel zwischen Archiv und aktiver Rangliste.
- **Chromium 156.0.8078.79 unter Linux, Loopback, Software-WebGL 2.** Zwei getrennte Browserprofile wählten Namen und fuhren eine eigene Strecke ins Ziel. Das zweite Profil sah die erste Fahrt als 3D-Replay, bediente Wiedergabe und Zeitleiste, startete eine Ghost-Herausforderung und verglich beide Sektoren nach dem Ziel. Weitere Durchläufe prüften Einladungslink, Offline-Zeitfahren und die Rangliste bei 360 bis 1440 CSS-Pixeln Breite.
- **Linux-WebKit 26.5.** Namensabfrage, Rückkehr mit bestehendem Gastprofil und Einladungslink funktionierten bei Touch-Emulation in 1194 × 834, 360 × 520 und 667 × 330 CSS-Pixeln. Auf allen sechs Serienkursen stimmten die in WebKit gefahrenen Zeiten mit der Prüfung im Node-Server auf die Millisekunde überein. Für dieses Update standen kein physisches iPad und keine Quest 3 zur Verfügung.

Zum Wiederholen der Browserfahrt den gebauten Server mit eigenem Testdatenverzeichnis starten und in einem zweiten Terminal `BR_URL=http://127.0.0.1:3000 python3 tests/browser/leaderboard.py` ausführen. Für den WebKit-Vergleich `python3 tests/browser/replay_webkit.py` verwenden. Die Browserprüfungen benötigen Python Playwright und die jeweilige Browser-Engine.

## Version 2.6.1 · Fahrtempo auf Gras

Alle 126 Node-Tests, die TypeScript-Prüfung und der Produktionsbuild bestanden mit Node 24.22.1. Eine ebene, 10 m breite Messgerade mit angrenzendem Gras isoliert den Einfluss des Untergrunds. Nach zwei Sekunden Vollgas aus dem Stand ergaben sich 80,90 km/h mit allen Reifen auf Asphalt, 59,84 km/h mit zwei und 25,81 km/h mit vier Reifen auf Gras. Bei voller Auflage auf der Wiese erreichte das Auto 42 km/h. Geprüft wurden beide Fahrbahnränder, schneller Eintritt, Rückfahrt, Sprung über Gras, Schotter, Canyon und ein quantisierter Multiplayer-Zustand mit anschliessender Eingabevorhersage. Der Test ist über `node --test tests/grass.test.js` reproduzierbar.

Auf der Originalstrecke Tidal Viaduct starteten zwei Vergleichsfahrten drei Meter in Fahrtrichtung vor der Mitte des Startteils, eine auf der Strasse, die andere acht Meter links daneben. Nach zwei Sekunden lagen 80,42 bzw. 30,05 km/h an. Bei einer Ausfahrt mit 115,87 km/h ergaben sich nach 0,5 Sekunden 53,26 km/h und nach einer Sekunde 42,00 km/h. Die Rückkehr auf die Fahrbahn gelang auf Palm Sprint und Tidal Viaduct ohne Respawn. Die 60-Hz-Simulationen lieferten in Chromium 156.0.8078.79, Linux-WebKit 26.5 und Node 24.22.1 auf 0,001 km/h übereinstimmende Werte. Ein reales iPad und ein Quest-Headset wurden für diese Balanceänderung nicht geprüft.

In einem privaten Raum auf Tidal Viaduct empfingen zwei getrennte WebSocket-Gäste über Loopback 101 identische Fahrzeugzustände. Am ersten vollständig auf Gras erfassten Zustand betrug das Tempo 85,48 km/h. Eine halbe Sekunde später lagen 42,00 km/h an, in den folgenden 32 Zuständen hielt der Wagen dieses Tempo unter Vollgas.

## Version 2.6 · Kuppen, Hangfahrt, Neustart und Gast-Rangliste

Alle 119 Node-Tests, die TypeScript-Prüfung und der Produktionsbuild bestanden mit Node 24.22.1 auf Linux x86_64. Die gemeinsame Physik lief mit 60 Hz. Die Kuppenprüfungen decken Anstieg → Ebene, Ebene → Gefälle und Anstieg → Gefälle auf gewöhnlichen Fahrbahnteilen ab, einschliesslich gedrehter und in Gegenrichtung befahrener Teile. Bei 24 m/s Anfahrt auf einen 25-%-Neigungswechsel blieben am Übergang in die Ebene und am Übergang ins Gefälle jeweils für 0,35 s alle vier Reifen frei. Bei 8 m/s bestand durchgehend Bodenkontakt. Ebene Fahrbahnnähte, fortgesetzte gleichmässige Steigungen, Landungen und die Wiedergabe quantisierter Netzwerkzustände sind Teil der Tests.

Auf Summit Run legte der Geländetest mehr als 25 m hangabwärts zurück. Auf Palm Sprint kehrte das Auto mit Gas auf die Fahrbahn zurück und wurde anschliessend nicht geborgen. Der Leitplankentest prüft schräge Stösse, Streifen an Teilnähten, offene Enden, Über- und Unterfahrt und einen seitlichen Schub durch ein zweites Auto. In Chromium 156.0.8078.79 mit Software-WebGL wurden für jedes der fünf gerenderten Fahrzeuge sechs Posen auf demselben Hang geprüft. Auch in Dachlage ragte die sichtbare Karosserie in diesen Stichproben nicht in den Hang. Die animierte Aufnahme zeigt eine separate Anfahrt bei rund 110 km/h an einer Testgeraden mit anschliessendem Gefälle. [Aufnahme](docs/Gefaelle-Sprung.webp)

### Zwei echte Netzwerkrennen mit jeweils acht automatisierten Fahrern

| Strecke | Checkpoints | Zielzeiten | Respawns | Kuppen mit vier freien Reifen bei allen acht Fahrern |
| --- | --- | --- | ---: | --- |
| Palm Sprint, 1,83 km | 32 von 32 | 89,713–90,005 s | 0 | Alle drei Übergänge aus der Ebene ins Gefälle. Höchster Abstand des tiefsten Reifens je nach Fahrer und Kante 22,5–30,1 cm. |
| Summit Run, 2,41 km | 32 von 32 | 118,658–119,009 s | 0 | Beide geprüften Übergänge vom Anstieg in die Ebene. Gemessener Abstand 36,4–42,9 cm. |

Die Prüffahrer sendeten über acht getrennte WebSockets auf Loopback. Die Streckenrangliste enthielt alle acht Zeiten je Rennen. Auf einem geteilten System mit Intel Xeon Platinum 8573C verbrauchten Server und Fahrer zusammen 5,42 % eines CPU-Kerns auf Summit Run und 6,33 % auf Palm Sprint. Bei 20 Zustandsupdates/s betrug die ausgehende Nutzlast für den ganzen Raum 227,58 bzw. 226,53 kB/s. Der Scheduler liess bei Summit Run keinen, bei Palm Sprint zwei Takte aus. Dies sind Messungen einzelner Läufe ohne öffentliche Internetstrecke.

### Browser, Neustarts und Rangliste

- Zwei getrennte Chromium-Profile prüften Gastnamen, öffentlichen Eintrag und persönliche Zuordnung auf einer importierten Strecke. Der Fahrer setzte vor dem ersten Checkpoint zurück, anschliessend am Checkpoint und dann per Doppeldruck bis zum Start. Nach dem Zieleinlauf sah auch das andere Profil den Eintrag. Die Rangliste und Kopfzeile wurden bei 360, 740, 840 und 1194 CSS-Pixeln Breite geprüft.
- Die Linux-WebKit-Engine 26.5 startete den gebauten WebGL-2-Client mit simuliertem Touch-Display. Gas, Bremse und Handbremse reagierten auf Antippen und Loslassen, ebenso die Lenkung in beide Richtungen. Fahrersicht, Rennmenü und die Erreichbarkeit der sichtbaren Schaltflächen wurden in Hoch- und Querformat geprüft.
- In einem zweiten Browserlauf blieb die lokale Bestfahrt bei zunächst gescheiterter Einlieferung verfügbar. Die Wiederholung im Ergebnisfenster lieferte nach Serverprüfung den Rang. Im anschliessenden regulären Einzelrennen war der Ghost standardmässig sichtbar und liess sich über die Einstellungen aus- und wieder einblenden.
- Zwei Chromium-Gäste erreichten in einem eigenen Online-Ghost-Test das Ziel und starteten eine Revanche. Die vollständige Aufnahme enthielt die letzte Zielpose. Nach einer künstlich ausgelösten Unterbrechung mit Wiederbeitritt erhielt die schnellere Ankunft ihren Rang. Die lückenhafte Folge von Fahrzeugpositionen überschrieb den vollständigen Ghost auf dem Gerät nicht.
- Linux-WebKit 26.5 fuhr die sechs Serienkurse mit analogen, quantisierten Steuerwerten. Die aus den Eingaben vom Node-Worker errechneten Zeiten stimmten auf die Millisekunde überein. Die gemessenen Zeiten reichten von 89,407 s auf Palm Sprint bis 118,386 s auf Summit Run.
- In Chromium mit IWER 2.8.0 und emulierter Quest 3 absolvierten zwei Gäste Fahrten gegen den echten Server. Handtracking und Touch-Plus-Controller benutzten nach einem Checkpoint im räumlichen Menü den Neustart. Der Server bestätigte Checkpoint null und eine neue persönliche Uhr, während der andere Teilnehmer seine Zeit behielt.
- Ein isolierter Compose-Start mit Docker 29.9.2, Compose 2.40.3 und Caddys lokaler CA prüfte HTTPS und WSS auf Loopback. Zwei Online-Ankünfte (4,583 s und 4,600 s) sowie ein separat eingelieferter Sololauf (4,550 s) behielten nach dem Neustart ihre Reihenfolge, Zeiten und Gastzuordnung. SQLite meldete Schema 2 und bestand `quick_check`.

Physisches iPad Pro, Meta Quest 3, Safari auf macOS, eine öffentliche Domain mit ACME sowie Fahrgefühl und Bildrate auf einem realen Headset wurden in dieser Abnahme nicht geprüft. Die älteren Abnahmestände sind unten mit Versionsnummer aufgeführt.

Nach `npm ci` laufen die Node-Regressionen mit `npm test`. Mit lokalem Produktionsserver und Python Playwright lässt sich der Browserablauf über `BR_URL=http://localhost:3000 python tests/browser/leaderboard.py` wiederholen. `python tests/browser/replay_webkit.py` startet für den WebKit-Vergleich einen eigenen temporären Server. Die historischen Achtfahrer-Messungen stammen von Palm Sprint und Summit Run in Version 2.6. Für die Geometrieprüfung im echten Renderer verwendet `tests/browser/hillside.py` den Vite-Entwicklungsserver.

## Version 2.5 · Fahren mit Händen und Touch Plus

Alle 98 automatisierten Node-Tests, die TypeScript-Prüfung und der Produktionsbuild bestanden unter Node 24.22.1. Im isolierten Docker-Compose-Test mit Caddy erreichten zwei Teilnehmer über HTTPS und WSS das Ziel. Ergebnis und Gastzuordnung waren nach dem Neustart in SQLite erhalten.

**Fahren trotz Verdeckung.** Ein Prüffahrer speiste modellierte Handgelenk- und Fingerbewegungen in dieselbe Eingabesteuerung wie das Spiel ein. Bei 30, 72 und 90 Handproben pro Sekunde durchfuhr er alle sechs Serienkurse in der regulären 60-Hz-Fahrphysik. Alle 18 Fahrten führten durch insgesamt 72 Pflicht-Checkpoints und ohne Respawn ins Ziel. Jede Fahrt enthielt sieben bis neun Unterbrechungen von jeweils 80 ms sowie einen Handverlust von 520 ms. Nach dem längeren Verlust beschleunigte das Auto erst wieder, nachdem der Fahrer beide Hände geöffnet und erneut Gas gegeben hatte.

Mitten in einer Kurve fehlte die rechte Zeigefingerspitze für 420 ms. Der Lenkeinschlag aus beiden Handgelenken und die Bremse der Gegenhand blieben wirksam, das Gas ging zurück. Zusätzlich fehlten beide Mittelfingerspitzen für 400 ms. Die Kameraabdeckung, das Licht und die Trackingrate eines realen Headsets waren kein Teil dieser Simulation.

**Gestenerkennung.** Metas mitgelieferte Handformen aus IWER 2.8.0 wurden mit drei Handgrössen getestet (85 %, 100 %, 110 %). Das Zusammenführen von Daumen und Zeigefinger gab Gas oder bremste. Der linke Mittelfinger öffnete das Menü ohne Bremsimpuls, der rechte betätigte die Handbremse ohne Gas. Eine Faust, ein lockerer Griff und ein Dreifingergriff liessen die Pedale in Ruhe. Separate Tests prüfen kurzzeitig geschätzte oder ganz fehlende Positionen, den Wechsel der Eingabequelle und die Freigabe nach dem Öffnen der Hand.

**Gemeinsame Rennen.** In einem lokalen Rennen traten ein Fahrer mit simulierten Händen und ein Fahrer mit simulierten Touch-Plus-Controllern über zwei echte WebSocket-Verbindungen an. Jeder passierte den Pflicht-Checkpoint und das Ziel. Beide erhielten dieselben Zeiten und Punkte. Die Hand- und Fingerpositionen verblieben im Client.

Die Browserabnahme benutzte den gebauten Client, einen laufenden Spielserver und zwei Browserkontexte. IWER lieferte zwei `XRHand`-Quellen mit je 25 Gelenken über die normale WebXR-Schnittstelle. Gas und Lenkeinschlag des Handfahrers waren beim zweiten Browser im Serverzustand sichtbar. Ein fehlendes Fingerspitzensignal mit 105,3 ms zwischen gültigen Posen unterbrach die Weiterfahrt nur kurz. Ein längerer Handgelenkverlust schaltete die Fahrbefehle auf neutral. Der durchgehend gehaltene Gasgriff blieb nach Wiedererfassung gesperrt. Menü-Respawn, Sitzzentrierung und der Wechsel von freien Händen zu Touch Plus und zurück gelangen im selben Rennen. Beide Verbindungen blieben offen.

**Cockpit.** Chromium 156.0.8078.79 unter Linux testete die Pedalbalken, Gestenerklärungen, Menüauswahl und Rückkehr zur Controllerbelegung. Der Test prüft beide Sprachen auf abgeschnittene Tipps. Instrumente, Karte, Signaltafel und Menü waren in 360 geprüften Sichtlinien frei. Das sind je neun Messpunkte in vier Anzeigen aus beiden Augenpositionen bei fünf Fahrzeugmodellen. Die Messung verwendet die Sitzposition aus dem Spiel und simuliert ein Headset mit 64 mm Augenabstand. Ein separater Geometrietest prüft beide animierten Handschuhe, teilweise verdeckte Finger und das Freigeben ihrer Grafikressourcen.

Ein zusätzliches Solo-Best-of-Three auf einer kurzen gespeicherten Strecke begann mit freien Händen. Der Fahrer erreichte zweimal das Ziel. Die Ergebnisanzeige liess sich nach jedem Lauf mit einer neuen Berührung von rechtem Daumen und Zeigefinger bestätigen. Nach dem zweiten Sieg erschienen die Gesamtwertung und anschliessend die Startaufstellung für die nächste Partie in derselben immersiven Sitzung.

In einem eigenen Browserlauf bot das Quest-Profil ausschliesslich Touch-Plus-Controller an. Der finale Build startete die VR-Sitzung, verfolgte Blickdrehung und Kopfbewegung und reagierte auf Gas, Bremse, Sitzzentrierung und Menü. Auch Fokusverlust, Beenden und erneuter Einstieg funktionierten.

Ein eigener Test spielt den Fall nach, dass der Browser ohne Freigabe für Handgelenkdaten weiterhin einen Zeigestrahl und ein virtuelles Gamepad pro Hand meldet. Vier bekannte optische Handprofile erzeugten dabei keine Fahrbefehle. Die gleichzeitig gemeldeten echten Controllerprofile blieben bedienbar.

Der Browserlauf verwendete Chromium 156.0.8078.79 mit ANGLE und Mesa llvmpipe (LLVM 19.1.7). Der Software-Renderer zeichnete ein Stereobild mit 160 × 110 Pixeln. Vorversuche mit SwiftShader und grösseren Bildern führten zu Bildabständen über 450 ms. In diesen Fällen forderte die Steuerung nach der Unterbrechung erneut geöffnete Hände an. Die im Browser beobachteten Zeiten gelten ausschliesslich für die emulierte Prüfung.

Für die Reproduktion zunächst wie im folgenden Abschnitt den Spielserver starten und `IWER_BUNDLE` einrichten. `npm test` führt die Handsteuerungs-, Kurs- und Netzwerkprüfungen aus. Auf dem verwendeten Linux-Prüfsystem liefen die Browserprüfungen mit diesen Einstellungen.

```sh
node tests/browser/quest_hand_poses.mjs
export BR_HAND_GL=gl-egl BR_HAND_WIDTH=160 BR_HAND_HEIGHT=110
python tests/browser/quest_hands.py
python tests/browser/quest_series.py --hands
```

Eine physische Meta Quest 3 stand für diese Abnahme nicht zur Verfügung. Die Zuverlässigkeit der Kameras bei unterschiedlicher Beleuchtung, die gefühlte Latenz, die Bildrate und der Komfort über eine längere Rennserie bleiben auf Hardware zu prüfen.

## Quest 3 und WebXR in Version 2.4

Die VR-Prüfung verwendet Chromium 156.0.8078.79 unter Linux, WebGL 2 über SwiftShader und den getrennt installierten Immersive Web Emulation Runtime (IWER 2.8.0) mit Metas Quest-3-Profil. Kopf- und Controllerbewegungen stammen aus dem Emulator. Das Spiel verwendet seine reguläre WebXR-Einstiegsfunktion, denselben Renderer und dieselbe Fahrsimulation wie im normalen Betrieb. IWER ist ausschliesslich ein Testwerkzeug. Die Produktionsdateien enthalten den Emulator nicht.

Unter Node 24.22.1 bestanden 78 automatisierte Tests, die TypeScript-Prüfung und der Produktionsbuild. Der ausgelieferte Server lief aus dem frisch entpackten Archiv ohne Installation von npm-Paketen. In einer lokalen Compose-Installation mit Caddy erreichten zwei WebSocket-Fahrer über HTTPS und WSS das Ziel. Das Ergebnis und die Gastzuordnung waren nach einem Neustart aus SQLite abrufbar.

Zwei separate Chromium-Prozesse prüften ausserdem den Tabletmodus bei 1194 × 710 CSS-Pixeln und 1,5-fachem Seitenzoom. Gas und Lenkung funktionierten gleichzeitig per Touch, der zweite Fahrer sah die Bewegung. Berührungsabbruch und Fokusverlust lösten die Eingaben. Nach der Rückkehr kam eine neue Bremsung beim Server an. Die gewählte Cockpitkamera blieb nach dem Neuladen eingestellt. Ein separater WebSocket-Test prüfte bei temporärer Überlast den Wiederbeitritt auf denselben Fahrerplatz mit dessen bisherigem Sitzungsticket.

**Cockpit und Steuerung.** Zwei separate an WebGL übergebene Augenansichten wurden vermessen. Ihre Kamerapositionen lagen in der Referenzpose 6,3 cm auseinander. Bei einer vorgegebenen Seitenbewegung von 25 cm und einer Blickdrehung um 24,1° wurden 25,5 cm und 24,1° in den Kameramatrizen gemessen. Ein weiterer Test prüfte je neun Sichtstrahlen auf Instrumente, Karte und Menü von beiden Augen aus. Bei allen fünf Autos waren die 270 untersuchten Sichtlinien frei. Die Zweihandsteuerung wurde mit verschiedenen Anfangswinkeln und Sitzrichtungen, Rechts- und Linkskurven, Überdrehen, Verlust eines Controllers und anschliessendem Wechsel zum Stick geprüft.

**Einstieg und Serie.** Im gebauten Browser-Client wurden eine abgelehnte und erneut bestätigte VR-Freigabe, analoge Beschleunigung und Bremse, X zum Zentrieren sowie B und A für die Pause getestet. Horizont und Vibration liessen sich vom Cockpit aus ändern und wurden im Profil gespeichert. Verlust des Systemfokus pausierte das Einzelrennen. Der Wechsel zur Browseransicht und wieder zurück gelang in derselben Fahrt. Eine zweite Prüfung durchlief alle drei Runden einer Best-of-Three-Serie auf einer gespeicherten Editorstrecke. Ein kurzes Zeitlimit erzeugte drei DNF-Ergebnisse. Rundenergebnisse, Gesamtwertung und Neustart wurden per Controller bestätigt. Die nächste Startaufstellung und das erste Rennen der neuen Serie erschienen in derselben XR-Sitzung.

**Gemeinsames Rennen in VR und am Bildschirm.** Zwei getrennte Chromium-Browserkontexte traten derselben privaten Lobby auf einer importierten Strecke bei. Der Gast wechselte im laufenden Rennen ins Headset, gab analog Gas und lenkte mit dem Stick. Der Host empfing die Bewegung im regulären Serverzustand. Auch der Lenkeinschlag über zwei Griffe wurde als Fahrereingabe übertragen. Als das simulierte Headset den Systemfokus verlor, gingen Gas und Lenkung auf null. Beide Verbindungen blieben bis zur Rückkehr in die Browseransicht offen.

IWER markiert Controllerpositionen grundsätzlich als geschätzt. In diesem Zustand prüfte der Test, dass die Lenkradgeste keinen Ausschlag erzeugt. Für die zweite Probe meldete die Testumgebung bei beiden Griffen räumliches Tracking. Die von IWER berechneten Positionsmatrizen und alle übrigen Eingabedaten blieben erhalten. Diese Probe prüft die Auswertung von Griffbewegungen bis zur verschickten Netzwerkeingabe. Die Trackingqualität der realen Touch-Plus-Controller bleibt auf der Brille zu prüfen.

**Räumlicher Ton.** Chromium berechnete tatsächliche Stereosamples im OfflineAudioContext. Ein Motor rechts vom Fahrer ergab links/rechts Effektivwerte von 0,0226 und 0,0363. Eine Kopfdrehung um 180° vertauschte die Werte. Bei acht Autos waren höchstens drei gegnerische Motoren im räumlichen Mix. Stummschaltung, Trackingverlust, Landungsimpuls und Wiederanlauf wurden getrennt geprüft.

**Grafikbudget.** In einer Vergleichsmessung standen acht Fahrzeuge auf dem Startgitter. Der Blick kam von Platz acht, beide Augen wurden ohne HUD gezählt. Gemeinsame Zeichenaufrufe für gleichartige Bauteile, statische Tunnelwände, Leitplanken und bewegte Reifen senkten die Zahl der Aufrufe pro Stereobild. Auf Palm Sprint wurden an derselben Position 348 vor und 176 nach der Optimierung gemessen, auf Midnight Express 498 bzw. 176. Die Fahrbahn- und Fahrzeugkollisionen laufen weiterhin in der gemeinsamen Simulation.

In einer zweiten Messreihe verwendete der endgültige Renderer das Profil **Ausgewogen**, das Cockpit mit Karte und die regulären Fahrzeugmodelle. Die Tabelle zählt die Zeichenaufrufe für beide Augen zusammen. Für jeden der 18 Messpunkte wurde dieselbe Platzierung innerhalb der jeweiligen Strecke verwendet. Die sieben nahen Gegner standen 7–26 m, die sieben entfernten 70–94 m vom Fahrer weg. Browserfenster im Emulator: 640 × 340 Pixel.

| Strecke | Alleinfahrt | Sieben nahe Gegner | Sieben entfernte Gegner |
| --- | ---: | ---: | ---: |
| Palm Sprint | 88 | 190 | 116 |
| Tidal Viaduct | 78 | 180 | 106 |
| Neon Switchback | 86 | 188 | 114 |
| Midnight Express | 88 | 190 | 116 |
| Redrock Rally | 80 | 182 | 108 |
| Summit Run | 74 | 176 | 102 |

Im nahen Achterfeld reichte der Renderer pro Stereobild je nach Strecke 206.662 bis 251.202 Dreiecke ein. Unter allen getesteten Aufstellungen meldete WebGL 30–52 Geometrien und 12–14 Texturen.

**Geräteabnahme.** Eine physische Meta Quest 3 stand nicht zur Verfügung. Eingabeverzögerung, Tragekomfort, gefühlte Vibrationsstärke und Bildrate im Meta Quest Browser bleiben auf Hardware zu prüfen. Das Spiel fordert bei angebotener Laufzeitunterstützung 72 Hz an. Für dieses Ziel beträgt die verfügbare Zeit pro Bild rund 13,9 ms. Weder Desktop-Software-Rendering noch die angeforderte Bildwiederholrate messen die Leistung des Headsets.

Unter gleichzeitig laufenden SwiftShader-Browsern kamen einzelne Prüfungen an ihre Automationszeitgrenzen. In einem Zweibrowserlauf auf Palm Sprint verlor der VR-Gast bei stark stockendem Software-Rendering die Verbindung. Die Controllerprüfungen beobachten deshalb separat die übertragenen Eingaben, die Fahrzeugposition beim zweiten Teilnehmer und die sichtbaren Bilder. Für ein Hardwareprotokoll bietet sich dieselbe Fahrt im privaten Raum mit Quest 3 und einem zweiten Gerät an, einmal mit freier Strecke und einmal im dichten Starterfeld.

### VR-Prüfungen wiederholen

Für den folgenden Ablauf zunächst den Spielserver unter `http://localhost:3000` starten. Python 3 mit Playwright und Chromium werden vorausgesetzt. Die separat installierte IWER-Version hält die Prüfumgebung vom Spiel-Build unabhängig.

```sh
vr_tools="$(mktemp -d)"
npm install --prefix "$vr_tools" --no-save --ignore-scripts iwer@2.8.0
export IWER_BUNDLE="$vr_tools/node_modules/iwer/build/iwer.min.js"
export BR_URL=http://localhost:3000
python tests/browser/quest_hub.py
python tests/browser/quest_vr.py
python tests/browser/quest_series.py
python tests/browser/xr_audio.py
```

Für die direkte Szenenprüfung den Vite-Entwicklungsserver starten und `BASE_URL` auf dessen Adresse setzen. `python tests/browser/xr_hud.py` prüft die Sichtlinien und das räumliche Menü. `python tests/browser/xr_budget.py` misst die eingereichten Dreiecke und Zeichenaufrufe im Stereo-Renderer.

## Abnahme der Version 2.3 am 23. November 2026

Alle 66 Node-Tests bestanden unter Linux x86_64 mit Node 24.22.1. Die sechs Serienkurse sowie die Abkürzung auf Neon Switchback wurden von jeweils acht Startplätzen aus gefahren. Alle 56 Fahrten führten durch sämtliche Pflicht-Checkpoints und ohne Respawn ins Ziel.

**Tablet und Browserleisten.** Der Produktionsclient 2.2 wurde mit zwei getrennten Chromium-Browserkontexten im selben Rennen geprüft. Bei 1,5-fachem Seitenzoom und einem sichtbaren Ausschnitt von 796 × 473 CSS-Pixeln lagen Gas, Bremse, Drift und die obere Werkzeugleiste ausserhalb des Bildes. Lenkfeld und Tacho blieben sichtbar. In Version 2.3 lagen alle Bedienelemente bei demselben Zoom und einem Versatz von 8 Pixeln nach rechts und 237 Pixeln nach unten im Bild. Der Gast lenkte und gab gleichzeitig Gas. Der Host erhielt die Bewegung vom Server. Berührungsabbruch und simulierter Fokusverlust lösten gehaltene Eingaben, eine anschliessende Bremsung kam beim Server an. Nach dem Neuladen startete das nächste Rennen mit der zuvor gewählten Cockpitkamera. In einer separaten Probe führte „Raum verlassen“ per Touch zurück in den Hub.

Auf dem Linux-Port von WebKit 26.5 (Playwright-Build 2336, WebGL 2) reagierten Gas, Bremse, Drift und beide Lenkrichtungen auf Touch. Loslassen löste die Eingabe. Der Test öffnete die Fahrersicht und kehrte ins Hauptmenü zurück. Der Mittelpunkt jedes Fahr- und Werkzeugbuttons war im Hoch- und Querformat erreichbar. Getestet wurden 1194 × 710, 834 × 1100, 1024 × 640 und 1194 × 620 CSS-Pixel. Mehrfinger-Eingaben wurden separat in Chromium 156.0.8078.79 geprüft.

**Fahrersicht.** Der WebGL-Test prüft bei allen fünf Fahrzeugen Sitzposition, freie Sicht durch die Frontscheibe und die Richtung des Lenkradeinschlags. Während einer Fahrt über die erste Kuppe von Summit Run betrug die maximale Änderung der vertikalen Blickrichtung 0,69° pro 60-Hz-Schritt. Das Fahrerauge blieb dabei mindestens 1,14 m über der Fahrbahn. Geprüft wurden auch Seitenneigung, Respawn, Zuschauerwechsel, überlappende Fahrzeuge und der Wechsel zurück zur Verfolgerkamera. Bei 42 Strecken- und Umgebungswechseln mit Cockpit, acht Fahrzeugen und anschliessendem Editor blieb die Zahl der gezählten WebGL-Ressourcen über die letzten drei Durchgänge stabil. Nach dem Beenden war das Canvas freigegeben.

Bei rund 94 km/h überquerten auf Summit Run alle vier Räder die ersten beiden gewöhnlichen Kuppen mit 0,40 Sekunden Flugzeit. Der Abstand des tiefsten Reifens zur Fahrbahn erreichte 38 und 43 cm. Beim langsamen Überfahren und an Nahtstellen zweier gleich steiler Teile hielten die Reifen Kontakt. Der Test umfasst auch offene Kuppen, vier Baurichtungen, Landung, Radkontakt und die Vorhersage zwischen Servernachrichten. Auf Redrock Rally erreichte der Prüffahrer an den regulären Sprungrampen weiterhin rund 2,34 m Bodenfreiheit.

Acht getrennte WebSocket-Fahrer beendeten ein gemeinsames Rennen auf Summit Run. Der Server meldete an beiden ersten Kuppen für jeden Teilnehmer einen Abschnitt ohne Radkontakt. Alle acht Clients empfingen dieselbe Endwertung. Die Differenz zwischen erster und letzter Zielzeit betrug 0,399 Sekunden. [Betriebsmessung](DEPLOYMENT.md)

Bei der Wiederholung mit dem mitgelieferten Streckentest unter paralleler Last kamen acht von acht Fahrern an beiden Kuppen frei. In diesem Durchlauf meldete der Server 22 ausgelassene Simulationsschritte. Im einzeln gemessenen Lauf waren es null.

**Auslieferung.** Typprüfung und Produktionsbuild bestanden. Das entpackte ZIP startete auf Node 24 ohne zusätzliche npm-Installation. Auf dem lokalen Compose-System mit Caddy endete ein Zweifahrerrennen über HTTPS/WSS mit einer gemeinsamen Wertung. Die SQLite-Daten waren nach dem Neustart über die Gastkennung wieder abrufbar. Der Editor wurde im Desktop- und Tabletformat mit Platzierung, Drehen, Höhenwechsel, Testfahrt und Rückkehr geprüft. In zwei unter paralleler Software-Grafiklast ausgeführten Browserläufen trat beim Aufrufen der Editor-Testfahrt beziehungsweise beim Verlassen eines Raums ein Automations-Timeout auf. Die Aktionen waren in separaten Wiederholungen erfolgreich. Die Reaktionszeit auf physischer Tablet-Hardware ist offen.

## Frühere Abnahme der Version 2.2

Geprüft am 20. November 2026 unter Linux x86_64 mit Node 24.22.1 und Chromium 156.0.8078.79 (WebGL 2 mit SwiftShader). Alle 61 automatisierten Tests und die TypeScript-Prüfung bestanden. Die sechs Streckenbilder im Briefing stammen aus dem aktualisierten Renderer.

**Gasannahme und Kompatibilität.** Tastatur, Touch und automatisches Gas verwenden denselben Anstieg auf Vollgas. Bei 20 und 60 Abtastungen pro Sekunde stimmen die Messwerte zu denselben Zeitpunkten überein. Das Touch-Browserprofil mit 1194 × 834 Pixeln öffnete Hauptmenü und Rennmenü mit gespeicherten Einstellungen aus Version 2.1. Die alte Profilwahl verschwand beim Laden. Lautstärke und Tastenbindung blieben erhalten. Alle sechs JSON-Kurse aus dem zuvor ausgelieferten Archiv ließen sich auch unter 2.2 importieren und vom ersten Startplatz bis ins Ziel fahren.

**Lastwechsel und Netzdarstellung.** Auf ebener Fahrbahn hielt die normale Verfolgerkamera ihren horizontalen Abstand von 6,75 m bei einem Tempowechsel zwischen 0 und 216 km/h. Die sichtbare Fahrzeughöhe im Bild änderte sich in dieser Probe um weniger als 0,01 Pixel. Im Browser wurden Gas, Gaswegnehmen, Bremsen und erneutes Beschleunigen mit 30, 60 und 120 Darstellungsaktualisierungen pro Sekunde vorgegeben. Ein kontrollierter Netztest bildete 20 Zustandsnachrichten pro Sekunde, feste Verzögerungen von 40 bzw. 240 ms und zusätzlich schwankende Zustellzeiten nach. Während der Vorwärtsfahrt traten bei 1.576 ausgewerteten lokalen Positionsschritten weder ein Rücksprung noch ein künstlicher Stillstand auf. Auch die beobachteten Fremdfahrzeuge liefen vorwärts. Diese Ergebnisse gelten für die beschriebenen Testbedingungen.

**Fahrbahnkanten und Strecken.** Auf den erhöhten Abschnitten von Tidal Viaduct und Midnight Express lenkte der Testfahrer nach dem regulären Start über den linken und den rechten Rand. Die Räder verloren nacheinander den Kontakt, das Auto rollte zur jeweils offenen Seite und fiel. Auf allen sechs Kursen und der Neon-Abkürzung endeten 56 reguläre Testfahrten ohne Respawn und mit allen Pflicht-Checkpoints. Acht getrennte WebSocket-Fahrer erreichten bei einem Echtzeitrennen auf Midnight Express das Ziel mit derselben Endwertung und Zeiten zwischen 105,152 und 105,506 s.

**Geometrie und Tunnel.** An 5.384 untersuchten Querschnitten der Serienkurse betrug die Fahrbahnbreite 10,00 m. Kreuzungen wurden an ihren Anschlüssen überprüft. Randlinien, Rampen, Landeflächen, Editor-Übergänge und Radkontakt wurden gegen die Fahrbahngeometrie geprüft. Nur zwei durchgehende Tunnelpassagen haben einen Oberbau. Tests kontrollieren den 10 m breiten, 4 m hohen lichten Innenraum und prüfen, dass ein gespeicherter Kurs seine Kulisse behält und ein geänderter Tunnel sie freigibt. Je zehn Fahransichten aller sechs Kurse sowie je sechs Ansichten der beiden Tunnel wurden im Renderer geprüft. Bei 42 weiteren Strecken- und Themenwechseln stabilisierten sich die gezählten WebGL-Ressourcen, anschließend wurde das Canvas freigegeben.

**Hosting.** Der mitgelieferte Produktionsbuild startete im frisch entpackten ZIP mit Node 24 ohne npm-Installation. Zusätzlich wurde das Update in einem lokalen Compose-Projekt mit Caddy über HTTPS/WSS gefahren. Zwei Fahrer beendeten ein gemeinsames Rennen auf einer eigenen Strecke. Nach einem Neustart des Spielservers waren Strecke und Ergebnis mit derselben Gastkennung abrufbar.

## Frühere Abnahme der Version 2.1

Geprüft am 20. November 2026 auf Linux x86_64, Intel Xeon Platinum 8370C, Node.js 24.22.1 und Chromium 156.0.8078.79 mit WebGL 2 über SwiftShader. Alle 54 automatisierten Tests, die Typprüfung und der Produktionsbuild bestanden. Die Tests umfassen die feste Serversimulation, die Darstellung der tatsächlichen Fahrzeugmodelle und lokalen WebSocket-Verkehr. Desktop und Touch wurden im Browser geprüft. Die Prüfung auf physischem iPad und mit Safari ist offen.


### Beschleunigung

Auf einem langen ebenen Prüfstand erreichte das Auto mit direkter Gasannahme nach 2,75 s die 100 km/h, nach 10 s 208 km/h und nach 20 s 288 km/h. Auf Midnight Express, mit dem Startboost der Strecke, maß der Test bei 100, 200 und 270 m jeweils 178,4, 200,5 und 213,1 km/h. Der Fahrer bremste vor der Kurve und erreichte alle Checkpoints sowie das Ziel. Vollgas, Lupfen, Bremsen, Rückwärtsgang, Boost-Ausfahrt und Torüberfahrt bei hoher Geschwindigkeit wurden separat geprüft.

### Anfahren und Einlenken

Die drei Gasprofile erreichen die gleiche maximale Pedalstellung. Der Test verglich die Anstiegszeit bei 20 und 60 Abtastungen pro Sekunde. Bremsen, Loslassen und inaktive Eingabe nahmen das Gas zurück. Bei emuliertem Touch ließ sich die Auswahl im Hub ändern und im Spiel wieder öffnen. Eine Kameraprobe bei 216 km/h und 30, 60 sowie 120 vorgegebenen Aktualisierungen pro Sekunde prüfte den Abstand zum Auto und die Blickrichtung im Kurvenwechsel. Das sind Eingangsfrequenzen für den Test und keine gemessenen Bildraten.

### Landung

Beim Sprung über eine 12-m-Lücke landete zuerst die Hinterachse. Nach 0,20 s trugen alle vier Räder wieder und die Federung war weitgehend ruhig. Auf Redrock Rally ergaben beide Schanzen rund 0,8 s Flugzeit, gefolgt von einer Landung bei rund 94 km/h. Dazu kamen ein schräger Aufprall unter einer zweiten Fahrbahnebene sowie ein WebGL-Falltest der fünf Fahrzeugmodelle aus drei Metern Höhe. Im Falltest lag der tiefste Karosseriepunkt durchgehend mindestens 10,8 cm über dem Asphalt. Bei der Hinterachslandung nach einem echten Rampensprung wurde zusätzlich die komplette sichtbare Karosserie aller fünf Modelle vermessen, einschließlich Spoilern und Schürzen. Ihr niedrigster Punkt blieb bei jedem Modell über der Landefläche.

### Fahrbahnkante

Auf einem neun Meter hohen Deck trugen auf einer Seite beide Räder, während die gegenüberliegenden Reifen acht Zentimeter über die Kante reichten. Nach etwa einer Drittelsekunde kippte das Auto um rund 26 Grad zur offenen Seite. Innerhalb einer Sekunde verlor es auch die letzten beiden Kontakte. Links, rechts und vier Streckenausrichtungen wurden geprüft. Ein Auto mit drei tragenden Rädern blieb bei der separaten Standprobe stabil. Der WebGL-Test prüfte die Spurweite und die tatsächlich gerenderten Reifen an beiden Kanten.

### Reifenspuren

Nach 99 Simulationsschritten mit Gas waren keine Spuren entstanden. Während eines Handbremsmanövers entstanden in 32 weiteren Schritten 30 Streifensegmente. Beim Vergleich mit derselben Kameraposition und ausgeblendeten Spuren unterschieden sich 4.532 Bildpunkte um mehr als fünf Helligkeitsstufen. Weitere Tests prüften einseitigen Bodenkontakt, Rampen, fehlende Verbindungslinien über Sprünge und Respawns sowie die begrenzte Geometrie.

### Strecken und Multiplayer

Alle 56 regulären Fahrten über die sechs Strecken und die Neon-Abkürzung erreichten das Ziel ohne Respawn. In einem Echtzeitlauf auf Palm Sprint kamen alle acht WebSocket-Fahrer in 89,525 bis 89,925 s ins Ziel. Zwei getrennte Browser fuhren eine Serie mit Wiederbeitritt und Streckenwechsel. Lokal wurden auch der Zieleinlauf, Ghost, Editortest und gleichzeitige Eingabe von Gas und Lenkung geprüft.

### Eigener Server

Ein frischer Compose-Start mit diesem Build lieferte das Spiel lokal über Caddy mit vertrauensgeprüftem HTTPS und WSS aus. Zwei WebSocket-Fahrer beendeten ein gemeinsames Rennen. Nach einem Neustart des Spielcontainers waren Strecke und Ergebnisse über dieselbe Gastkennung wieder abrufbar.

## Frühere Abnahme der Version 2.0

Stand 19. November 2026. Getestet auf Linux x86_64, Intel Xeon Platinum 8370C, Node.js 24.22.1 und Chromium 156.0.8078.79 mit WebGL 2 über ANGLE/SwiftShader. Desktop- und Touch-Browserprofile liefen getrennt. Netzwerkprüfungen nutzten Loopback und das lokale Docker-Netz.

Der Abnahmelauf mit `npm test` bestand alle 38 Tests. Die TypeScript-Prüfung und der Produktionsbuild waren erfolgreich. Browser- und Betriebsprüfungen wurden separat ausgeführt.

### Streckendesign und Befahrbarkeit

Der automatisierte Testfahrer fährt mit Gas, Bremse und Lenkung durch die reguläre Physiksimulation. Er benutzt die aktuelle Fahrzeugposition, Sichtvoraus und die hinterlegte Streckenlinie. Alle sechs Hauptwege wurden von jedem der acht Startplätze durchfahren. Weitere acht Fahrten nahmen die Liefergasse auf Neon Switchback. **Alle 56 Fahrten** erreichten die vier Pflicht-Checkpoints und das Ziel in der richtigen Reihenfolge ohne Respawn. Die JSON-Kopien wurden mit dem eingebauten Streckenkatalog verglichen und durch den Editorvalidator geprüft.

| Strecke | Mittellinie | Referenzfahrt |
| --- | ---: | ---: |
| Palm Sprint | 1.827 m | rund 90 s |
| Tidal Viaduct | 2.135 m | rund 97 s |
| Neon Switchback | 2.094 m | rund 104 s, über die Liefergasse rund 94 s |
| Midnight Express | 2.380 m | rund 106 s |
| Redrock Rally | 1.878 m | rund 101 s |
| Summit Run | 2.411 m | rund 121 s |

Länge ist die horizontale Mittellinie zwischen Start und Ziel. Die Fahrzeiten gehören zum Testfahrer. Eine persönliche Bestzeit wird erst durch einen gefahrenen Lauf gespeichert.

### Fahrgefühl und Darstellung

- Chromium-Tastaturereignisse für A/D und beide Pfeiltasten sowie zwei per CDP ausgelöste Touch-Lenkrichtungen wurden über Eingabeleser, Physik und Projektion aus der Verfolgerkamera geprüft. Das Auto bewegt sich bei Rechtslenkung nach rechts und bei Linkslenkung nach links.
- Die Vorderräder verwenden getrennte Lenkachsen. In einem engen Referenz-Rechtsbogen lagen ihre Einschläge bei ca. 36° innen und 24° aussen. Die Hinterräder liefen geradeaus mit. Das Fahrgestell neigte sich bei diesem Test um etwa 0,9°. Raddrehung folgt der vorzeichenbehafteten zurückgelegten Strecke.
- Am Rampenanfang stiegen die Vorderräder in der Renderprobe um 0,16 m, während die Hinterräder Bodenkontakt hielten. Der Serverzustand überträgt Lenkstellung und Radlauf. Geisteraufzeichnungen enthalten diese Werte ebenfalls.
- Alle sechs Umgebungen wurden mit der echten WebGL-Ansicht gerendert. Die Vorschaubilder im Streckenbriefing zeigen In-Game-Aufnahmen. Die grossen Menüillustrationen werden separat mitgeliefert.

### Spielablauf

| Prüfung | Ergebnis |
| --- | --- |
| Direkter Rennstart | Sichtbare private Lobby mit zwei Chromium-Profilen, Fahrername und Fahrzeugwahl, Bereitschaft, Best of Three auf Midnight Express. Beide Ansichten wechselten direkt in Countdown und Rennen. |
| Spielplan und Wertung | Einzelrennen, vorzeitiger Best-of-Three-Sieg, Entscheidung nach drei Läufen, Cup über sechs verschiedene Strecken und gemeinsamer Zufallsplan. Gleichstände, DNF, Schlussfrist, Hostwechsel, Wiederbeitritt und Teilnahme eines Zuschauers beim nächsten Start wurden geprüft. |
| Eigene Strecke online | Zwei isolierte Chromium-Profile durchliefen JSON-Import → Streckenbriefing → eigene Lobby → Beitritt per Link → gemeinsames Rennen. Zusätzlich übertrugen die Servertests eine Strecke mit 500 Bauteilen. Eigene Strecken bleiben während des Rennens unveränderlich und sind auch für Gäste ohne lokale Kopie fahrbar. |
| Solo und Zeitfahren | Gerenderte Solopartie inklusive Ziel, zehn Punkten und Endwertung. Ein auf der Zeitfahrstrecke verbesserter Lauf speicherte einen Ghost, der im nächsten Lauf angezeigt wurde. Nach dem Laden des Hubs öffneten sich Einzelrennen und Zeitfahren auch bei im Browser deaktivierter Netzwerkverbindung. |
| Editor und Touch | Bei 1440 × 900 und 1194 × 834 wurden Platzieren, Drehen, Höhenwechsel, Rückgängig/Wiederholen, Favoriten, Import, Speichern, Export, Testfahrt und Entwurfswiederherstellung geprüft. Das Touchprofil prüfte ausserdem gleichzeitiges Gasgeben und Lenken, Zwei-Finger-Kameraführung, Pause und Vollbild. |
| Netzwerkgrenzen | Ungültige Raum-/Phasenaktionen, Fremdzugriffe auf die Lobbyleitung, Grössenlimits, Nachrichtenrate, unzulässige Imports und getrennte Räume wurden geprüft. |
| Hosting | Frischer Compose-Start, gesunder Spielcontainer, vertrauensgeprüftes lokales HTTPS/WSS über Caddy und zwei gewertete Zieleinläufe. SQLite-Ergebnis und Streckenkopie liessen sich mit derselben Gastkennung nach Prozessneustart und Wiederherstellung eines kalten Backups in ein neues Volume abrufen. |

Das fertige ZIP wurde anschliessend in einen leeren Ordner entpackt. Der mitgelieferte Server startete ohne npm-Installation. Er lieferte alle sechs Streckenvorschauen aus, wertete ein Rennen mit zwei WebSocket-Fahrern und einer eigenen Strecke und las nach dem Neustart Strecke und Wertung mit derselben Gastkennung wieder aus SQLite.

Acht getrennte WebSocket-Clients fuhren die endgültige 1.827-m-Version von Palm Sprint mit regulären Fahrzeug-Eingaben komplett durch. Alle Zielzeiten lagen zwischen 91,022 und 91,423 s. Bei sieben WebGL-Testzyklen mit allen sechs Strecken stabilisierten sich die beobachteten Grafikressourcen ab dem zweiten Zyklus. Es wurden 42 Wechsel zwischen einer Vollbelegung mit 500 Teilen, 20 beweglichen Hindernissen und acht Fahrzeugen und einer Serienstrecke im Editor geprüft. Weitere konkrete Betriebs- und Lastangaben stehen in [DEPLOYMENT.md](DEPLOYMENT.md).

## Wiederholen

Im Projektverzeichnis mit Node 24 LTS:

```sh
npm ci
npm test
npx --no-install tsc --noEmit
npm run build
node scripts/course-network-acceptance.js caldera-rift
CHROME_BIN=chromium node scripts/browser-acceptance.js
```

Die Netzwerklangfahrt verwendet acht echte WebSocket-Verbindungen und läuft in Echtzeit. Als Argument eignet sich auch die ID einer anderen mitgelieferten Strecke.

Die optionalen Python-Browsertests benötigen Python 3 mit Playwright und Chromium. Für den separaten Test mit der Linux-WebKit-Engine auch `playwright install --with-deps webkit` ausführen. Bei Bedarf den Browserpfad wie in den Skriptköpfen angeben. Für Aufrufe mit `BR_URL=http://localhost:3000` den mitgelieferten Produktionsserver starten. Die Aufrufe mit `BASE_URL` verwenden den Vite-Entwicklungsserver.

```sh
BR_URL=http://localhost:3000 python tests/browser/hub.py
BR_URL=http://localhost:3000 python tests/browser/custom_course.py
BR_URL=http://localhost:3000 python tests/browser/offline.py
BR_URL=http://localhost:3000 python tests/browser/ipad_race.py
BR_URL=http://localhost:3000 python tests/browser/webkit_tablet.py
python tests/browser-network.py
BR_URL=auto CHROMIUM_PATH=/usr/bin/chromium python tests/browser/editor_touch.py
BASE_URL=http://localhost:5173 python tests/browser/steering.py
BASE_URL=http://localhost:5173 python tests/browser/driving_view.py
BASE_URL=http://localhost:5173 python tests/browser/cockpit.py
BASE_URL=http://localhost:5173 python tests/browser/tablet_controls.py
BASE_URL=http://localhost:5173 python tests/browser/network_motion.py
BASE_URL=http://localhost:5173 python tests/browser/tyre_marks.py
BASE_URL=http://localhost:5173 python tests/browser/render_resources.py
```

## Messgrenzen

Die Touch-Prüfung verwendet unter anderem einen Viewport von 1194 × 834 CSS-Pixeln. Die echte iPad-Pro-Hardware, iPadOS- und macOS-Safari, öffentliche DNS-/ACME-Ausstellung, belastete WAN-Verbindungen und mehrstündiger Dauerbetrieb bleiben ungeprüft. Die Messziele von 60 FPS auf einem üblichen PC und 30–60 FPS auf dem Referenz-iPad sind offen. Software-Rendering in der Testumgebung liefert dafür keine belastbare Gerätebildrate.

Die Fahrphysik kombiniert ein Arcade-Einspurmodell für die Lenkung mit vier physischen Radkontakten, einer vereinfachten Fahrzeughülle und gedämpften Nick- und Rollbewegungen. Die Online-Spielposition bleibt serverautoritativ. Ein Prozessneustart beendet laufende Partien. Ergebnisse und archivierte Strecken verbleiben im persistenten Volume.
