# Grafik: Aufbau und Werkzeuge

Die Gestaltung steht in [ART-BIBLE.md](ART-BIBLE.md), Quellen und Lizenzen in [../ASSETS.md](../ASSETS.md).

## Bildaufbau

| Datei | Aufgabe |
| --- | --- |
| `client/render.js` | Kamera, Qualitätsstufen, Reihenfolge eines Bildes |
| `client/graphics/atmosphere.js` | Gemeinsame Licht-, Dunst- und Farbwerte (`air`) und ihre GLSL-Bausteine. Ersetzt die Lichtberechnung von Three.js in allen Standardmaterialien. |
| `client/graphics/day-night.js`, `sky-model.js`, `sky-probe.js` | Sonnenstand, physikalischer Himmel, Wolken, Spiegelung und Umgebungslicht aus demselben Himmel |
| `client/graphics/sun-shadow.js` | Zwei Schattenkarten: scharf bis 67 m vor dem Auto, weit für Bäume und Bauten bis 213 m |
| `client/graphics/lamplight.js` | Alle Lampen einer Strecke in einer Lichtkarte von oben |
| `client/graphics/frame-chain.js` | HDR-Bild, Umgebungsverdeckung, Bloom, Tempounschärfe, Tonwertkurve |
| `client/graphics/layers.js` | Fotografierte Oberflächen je Strecke in zwei Textur-Arrays (`p.stack`) |
| `client/graphics/road-material.js`, `ground-material.js`, `prop-material.js`, `worlds/surfaces.js` | Strasse, Gelände, Streckenbauteile, Bauten und Fels |
| `client/graphics/flora.js`, `turf.js`, `backdrop.js` | Pflanzen als Modell oder Karte, Grasbüschel, ferne Landschaft |
| `client/graphics/car-model.js`, `cars.js`, `car-lod.js` | Autos aus GLB-Teilen, Lack, Glas, Räder, Fernmodelle |
| `client/graphics/course.js`, `parts.js` | Fahrbahn, Curbs und Stützen; Hindernisse, Bodenfelder, Tore und Anzeigen in den Kollisionsmassen aus `shared/physics.js` |
| `client/graphics/scenery.js`, `worlds/free-build.js` | Himmel, Meer und Fernsicht; Umgebung für Editor und eigene Strecken |
| `client/graphics/garage.js` | Werkstatthalle mit Drehscheibe und spiegelndem Boden |
| `client/graphics/motion.js`, `rain.js`, `tyre-marks.js` | Rauch, Staub, Steinchen, Funken, Tempolinien, Regen, Gischt und Reifenspuren |
| `client/graphics/assets.js`, `assets.worker.js` | Lädt KTX2 und GLB und entpackt sie in einem Worker |
| `client/graphics/course-files.js` | Liste aller Dateien einer Strecke und eines Autos. Das Menü lädt damit die gewählte Strecke vor. |

Licht wird nie in Texturen gebacken. Gebacken sind nur Formen: Relief, Hohlräume, Pflanzenansichten. Einzige Ausnahme ist die Garage. Ihre Lampen
bewegen sich nie, darum rechnet `garage.js` das Licht der Halle beim Öffnen einmal pro Eckpunkt aus.

## Nah und fern

Was am Strassenrand steht, darf beim Heranfahren weder aufploppen noch die Helligkeit wechseln. Dafür gelten vier Regeln:

- **Kleinteile wachsen.** `b.detail()` und `b.graded()` ohne Fernmodell lassen ihre Teile auf den letzten 22 % der Sichtweite schrumpfen
  (`worlds/growing.js`). Wie weit man sie sieht, steht je Qualitätsstufe in `sight` in `worlds/batch.js`. Grosse Teile bleiben länger, auch wenn die
  Strecke eine kürzere Distanz verlangt. Die Liste nimmt jedes Teil einen Schritt (`stride`) früher auf, als es zu wachsen beginnt. Eigene Materialien
  über `b.skin()` müssen `growing` ebenfalls einbauen.
- **Pflanzenkarten leuchten wie ihr Modell.** Die Tabelle `cards` in `flora.js` gleicht Karte und Modell für jede Art und beide Ausführungen ab. Nach
  Änderungen an Blattfarben, Modellen oder Licht zeigt `tests/browser/plant_light.py`, ob beide noch zusammenpassen.
- **Gras dünnt aus.** `turf.js` legt vier Felder übereinander. Jedes Büschel hat eine eigene letzte Distanz bis 127 m und sinkt dort in die Farbe des
  Bodens ein.
- **Schatten wechseln weich.** Die scharfe Karte geht auf ihrem letzten Drittel in die weite über. Wer `near` in `sun-shadow.js` vergrössert, muss
  auch `shadowSize` in `render.js` anheben, sonst werden die Schatten am Auto grob.

## Leichte Ausführung

Auf Touchgeräten, in der VR-Brille und auf der Stufe Niedrig setzt `p.store.light` überall die leichte Ausführung: halbe Texturgrösse, die
vereinfachten Automodelle (`lean`), Bäume als Karten und das Shader-Define `LEAN` mit weniger Texturzugriffen. Himmelslicht, Tonwertkurve
und Lichtkarte bleiben. HDR-Kette, Umgebungsverdeckung und Bloom entfallen. Die Bremslichter verwenden dort das eigene Material `carLamp`. Die Wahl
fällt beim Aufbau der Ansicht. Wer die Stufe mitten im Rennen wechselt, bekommt die andere Texturgrösse erst beim nächsten Rennen.

„Automatisch“ beginnt am Desktop auf Mittel. Zeichnet der Browser ohne Grafikchip, wählt `startQuality()` in `client/render.js` gleich die leichte
Ausführung. Der Prozessor baut dort jeden Shader bis zu einer Sekunde lang, und auf Mittel wären es vor dem Start deutlich mehr
(58 statt 37 auf Palm Sprint).

## Start ohne Ruckeln

Das Menü lädt im Hintergrund die Dateien der gewählten Strecke und des gewählten Autos samt Entpacker (`warmCourse`), ausser der Browser meldet
einen Datensparmodus. Ab dem ersten Buchstaben der Namenseingabe lädt es Palm Sprint für die erste Fahrt. Beim Blättern folgt eine Strecke erst, wenn sie gut eine
Sekunde stehen bleibt. Offline erscheinen deshalb nur die schon geladenen Strecken und Autos vollständig, alle übrigen mit ihren einfachen Ersatzformen.

Jede lokale Fahrt wartet auf ihre Welt, auch Zeitfahren, Probefahrt und ein fortgesetztes Rennen. So lange bleibt der Ladebildschirm mit dem
Streckenbild stehen. `client/play.js` zeichnet dahinter weiter, bis alle Texturen und Modelle da sind. Kommen zwölf Sekunden lang keine Daten an,
oder dauert es länger als 60 Sekunden, beginnt die Fahrt mit den Ersatzformen. Danach übersetzt `view.prepareGrid()` alle Shader der Szene, auch die
für Regen, Gischt, Rauch und Bremslichter. Uhr und Countdown laufen erst, wenn `view.gridReady()` die fertigen Programme meldet. Neue Effekte müssen
dort schon in der Szene stehen, sonst übersetzt der Browser ihre Shader mitten in der Fahrt. Onlinerennen folgen der Uhr des Servers und warten nicht.

Im Editor bringt eine andere Welt oder ein neues Bauteil ebenfalls neue Shader mit. `view.hold()` behält dort das letzte Bild, bis sie
übersetzt sind. Browser ohne `KHR_parallel_shader_compile` bearbeiten einen Shader pro Bild, damit die Bedienung nicht stehen bleibt.

## Eine Strecke gestalten

Jede eingebaute Strecke hat eine Datei in `client/graphics/worlds/`. Sie bekommt einen `WorldBatch` `b`.
Masse in Metern, Farben als sRGB-Hexwert. `b.site(x, y, z, yaw)` setzt den lokalen Ursprung.

- `b.box(farbe, x, y, z, breite, höhe, tiefe, finish, yaw)` und `b.shape(form, farbe, x, y, z, sx, sy, sz, ry, rx, rz, finish)`.
  Formen: `box`, `pole`, `taper`, `disc`, `cone`, `leaf`, gescannte Felsen `boulder0`–`boulder3` und `crag0`, `crag1`
  (Einheitswürfel), dazu eigene Geometrien über `b.p.geometries.set(name, geometrie)`.
- Finishes stehen in `worlds/surfaces.js`: `matte`, `concrete`, `metal`, `glass`, `windows`, `office`, `stone`, `planks`, `roof`,
  `brick`, `paving`, `light` und weitere. `windows` und `office` zeichnen Räume mit Tiefe hinter jeder Scheibe.
- `b.plant(art, x, y, z, höhe, { variants, warm })` mit `fir`, `leaf`, `palm`, `bush`, `quiver`.
- `b.detail(zeichnen, meter)` blendet Kleinteile in der Ferne aus, `b.graded(meter, nah, fern)` wechselt auf ein leichteres Modell mit gleichem Umriss.
- `b.lamp(farbe, x, y, z, stärke, reichweite)` wirft Licht ohne sichtbare Quelle. Alles mit Finish `light` leuchtet von selbst.
- `b.clear(x, z, breite, tiefe)` prüft den Abstand zu allen Fahrbahnen, `b.ground(x, z)` liefert die Geländehöhe (nur Canyon).
- Lichtstimmung, Dunst und Farbkurve: `worlds/looks.js`. Gelände: Regeln in `ground-material.js`, Grasbüschel in `embankments.js`.

## Assets bauen

Quellen liegen in `assets-src/`, fertige Dateien in `client/assets/`. Der Client lädt nur lokale Dateien.

```bash
npm ci --prefix tools/assets
```

```bash
pip install -r tools/assets/requirements.txt
```

| Skript in `tools/assets/` | Ergebnis |
| --- | --- |
| `fetch.py` | lädt die CC0-Rohdaten aus `sources.json` nach `assets-src/raw/` (nicht im Repo) und prüft ihre Prüfsummen |
| `textures.py`, `skies.py` | kachelbare Oberflächen und Wolken |
| `plants.py`, `rocks.py` | Pflanzen- und Felsmodelle mit Fernansichten |
| `terrain.py alps\|desert\|volcano\|coast` | ferne Landschaften mit Erosion, Relief und Baumbestand |
| `canyon.py`, `lava.py` | Sandsteinfelsen samt Kakteen für Redrock Rally, Lavakruste für Caldera Rift |
| `cars.py sport …` | Autos aus Formeln, mit Fern- und Leichtmodell |
| `encode.mjs [filter]` | KTX2 und GLB mit Meshopt, dazu `asset-manifest.js` |

`carkit.py` und `sculpt.py` sind der Baukasten für `cars.py`. `lathe()` richtet Drehkörper selbst nach aussen. Für Becher und Rohre, in die man
hineinsieht, gibt es `hollow=True`.

Jede Textur gibt es zusätzlich in halber Auflösung (`.m.ktx2`) für Mobil und VR.

Alle Oberflächen einer Strecke liegen als Ebenen in einem gemeinsamen Textur-Array und müssen deshalb gleich gross sein.
`tests/asset-files.test.js` prüft das. Fehlt eine Datei oder passt sie nicht, bleibt der einfarbige Platzhalter stehen und die Konsole
meldet `Kept the placeholder of …`.

## Bilder und Intro neu aufnehmen

Wenn sich das Aussehen einer Strecke oder eines Autos ändert, zeigen diese Skripte wieder den aktuellen Stand. Sie brauchen einen laufenden
Vite-Server (`npm run dev`), Playwright mit Chromium, Pillow und für das Intro ffmpeg.

| Skript | Ergebnis |
| --- | --- |
| `tests/browser/course_worlds.py ORDNER --briefings public/assets/previews` | acht Briefingbilder |
| `tools/media/garage.py` | `docs/Fahrzeuggarage.webp` |
| `tools/media/scenes.py` | Regen, Sonne, Tag und Nacht, Sprung und Streckenübersicht in `docs/` |
| `tools/media/intro.py ORDNER` | Intro und zwei Standbilder in `client/media/`, die Tonspur bleibt |
