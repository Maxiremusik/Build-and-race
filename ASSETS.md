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
| 47 Texturen, Modelle und Himmelsaufnahmen von [Poly Haven](https://polyhaven.com) | CC0 1.0, einzeln mit Seite, Datei und Prüfsumme in `tools/assets/sources.lock.json`, Auswahl siehe unten |
| Basis Universal Transcoder (WASM) zum Entpacken der KTX2-Texturen | Binomial LLC, Apache 2.0, tools/assets/licenses/basis-universal.txt |
| meshoptimizer-Decoder zum Entpacken der GLB-Modelle | Arseny Kapoulkine, MIT, tools/assets/licenses/meshoptimizer.txt |
| Blender (bpy), NumPy, SciPy, Numba, glTF-Transform, ktx2-encoder, sharp | Nur für die Herstellung der Assets, nicht Teil des ausgelieferten Spiels |
| Caddy und Linux-Containerbasis | Offizielle Images, Lizenzen der enthaltenen Projekte gelten weiter |

Der Build erstellt `dist/licenses.txt` aus den Projekt- und Paketlizenzen. Die Datei ist über `/licenses.txt` und im Impressum erreichbar. Bei einem Update der mitgelieferten Bibliotheken auch diese Datei neu bauen und prüfen. Die [MIT-Lizenz](https://opensource.org/license/mit) und die [SIL OFL 1.1](https://openfontlicense.org/open-font-license-official-text/) verlangen die Weitergabe ihrer Hinweise.

Die Herstellungs- und Nutzungsnachweise von Mitwirkenden, Bildgenerator, Ton, Schriften und späteren Werbemitteln privat ablegen.

Die Streckenkarten verwenden die Menüillustration ihrer Umgebung oder ein eigenes Titelbild. Die acht Briefingbilder unter `public/assets/previews/` und die [Vergleichsbilder](docs/streckenwelten/README.md) stammen aus dem WebGL-Renderer des Spiels. Die Bauten in `client/graphics/worlds/` setzt der Client aus eigenen Geometrien, Shadern, den unten genannten Oberflächen und selbst gezeichneten Schriftzügen zusammen. Für die Aufnahmen verwendet `tests/browser/course_worlds.py` die Rennkamera mit einem simulierten Sportwagen.

Sämtliche Spielgrafiken und Audioquellen liegen im Projekt oder werden aus seinem Code reproduzierbar erzeugt. Der Browser lädt Modelle, Texturen und die beiden Decoder ausschliesslich vom eigenen Server, keine externen Schriften, Texturen, Modelle, Audiodateien oder WASM-Module.

## Modelle und Texturen

Alle fünf Autos sind eigene Entwürfe ohne Vorbild einer Marke. Ihre Formen stehen als Python-Quelltext in `tools/assets/coupes.py`, `opencars.py`, `carkit.py`, `sculpt.py` und `cars.py`. Das Gelände, die Berge und die Felsen entstehen in `tools/assets/terrain.py` und den benachbarten Skripten, Schilder und Leuchtreklamen zeichnet der Client selbst. Die Namen auf den Schildern sind erfunden.

Von Poly Haven stammen, alle unter CC0 1.0 und damit ohne Pflicht zur Namensnennung:

- Oberflächen: aerial_beach_01, aerial_grass_rock, aerial_rocks_02, asphalt_02, asphalt_track, burned_ground_01, clay_roof_tiles_02, cliff_side, concrete_floor_worn_001, concrete_tiles_02, concrete_wall_008, corrugated_iron_02, dark_rock, dry_ground_rocks, forest_ground_04, gravel_ground_01, leafy_grass, mountainside, red_brick_03, rock_face_03, roof_slates_02, snow_02, weathered_brown_planks, white_plaster_rough_01, withered_grass
- Pflanzen: fern_02, fir_sapling_medium, fir_tree_01, grass_medium_01, grass_medium_02, island_tree_01, quiver_tree_01, quiver_tree_02, searsia_burchellii, searsia_lucida, shrub_04, tree_small_02, wild_rooibos_bush
- Felsen: boulder_01, namaqualand_boulder_02, namaqualand_boulder_03, namaqualand_boulder_05, namaqualand_cliff_02, rock_07, rock_09
- Wolken: kloofendal_48d_partly_cloudy_puresky, qwantani_mid_morning_puresky

Die Rohdaten holt `python tools/assets/fetch.py` anhand der Sperrdatei. Die bearbeiteten Zwischenstände liegen in `assets-src/`, die ausgelieferten Dateien (GLB mit Meshopt, KTX2) unter `client/assets/`. Der Ablauf steht in [docs/GRAFIK.md](docs/GRAFIK.md).

Das achtsekündige Intro unter `client/media/first-lap.mp4` verwendet Aufnahmen aus `WorldView` mit dem Sportwagen, der Bauteilvorschau des Editors und den Strecken Neon Switchback, Skyport Rush und Palm Sprint. Die Fahrten basieren auf der Referenzfahrt aus `tests/browser/course_worlds.js`. Die Bilder zeichnet `tools/media/intro.py`. Die Tonspur wurde für das Intro synthetisiert. `track-editor.webp` und `palm-grid.webp` stammen aus derselben Bildfolge.

`docs/Neon-Switchback-Regen.webp`, `docs/Palm-Sprint-Sonne.webp`, `docs/Tag-und-Nacht.webp` und `docs/Streckenvorschau.webp` sind Aufnahmen aus dem WebGL-Renderer in Chromium. `tools/media/scenes.py` zeichnet sie neu. Für die ersten beiden wurden drei Fahrzeuge entlang der Streckenlinie positioniert und mit der Replay-Kamera auf Grafikstufe Hoch gezeigt.

`docs/Gefaelle-Sprung.webp` ist eine Zeitlupenaufnahme aus dem WebGL-Spielclient. Sie zeigt die simulierte Fahrt eines Sportwagens von der Ebene ins Gefälle und stammt ebenfalls aus `tools/media/scenes.py`.

Die Animation in `docs/Fahrphysik.webp` zeigt zwei mit der Spielsimulation berechnete Fahrten in einer eigens angelegten Teststrecke. Die Zeitlupe und die Anzeige der vier Radkontakte gehören zur Dokumentation.

`docs/Tablet-Cockpit.webp` ist eine Aufnahme eines laufenden Online-Rennens auf Skyport Rush in Chromium mit emulierter Touchbedienung.

`docs/Quest-Cockpit.webp` zeigt die beiden vom Spiel gerenderten Augenansichten auf Skyport Rush. Die Aufnahme entstand im Browser mit dem Quest-3-Testprofil von IWER. Die VR-Instrumente, das räumliche Menü und die Geräusche im Cockpit werden vom Projekt selbst erzeugt.

Die Rennhandschuhe entstehen bei aktivem Handtracking aus eigener Geometrie im Browser. Handgelenke und Fingerglieder des WebXR-Frames bestimmen die Form und Ausrichtung der Handschuhe. `docs/Quest-Handtracking.webp` zeigt beide Augenansichten beim Ausrichten des Lenkrads im Rallye-Auto auf Redrock Rally. Die Aufnahme stammt aus dem laufenden Spiel mit dem Quest-3-Emulator und simulierten Gelenkpositionen.
