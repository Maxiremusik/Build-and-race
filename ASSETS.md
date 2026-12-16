# Quellcode und Assets

Der eigene Projektcode, das Logo, die generierten 3D-Geometrien, Katalogsymbole und die Web-Audio-Synthese werden unter MIT bereitgestellt (LICENSE). Die eigens für dieses Projekt mit einem Bildgenerator erstellten Menüillustrationen in public/assets dürfen zusammen mit dem Spiel verwendet, bearbeitet und selbst gehostet werden. Sie enthalten keine eingebundenen Fremdmodelle oder Markenzeichen.

| Bestandteil | Herkunft / Lizenz |
| --- | --- |
| Barlow und Barlow Condensed, lokal ausgelieferte WOFF2-Teilmengen | Jeremy Tribby und Mitwirkende, SIL Open Font License 1.1, siehe licenses/Barlow.txt und die Fontsource-Pakete im Lockfile |
| Vite-Clienthelfer für Modulvorladung und dynamische Importe | Vite-Mitwirkende, MIT, Originaltext aus dem installierten Paket in `dist/licenses.txt` |
| Three.js | Three.js Authors, MIT, licenses/Three.txt |
| @noble/hashes für die lokale Streckenkennung ohne Web Crypto | Paul Miller, MIT, licenses/noble-hashes.txt |
| [@2toad/profanity](https://github.com/2Toad/Profanity) für die serverseitige Wortprüfung | 2Toad, MIT, build/vendor/profanity/LICENSE |
| [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) | Shutterstock und Mitwirkende, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), build/vendor/naughty-words/LICENSE. Die deutschen und englischen JSON-Listen aus naughty-words 1.2.0 werden unverändert ausgeliefert. Ergänzungen und Ausnahmen gelten zur Laufzeit in server/names.js. |
| ws | Einar Otto Stangvik und Mitwirkende, MIT, licenses/ws.txt |
| Node.js, Vite, TypeScript und Build-Werkzeuge | Originalpakete mit eigenen Lizenzen; Versionen der npm-Pakete im package-lock.json |
| Caddy und Linux-Containerbasis | Offizielle Images, Lizenzen der enthaltenen Projekte gelten weiter |

Der Build erstellt `dist/licenses.txt` aus den Projekt- und Paketlizenzen. Die Datei ist über `/licenses.txt` und im Impressum erreichbar, im iframe als Text innerhalb des Spiels. Bei einem Update der mitgelieferten Bibliotheken auch diese Datei neu bauen und prüfen. Die [MIT-Lizenz](https://opensource.org/license/mit) und die [SIL OFL 1.1](https://openfontlicense.org/open-font-license-official-text/) verlangen die Weitergabe ihrer Hinweise. Das externe SDK wird direkt von CrazyGames geladen.

Für die Einreichung die Herstellungs- und Nutzungsnachweise von Mitwirkenden, Bildgenerator, Ton, Schriften und späteren Werbemitteln privat ablegen. Diese Aufstellung ersetzt die Rechteprüfung nach [Ziff. 3.8 und 7 der Developer Terms](https://files.crazygames.com/documents/developer_terms_20260414.pdf) nicht.

Die Streckenkarten verwenden die Menüillustration ihrer Umgebung oder ein eigenes Titelbild. Die acht Briefingbilder unter `public/assets/previews/` und die [Vergleichsbilder](docs/streckenwelten/README.md) stammen aus dem WebGL-Renderer des Spiels. Der Client erzeugt die Modelle, Oberflächen und Schilder in `client/graphics/worlds/` aus Geometrien, Shadern und selbst gezeichneten Schriftzügen. Für die Aufnahmen verwendet `tests/browser/course_worlds.py` die Rennkamera mit einem simulierten Sportwagen.

Sämtliche Spielgrafiken und Audioquellen liegen im Projekt oder werden aus seinem Code reproduzierbar erzeugt. Der Browser lädt keine externen Schriften, Texturen, Modelle, Audiodateien oder WASM-Module.

Das achtsekündige Intro unter `client/media/first-lap.mp4` verwendet Aufnahmen aus `WorldView` mit dem Sportwagen, der Bauteilvorschau des Editors und den Strecken Neon Switchback, Skyport Rush und Palm Sprint. Die Fahrten basieren auf der Referenzfahrt aus `tests/browser/course_worlds.js`. Die Tonspur wurde für das Intro synthetisiert. `track-editor.webp` und `palm-grid.webp` stammen aus derselben Bildfolge.

`docs/Neon-Switchback-Regen.webp` und `docs/Palm-Sprint-Sonne.webp` sind Aufnahmen aus dem WebGL-Renderer in Chromium. Für die Aufnahmen wurden drei Fahrzeuge entlang der Streckenlinie positioniert und mit der Replay-Kamera auf Grafikstufe Hoch gezeigt.

`docs/Gefaelle-Sprung.webp` ist eine Zeitlupenaufnahme aus dem WebGL-Spielclient. Sie zeigt die simulierte Fahrt eines Sportwagens von der Ebene ins Gefälle.

Die Animation in `docs/Fahrphysik.webp` zeigt zwei mit der Spielsimulation berechnete Fahrten in einer eigens angelegten Teststrecke. Die Zeitlupe und die Anzeige der vier Radkontakte gehören zur Dokumentation.

`docs/Tablet-Cockpit.webp` ist eine Aufnahme eines laufenden Online-Rennens auf Palm Sprint in Chromium mit emulierter Touchbedienung.

`docs/Quest-Cockpit.webp` zeigt die beiden vom Spiel gerenderten Augenansichten auf Palm Sprint. Die Aufnahme entstand im Browser mit dem Quest-3-Testprofil von IWER. Die VR-Instrumente, das räumliche Menü und die Geräusche im Cockpit werden vom Projekt selbst erzeugt.

Die Rennhandschuhe entstehen bei aktivem Handtracking aus eigener Geometrie im Browser. Handgelenke und Fingerglieder des WebXR-Frames bestimmen die Form und Ausrichtung der Handschuhe. `docs/Quest-Handtracking.webp` zeigt beide Augenansichten beim Ausrichten des Lenkrads im Rallye-Auto auf Redrock Rally. Die Aufnahme stammt aus dem laufenden Spiel mit dem Quest-3-Emulator und simulierten Gelenkpositionen.
