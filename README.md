# Build & Race

[Jetzt auf playbuildandrace.com spielen](https://playbuildandrace.com/)

Ein selbst hostbares 3D-Rennspiel für zwei bis acht Freunde, mit Einzelrennen, Best of Three, Strecken-Cup und lokalem Zeitfahren. Der Race Hub startet direkt den Countdown zur gewählten Strecke. Der freie Editor ist eine separate Werkstatt für eigene Rennstrecken. Fahrzeuge, Strecken, Server und Sounds funktionieren ohne externe Dienste oder API-Schlüssel.

## Tempo und Rennhighlights

Während des Countdowns fährt die Kamera um deinen Wagen und wechselt vor dem Start in deine gewählte Perspektive. Mit steigendem Tempo weitet sich das Sichtfeld, am Bildrand ziehen Lichtstreifen vorbei und der Fahrtwind wird lauter. Beim Streifen einer Leitplanke sprühen Funken, beim Driften qualmen die Hinterreifen. Nach einem Sprung federt die Karosserie je nach Härte der Landung nach.

Wähle im Ergebnisfenster **Highlights ansehen**, um die besten Momente deiner Fahrt in leichter Zeitlupe zu sehen. Das funktioniert auch ohne neue Bestzeit und ohne Internetverbindung. [Kamera und Highlights](CONTROLS.md#kamera-und-highlights)

## Grafik, Wetter und Ton

Unter **Einstellungen → Bild & Ton** kannst du das Wetter und die Grafikqualität auch während eines Rennens ändern. Bei **Wechselhaft** ziehen Wolken auf, Regen setzt ein und die Fahrbahn trocknet allmählich ab. Im Tunnel hörst du den Regen nur noch gedämpft. Jedes der fünf Fahrzeuge hat einen eigenen Motorenklang.

| Neon Switchback bei Regen | Palm Sprint bei klarem Himmel |
| --- | --- |
| ![Neonlichter und Rückleuchten spiegeln sich auf der nassen Fahrbahn.](public/assets/previews/neon-switchback.webp) | ![Die Abendsonne über den Yachten im Hafen von Palm Sprint.](public/assets/previews/palm-sprint.webp) |

Beide Aufnahmen zeigen die Stufe **Hoch**. Wenn das Spiel ruckelt, wähle **Niedrig**. Die Auswahl gilt nur auf deinem Gerät. Bodenhaftung, Fahrzeiten und Ranglistenregeln bleiben gleich. [Alle Grafikstufen und Wetteroptionen](CONTROLS.md#bild-und-ton)

## Fahrzeuge und Garage

In der Garage kannst du Sportwagen, Rallye-Auto, Buggy, Muscle-Car und Kart von außen und vom Fahrersitz aus ansehen. Wähle ein Modell und eine Lackierung für dein nächstes Rennen. Alle fünf nutzen dieselbe Fahrphysik. Bei der Fahrt leuchten die Scheinwerfer die Strecke aus. An den Bremslichtern siehst du auch im Multiplayer, wann der Wagen vor dir bremst.

[Alle fünf Fahrzeuge in Außen- und Cockpitansicht](docs/Fahrzeuggarage.webp)

## Deine erste Fahrt

Beim ersten Start fragt das Spiel, was es speichern darf und ob du Solo-Bestzeiten teilen möchtest. Danach zeigt ein achtsekündiges Intro die Fahrt durch Neon Switchback, den Bau einer Sprungschanze im Editor und den Sprung auf Skyport Rush. Am Start von **Palm Sprint** wählst du deinen Fahrernamen. Auf CrazyGames kannst du schon während des Intros als Gast **Losfahren** wählen. **Losfahren** bringt dich direkt ins Fahrtraining. Bei jeder neuen Aufgabe warten Auto und Uhr auf deine Eingabe.

Im Ziel siehst du deine Zeit und die Rangliste. Du entscheidest, ob du die Fahrt veröffentlichst, eine andere Strecke auswählst oder zum Race Hub gehst. [Bedienung und Gaststart](CONTROLS.md#erste-fahrt-auf-palm-sprint)

## Version 2.7.1 · Eine Rangliste für alle Bestzeiten

Öffne im Race Hub die **Rangliste**, wähle eine Strecke und tippe bei einer aufgezeichneten Bestzeit auf **Replay**. Du kannst die Fahrt anhalten, zu einer Kurve springen und auf der aktuellen Strecke gegen den Ghost antreten. Der **Sektorvergleich** zeigt dir, wie viel Zeit du zwischen zwei Checkpoints auf eine andere Fahrt gewinnst oder verlierst.

Pro Gast zählt die schnellste bestätigte Fahrt auf derselben Strecke, auch aus früheren Spielversionen. Wer vor einem Update 58 Sekunden und danach 61 Sekunden fährt, steht weiter mit 58 Sekunden in der Rangliste. Alte Zielzeiten zählen auch dann, wenn damals nur die Zeit gespeichert wurde. Ist ein Replay vorhanden, kannst du die Fahrt ansehen und gegen ihren Ghost antreten.

## Version 2.6.1 · Rasen am Streckenrand

Auf den grünen Seitenflächen gespeicherter Küstenkurse zählt jeder Reifen. Mit allen vier Reifen auf Gras hat der Wagen ein Drittel der Antriebskraft und kann dort 42 km/h halten. Wer schneller vom Asphalt kommt, spürt, wie das Gras den Wagen über mehrere Augenblicke abbremst. Mit nur zwei Reifen auf Gras fällt der Tempoverlust kleiner aus. Sobald alle vier Reifen wieder auf der Strasse stehen, steht die volle Asphaltbeschleunigung zur Verfügung.

Die Rasenphysik gilt für alle fünf Autos, Solo, Multiplayer und VR. [Messungen auf Rasen und Asphalt](TESTING.md)

## Version 2.6 · Kuppen, Gelände und Streckenranglisten

Fahre mit Schwung über eine Bergkuppe. Am Ende einer Steigung behält das Auto seine Aufwärtsbewegung. Hinter einer waagrechten Kante trägt es das Tempo kurz über den abfallenden Asphalt. Bei langsamer Fahrt folgen die Reifen der Fahrbahn. Wer auf den sichtbaren Hang fällt, kann darauf abrutschen, rollen und zurück auf die Strecke steuern. Eine rechtzeitige Rückkehr beendet die Bergungsfrist. An Leitplanken kann das Auto entlangstreifen.

![Zeitlupe einer Fahrt aus der Ebene ins Gefälle bei rund 110 km/h](docs/Gefaelle-Sprung.webp)

**Persönliche Bestfahrt.** Nach der ersten vollständigen Fahrt siehst du deinen persönlichen Ghost auf derselben Streckenversion auch im normalen Rennen. Unter **Einstellungen → Eigene Bestfahrt als Ghost anzeigen** kannst du die Darstellung umschalten. Einmal **R** bringt dich zum letzten Checkpoint. Zweimal innerhalb von 1,2 Sekunden bringt dich an den Start und stellt deine Fahrzeit auf null. Vor dem ersten Checkpoint genügt ein Tastendruck.

**Rangliste.** Oben rechts auf das Fahrerprofil tippen und einen öffentlichen Gastnamen wählen. Unter **Rangliste** stehen die besten bestätigten Zeiten auf deinem Spielserver. Wähle die Strecke und starte mit **Zeit angreifen** direkt ins Zeitfahren. Solo- und Multiplayer-Zeiten stehen in derselben Rangliste.

## Meta Quest 3 · Mit Händen oder Controllern fahren

Im Meta Quest Browser die eigene HTTPS-Spieladresse öffnen und **In VR fahren** wählen. Für Handtracking die Handerfassung in den Quest-Einstellungen aktivieren, die Controller ablegen und beide Hände locker vor dem Oberkörper halten. Die Handflächen zeigen wie am Lenkrad zueinander. Daumen und Finger kurz auseinanderhalten. Das Spiel merkt sich diese bequeme Haltung als Geradeausstellung.

Zum Lenken drehst du die Hände zusammen wie ein Lenkrad. Berühre **rechts Daumen und Zeigefinger**, um Gas zu geben, und öffne sie zum Ausrollen. Dieselbe Geste **links bremst**. Bewegliche Rennhandschuhe zeigen dir, wo das Headset deine Finger erfasst. Nach einem längeren Trackingaussetzer öffnest du die Hände kurz und greifst erneut. Mit **linkem Daumen und Mittelfinger** öffnest du das Rennmenü.

Du kannst während derselben Fahrt zu **Touch Plus** wechseln. Nimm die Controller auf und bewege den linken Stick. Der rechte Trigger gibt Gas, der linke bremst, **X** zentriert den Sitz und **B** öffnet das Menü. Beide Eingabearten verwenden dieselbe Fahrphysik und funktionieren in derselben privaten Lobby.

![Beide Handschuhe beim Ausrichten des Lenkrads auf Redrock Rally. Linkes und rechtes Auge im Quest-3-Emulator.](docs/Quest-Handtracking.webp)

Für gemeinsame Rennen den Einladungslink im Quest Browser öffnen und der normalen privaten Lobby beitreten. Im gestarteten Rennen **VR starten** wählen. Quest-, iPad- und Desktop-Spieler können im selben Raum fahren. Zeitfahren und Testfahrten auf eigenen Strecken bieten denselben Wechsel ins Cockpit. Der freie Streckenbau findet im Browserfenster statt. [Bedienung](CONTROLS.md) · [Tests und Grenzen](TESTING.md)

## Tablet und Kuppen

Die Rennansicht richtet sich auf Tablets nach dem tatsächlich sichtbaren Bildausschnitt. So bleiben Gas, Bremse und Lenkung auch bei geöffneter Browserleiste oder vergrösserter Seite erreichbar. Die Fahrersicht lässt sich aus der normalen Verfolgerkamera mit einem Tipp auf **Kamera** oder mit **C** einschalten. Jedes der fünf Fahrzeuge hat eine eigene Sitzposition und ein mitlenkendes Lenkrad. Die Auswahl wird auf dem Gerät gespeichert.

![Fahrersicht auf Palm Sprint im Online-Rennen. Links das Lenkfeld, rechts Gas, Bremse und Drift.](docs/Tablet-Cockpit.webp)

Wer eine normale Steigung mit Schwung hinauffährt, hebt am Übergang ins Flache kurz ab. Bei langsamer Fahrt halten die Reifen Bodenkontakt.

## Fahrgefühl und Strecken

Auf Palm Sprint wiegen sich die Palmen über dem Asphalt. Auf Tidal Viaduct passierst du denselben Frachter im Flutkanal und auf der Hochbrücke. In Summit Run führen die Serpentinen vom See hinauf zur Sternwarte. [Bildvergleich der sieben bisherigen Strecken](docs/streckenwelten/README.md)

Alle fünf Autos verwenden dieselbe Gasannahme. Auf langen Geraden gewinnt ein Auto bei Vollgas weiter an Tempo, mit kleiner werdendem Zuwachs. Beim Gasgeben und Bremsen bleibt die Verfolgerkamera auf festem Abstand. An Rampen folgt das Fahrzeug der Neigung der Fahrbahn. Hängen auf einer erhöhten Strecke beide rechten Räder über der Kante, kippt es nach rechts und fällt. Links gilt das spiegelbildlich. [Rampensprung und Kantenfahrt ansehen](docs/Fahrphysik.webp)

Die Fahrbahn auf Caldera Rift ist auch in den Spitzkehren und im Basaltstollen zehn Meter breit. Eigene Strecken bleiben im bisherigen JSON-Format spielbar.

## Start mit Docker

1. Archiv entpacken und in das Verzeichnis mit `docker-compose.yml` wechseln.
2. Domain auf den Server zeigen lassen. TCP 80 und 443 freigeben.
3. `cp .env.example .env` ausführen und `DOMAIN` in `.env` eintragen.
4. `docker compose up -d --build` ausführen und die Domain über HTTPS öffnen.

Unter **Multiplayer** siehst du vor der Raumerstellung die offenen öffentlichen Lobbys mit Kurs, Host und belegten Plätzen. Über **Solo fahren** kannst du sofort losfahren. Wartest du allein in einer Lobby, beendet **Lobby verlassen und solo fahren** den Raumbeitritt und startet eine lokale Fahrt.

Im Race Hub **Lobby erstellen** wählen, die Sichtbarkeit auf **Privat** lassen und nach dem Erstellen den Einladungslink teilen. Mit einem Raumcode können Freunde auch über **Multiplayer → Beitreten** mitfahren. Sobald mindestens zwei Fahrer verbunden sind, kann der Host die Partie starten. Der Multiplayer-Server ist ein dauerhaft laufender Node-Prozess. [Hosting, Backup und Wiederherstellung](DEPLOYMENT.md)

Auf der Website enthält der Einladungslink nur die Spieladresse und `?room=CODE`. Im Portal erstellt das CrazyGames-SDK den Link zur Spielseite. Fehlt der Link, kannst du den sechsstelligen Raumcode teilen. Sperrt der Browser die Zwischenablage, lässt sich der Text im Dialog auswählen. Beim Gruppenstart über CrazyGames öffnet sich nach Freigabe eine ungelistete Lobby auf Palm Sprint. Wer den Code kennt, kann bei freiem Platz beitreten. Nur für eine solche Gruppe oder eine öffentliche Lobby meldet das Spiel dem SDK den Code als beitretbar.

### Spiel ohne Onlinedienste

Mit `GAME_BACKEND=web-only npm start` läuft die Website online und das Portal solo. `GAME_BACKEND=solo npm start` schaltet beide Einstiege auf Solo. Standard ist `online`. Im Solomodus bleiben alle acht Kurse, die Garage, Serien, Zeitfahren, Rekorde, Ghosts, Highlights und der Editor mit eigenen Strecken verfügbar. Multiplayer, Community, Veröffentlichungen, öffentliche Ranglisten und Online-Replays entfallen. Nach dem Laden kannst du auch bei einer Netzunterbrechung weiterfahren. Für einen neuen Seitenaufruf brauchst du weiterhin die Spieldateien. [Betriebsarten](DEPLOYMENT.md#spielserverzugriffe) und [Testergebnisse](TESTING.md#solomodus-einladungen-und-ausfälle).

## Lokal spielen und entwickeln

Node.js 26 oder Node.js 24 ab 24.13 und npm verwenden. Mitgelieferte Produktionsdateien liegen in `dist/` und `build/`. Im Projektverzeichnis:

```sh
node build/server/index.js
```

Der mitgelieferte Server-Build enthält die WebSocket-Laufzeitbibliothek. Für diesen Start ist keine npm-Installation erforderlich. Spiel unter <http://localhost:3000> öffnen. Für die Entwicklung:

```sh
npm ci
npm run dev
```

Vite gibt die lokale Adresse aus, normalerweise <http://localhost:5173>. Der Entwicklungsstart öffnet zusätzlich den Server auf Port 3001 und leitet WebSockets und Ranglistenanfragen dorthin. Ein iPad im selben WLAN kann die LAN-Adresse des Entwicklungsrechners öffnen. Auf dem Gerät muss WebGL 2 verfügbar sein.

```sh
npm test
npm run build
npm start
```

### Spieleinstiege

Unter `/` startet die Website im Profil `web`. Zum Einbetten als Spiel im CrazyGames-Frame dient `/crazygames` auf derselben Domain. Auch `/crazygames/` funktioniert ohne Weiterleitung. Beide Einstiege verwenden denselben Client und erreichen `/api/` und `/ws` am Domainstamm. Der Pfad bestimmt das Profil. Nur die beiden Portalpfade laden das [CrazyGames HTML5-SDK v3](https://sdk.crazygames.com/crazygames-sdk-v3.js). Ohne SDK bleibt das Spiel als Gast verfügbar. Beide Profile laufen werbefrei.

Über **Zum Race Hub** kannst du das Fahrtraining bei der Namenswahl überspringen. Beim ersten Portalbesuch ohne Streckenwahl, laufende Serie oder Einladung ist dort **Palm Sprint** vorausgewählt. Mit **Rennen fahren** startest du direkt. Die Pfeile wechseln den Schnellstartkurs, auch zu **Skyport Rush**. Im Hub kannst du unter **Einstellungen → Sprache** Deutsch oder Englisch wählen. Ohne gespeicherte Auswahl gilt im Portal die Sprache des SDK, auf der Website die Sprache des Browsers. Bei fehlender oder unbekannter Sprache erscheint das Spiel auf Englisch.

Wenn du auf CrazyGames das Fahrtraining startest oder überspringst, merkt sich dieser Browser für dein Profil automatisch den Race Hub als Startziel. Unter **Einstellungen → Speicheroptionen** kannst du das Häkchen entfernen und **Speichern** wählen. Vorhandener Spielfortschritt kann dich weiterhin direkt in den Hub führen. Bei gesperrtem Browserspeicher kann die Einführung erneut erscheinen.

Du kannst alle Fragen beim ersten Besuch ablehnen und trotzdem spielen. Jede Antwort gilt sofort.

1. **Was dürfen wir speichern?** Mit **Alle akzeptieren** darf sich der Browser Tipps und Favoriten merken. Auf CrazyGames erlaubst du damit auch den Spielstandabgleich. Dort kannst du über **Einzeln auswählen** nur eine der beiden Funktionen einschalten. **Alle ablehnen** schaltet die angebotenen Speicheroptionen aus.
2. **Solo-Bestzeiten teilen?** Bei aktiven Onlinefunktionen entscheidest du unabhängig davon, ob deine Bestzeiten in die öffentliche Rangliste kommen. Mit **Privat bleiben** kannst du nach jeder Fahrt einzeln entscheiden. **Automatisch teilen** veröffentlicht neue Bestzeiten samt Replay nach der Prüfung auf dem Server.

**×** und **Escape** überspringen offene Fragen. Beim nächsten normalen Start erscheinen nur die Fragen, die du noch nicht beantwortet hast. Einladungen und direkte Gruppenstarts haben Vorrang.

Der Browser merkt sich Zustimmung und Ablehnung getrennt für Gäste und Konten. Die Website und die Einbettung können getrennte Speicherbereiche haben. Wenn der lokale Speicher im CrazyGames-Frame gesperrt ist, versucht das Spiel, die Antworten in Cookies für dieses Portal zu merken. Blockiert der Browser jede Speicherung oder löschst du die Website-Daten, können die Fragen erneut erscheinen.

Im Race Hub kannst du die erste Antwort unter **Speicheroptionen** ändern und die zweite im **Fahrerprofil**. Frühere Daten bleiben erhalten. Die [Übersicht der Speicherzugriffe](docs/SPEICHERZUGRIFFE.md) erklärt auch das lokale Startziel und die getrennte Freigabe für Veröffentlichungen.

Die [Sitzungssteuerung](TESTING.md#crazygames-sitzung) trennt Gast und angemeldete Fahrer. Ein Kontowechsel beendet die laufende Ansicht und öffnet das neue Profil. Der Spielserver verwendet weiterhin eigene Gastkennungen. Nach deiner Zustimmung nutzt der Client im Portal bei aktiviertem [CrazyGames Data Module](TESTING.md#crazygames-spielstände) den SDK-Speicher für Fahrerprofil, Fahrzeug, Einstellungen, Bestzeiten samt Sektoren, Serienfortschritt und gespeicherte Strecken im verfügbaren Budget. Die Übertragung zwischen Geräten erfordert dasselbe CrazyGames-Konto und deine Zustimmung auf beiden Geräten. Liefert CrazyGames nur einen Anzeigenamen, merkt sich der Browser, welche Fragen du beantwortet hast. Freigaben gelten dann nur für die laufende Sitzung. Das SDK kann einen bereits freigegebenen Gaststand beim ersten Login in ein leeres Konto übernehmen. Die echte Portalabnahme steht noch aus.

Lokale Ghost-Spuren, ungeteilte Aufzeichnungen, Vorschaubilder, Editorentwurf und die genaue Position im laufenden Solorennen bleiben auf dem Gerät. Eine Serie auf den mitgelieferten Strecken lässt sich auf einem zweiten Gerät ab dem Start der offenen Runde fortsetzen. Bei Speicherproblemen erscheint ein Hinweis, den du im Fahrerprofil nachlesen kannst. Sichere eigene Strecken im Dateimenü als JSON. Sperrt der Frame den Download, kannst du den angezeigten Text markieren und in eine eigene `.json`-Datei kopieren.

Für den [Basic Launch im eigenen iframe](docs/CRAZYGAMES.md) schaltet `CRAZYGAMES_FRAME_ANCESTORS=crazygames` gezielt die offiziellen Elternseiten für Web und App frei. Ohne Konfiguration bleibt die Einbettung auf den eigenen Ursprung beschränkt. Die [Betriebsanleitung](DEPLOYMENT.md#einbettung-unter-crazygames) beschreibt die Konfiguration und die Prüfung der endgültigen HTTPS-Antwort. Die [Browserabnahme](TESTING.md#portal-und-wiederherstellung) startet dafür eine isolierte lokale Installation.

Die Dateien aus `dist/` liegen am Domainstamm. Der Webserver muss `/assets/` und `/fonts/` für beide Einstiege direkt ausliefern. Vite baut relative Ressourcenpfade. `<base href="../">` löst sie von beiden Portalpfaden zum Domainstamm auf. Für zur Laufzeit gebildete Bildpfade verwendet der Client dieselbe Basis über `import.meta.env.BASE_URL`. Bei einem fehlgeschlagenen Moduldownload lädt „Erneut versuchen“ die aktuelle URL neu.

**Impressum und Kontakt** ist bereits vor der Namenswahl und in der Fusszeile des Race Hub erreichbar. Auf der Website öffnet sich [die öffentliche Seite](http://localhost:3000/impressum) in einem neuen Tab. Unter `/crazygames` bleibt die Ansicht als Dialog im Spiel. [Konfiguration und Freigabe vor Veröffentlichung](DEPLOYMENT.md#impressum-vor-dem-öffentlichen-start).

**Datenschutz** findest du vor der Namenswahl, im Race Hub, unter **Einstellungen** und vor dem Teilen. [Die deutsche Seite](http://localhost:3000/datenschutz) und [die englische Seite](http://localhost:3000/datenschutz?lang=en) funktionieren ohne JavaScript und WebGL. Im Portal kannst du die Hinweise lesen und mit Escape oder **Schliessen** zur vorherigen Ansicht zurückkehren. Beantrage die Löschung deiner Serverdaten im Fahrerprofil, bevor du dich abmeldest oder die Browserdaten löschst. [Hinweise zur Betreiberfreigabe](docs/DATENSCHUTZ.md).

Zum lokalen Test nach `npm start` die [Beispieleinladung](http://localhost:3000/crazygames?room=TEST) öffnen. Das Eingabefeld enthält `TEST` und fordert einen sechsstelligen Code an. Für einen echten Beitritt den Code einer offenen Lobby einsetzen.

## Strecke 01 · Skyport Rush

![Skyport Rush am Inselflughafen](public/assets/skyport-rush.webp)

**Neu · Schwer · 2.975 m.** Am Terminal beschleunigst du neben der Hochbahn, während ein Jet die Startgerade kreuzt. Auf der Schrägseilbrücke springst du zwischen den Pylonen über die Kuppe. Nach dem Rollfeld geht es hinauf zur Lichtgalerie und durch die engste Kurve zurück zum Ziel.

## Strecke 02 · Caldera Rift

![Caldera Rift mit Hochbrücke und Geothermiewerk](public/assets/caldera-rift.webp)

**Extrem schwierig · 3.325 m.** Der Weg aus dem Bohrfeld führt durch einen Basaltstollen, über eine Sprungkuppe und auf eine 24 m hohe Brücke mit Seitenwind. Auf der letzten Abfahrt entscheidet das Timing am Takttor. Alle vier Checkpoints zählen für die Rangliste.

Auf Caldera Rift folgen Palm Sprint, Tidal Viaduct, Neon Switchback, Midnight Express, Redrock Rally und Summit Run. Alle acht Strecken stehen für Rennen, Zeitfahren und als Editorvorlagen zur Auswahl. [Streckenübersicht und Briefing](docs/STRECKEN.md)

## Rennen starten

Wechsle mit den Pfeilen im Titelbild die Strecke. **Rennen fahren** startet dort direkt ein Einzelrennen. Unter **Singleplayer** kannst du das Rennformat und das Zeitlimit einstellen. Öffne unter **Strecken** eine Karte für das Briefing mit Sektoren, ein Zeitfahren, die Rangliste, eine Lobby oder den Editor.

Der Host stellt Strecke, Rennformat, Zufallsauswahl und Rennzeitlimit in der Lobby ein. Die Fahrzeuge können durcheinanderfahren, ohne sich zu schieben oder auszubremsen. Einzelrennen umfasst eine Fahrt. Beim Best of Three gewinnt, wer zuerst zwei Siege erreicht. Bei drei Rennen ohne vorzeitige Entscheidung zählt die Gesamtwertung des Formats. Im Cup fährst du jede der acht Serienstrecken einmal. Wählst du einen eigenen Kurs, eröffnet er den Cup mit einem zusätzlichen Lauf. Für eine öffentliche Lobby wählst du beim Erstellen **Öffentlich**. Andere Fahrer sehen die gewählte Strecke in der Lobbyliste und können nach dem Beitritt einen Streckenwunsch abgeben. Der Host kann den Wunsch direkt übernehmen.

Im Editor wählst du unter **Hintergrund** zwischen Küsteninsel, Neonstadt und Wüsten-Canyon. **Datei → Veröffentlichen** stellt eine spielbare Strecke unter deinem Fahrernamen auf diesem Spielserver bereit. In der Bibliothek kannst du auch einen bereits gespeicherten Kurs veröffentlichen. Prüft AutoMod den Titel oder den Fahrernamen, bleibt der Kurs für dich spielbar. Andere Spieler sehen ihn erst nach Freigabe oder einer unauffälligen Korrektur. [So funktioniert die Prüfung](docs/VEROEFFENTLICHUNG.md#automod-für-strecken). Unter **Community-Strecken** siehst du die beliebtesten Kurse zuerst. Öffne eine Streckenkarte, um zu fahren, die Rangliste anzusehen oder einen Like oder Dislike zu vergeben. Ein weiterer Klick auf dieselbe Bewertung nimmt sie zurück.

Lokal gespeicherte eigene Strecken, Einstellungen und Lackierungen bleiben im Browser erhalten. Der automatisch eingeblendete persönliche Ghost im Browser gehört zur gefahrenen Streckengeometrie und Physikversion. Die öffentliche Rangliste führt bestätigte Zeiten derselben Strecke auch nach Physikupdates weiter. Näheres steht in den [Spielregeln](docs/SPIELREGELN.md).

## Architektur

- `shared/tiles.js` definiert den Katalog, Anschlüsse, Platzierungsvolumen, Importprüfung und Streckenidentität. `shared/rules.js` enthält die Zustandsmaschine. `shared/physics.js` berechnet Fahrzeuge, Fahrbahnkontakte, Hindernisse und Torüberfahrten in festen Schritten ohne DOM.
- `client/` enthält Hub, Garage, Three.js-Renderer, 3D-Editor, Eingaben, Audiomischung, Zeitfahrdaten, lokale Spielleitung und Netzwerkadapter. Das Frontend kombiniert TypeScript und native ES-Module. Vite erzeugt den WebGL-2-Client.
- `server/` enthält den autoritativen Spielprozess, statisches HTTP, WebSockets und SQLite-Speicherung. `build/` enthält die ausführbaren ES-Module des Servers und seine gemeinsamen Module.
- `public/` enthält lokale Illustrationen, Logo und Fonts. Fahrzeuge, Tiles, Umgebung und Sounds werden zur Laufzeit erzeugt. Das begrenzt Downloadgrösse und vereinfacht die gemeinsame Geometrie für Anzeige und Kontakte.
- `examples/` enthält die acht Serienstrecken als importierbare JSON-Dateien. `tests/` enthält die Abnahmetests.

**Technische Entscheidungen.** Die Fahrphysik ist ein eigener Arcade-Kontaktlöser. Das Netzwerk verwendet direkte WebSockets mit dem Paket `ws`. Dadurch kann dieselbe kompakte Simulation im Browser und auf dem Server laufen. Die Darstellungsrate ist unabhängig von der Physikrate. Online gelten ausschliesslich die serverseitigen Tore, Zeiten und Punkte. Der Client interpoliert andere Fahrzeuge und gleicht die lokale Vorhersage ab. SQLite läuft über das in Node 24 enthaltene Modul `node:sqlite`.

**Freigabe und Moderation.** Im **Fahrerprofil** kannst du die Freigabe ändern oder beim Betreiber die Löschung deiner Serverdaten beantragen. Ein Widerruf oder das Leeren des Browsers lässt veröffentlichte Einträge bestehen. In Multiplayer-Räumen erscheinen bestätigte Bestzeiten mit Namen und Replay auch bei privatem Raumcode in der Rangliste. Mit **Melden** kannst du in der Lobby, in der Rangliste und in den Kursdetails problematische Fahrernamen, Titel und Layouts zur Prüfung weitergeben. [Daten, Kontakt und Löschweg](docs/VEROEFFENTLICHUNG.md)

Für die Solo-Modi ist keine Verbindung zu einem Multiplayer-Raum nötig. Browserdaten sind an Ursprung, Browser und Profil gebunden. Ein Wechsel von HTTP auf HTTPS oder ein Domainwechsel erzeugt einen anderen lokalen Speicherbereich. Strecken lassen sich als JSON sichern. Der persönliche Ghost wird im Browser gespeichert. Zusätzlich stellt der Spielserver die verifizierte Bestfahrt samt Zwischenzeiten in seiner öffentlichen Rangliste bereit. Für die öffentliche Wertung sendet das Spiel die Eingaben eines beendeten Sololaufs mit Strecke und Gastname an den eigenen Spielserver. Im Startfenster oder im **Fahrerprofil** kannst du **Automatisch teilen** wählen. Das gilt für neue Zieleinläufe im Fahrtraining, Zeitfahren und Solorennen. Sonst wählst du im Ergebnis **Zeit, Name und Replay veröffentlichen**. Das Öffnen eines gespeicherten Ergebnisses löst keinen Upload aus. Der Server fährt den Lauf nach und speichert die bestätigte Bestzeit. Onlinerennen verwenden unmittelbar die Serverphysik. Auch bei unterbrochener Verbindung kannst du allein weiterfahren und lokale Rekorde setzen. Für eine Neuinstallation müssen die Clientdateien erneut geladen werden.

## Weitere Unterlagen

- [Bedienung und Einstieg in den Editor](CONTROLS.md)
- [Regeln, Gleichstände, Streckenformat und Annahmen](docs/SPIELREGELN.md)
- [Installation und Betrieb](DEPLOYMENT.md)
- [Abnahmeprotokoll und Grenzen](TESTING.md)
- [Lizenzangaben](ASSETS.md)

Verwendete Primärdokumentation: [Node 24 SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html), [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html), [Vite Guide](https://vite.dev/guide/), [ws](https://github.com/websockets/ws), [Caddy reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).
