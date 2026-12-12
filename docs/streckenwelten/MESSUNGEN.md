# Test der Streckenwelten

[21 Bildpaare aus der Rennkamera](README.md) · [Abnahmeprotokoll des Spiels](../../TESTING.md)

## Was wurde gemessen?

Beide Stände liefen lokal in Chromium 156.0.8078.79 unter Linux auf demselben Intel Xeon Platinum 8573C. Der Container konnte die Rechenzeit von vier CPU-Kernen nutzen. Der Browser verwendete WebGL 2 mit ANGLE und SwiftShader. Der Ausgangsstand ist [112e7d7](https://github.com/Maxiremusik/Build-and-race/tree/112e7d7).

**Alle drei Profile verwenden Software-Rendering.** Die Messung erlaubt einen Vergleich der beiden Spielstände auf diesem Rechner. Für eine Gaming-Grafikkarte, ein physisches Mobilgerät und eine echte Meta Quest 3 fehlen Messungen. Insbesondere lassen sich weder der Komfort im Headset noch die auf einem Gerät sichtbaren Ruckler aus der Emulation ableiten.

| Profil | Einstellungen |
| --- | --- |
| Desktop | 640 × 360, Mittel, Schatten mit 1024 × 1024 Texeln |
| Desktop auf Hoch | Palm Sprint bei 640 × 360, Schatten mit 2048 × 2048 Texeln, Farbkorrektur und Lichtschein |
| Mobil | Touch-Emulation, 800 × 360 CSS-Pixel, 600 × 270 Zeichenfläche, Niedrig |
| Quest 3 | IWER 2.8.0, WebXR im Modus „Ausgewogen“, zwei Augen, Browserfenster 640 × 340 vor dem VR-Start |

Der Referenzfahrer fährt den Sportwagen bei klarem Wetter vom Start bis ins Ziel. Pro Strecke öffnet der Test eine neue Seite mit einem eigenen WebGL-Kontext. **Laden** umfasst `setTrack` bis zum ersten fertigen Bild einschliesslich der Shader-Kompilierung. Der Browserstart, Downloads, die Vorbereitung der Fahrt und die Erstellung des WebGL-Kontexts liegen ausserhalb dieser Zeit.

Nach drei weiteren Aufwärmbildern zeichnet der Renderer 48 über die Fahrt verteilte Bilder. Für jedes davon setzt der Test die Verfolgerkamera zurück und übernimmt die Uhrzeit des jeweiligen Simulationsschritts. In VR kommt die Cockpitansicht zum Einsatz. Ein synchrones `readPixels` schliesst die Zeichenarbeit ab. **Bilder/s** ergibt sich aus 1000 geteilt durch die mittlere Bildzeit in Millisekunden. **p95** ist die Bildzeit, die 95 Prozent der Stichprobe nicht überschreiten. Als **Spitzen** zählen Bilder mit mehr als der doppelten Medianzeit desselben Laufs. Die kurzen Stichproben reagieren auf die Auslastung des Rechners. Auch ohne solche Spitzen kann die Ausgabe langsam sein.

## Ergebnisse im Überblick

Die Werte sind arithmetische Mittel der sieben Strecken. Jede Strecke zählt gleich viel. Die Spalte „Laden“ zeigt die Änderung der Zeit bis zum ersten fertig gezeichneten Bild. Bei den Spitzen sind die einzelnen Ausreisser über alle sieben Fahrten zusammengezählt.

| Profil | Bilder/s vorher → nachher | Laden | Dreiecke je Bild | Spitzen vorher → nachher |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 2,43 → 2,78 | +115 ms | −3,1 % | 0 → 0 |
| Mobil | 3,42 → 4,21 | +80 ms | −22,1 % | 0 → 1 |
| Quest 3 in IWER | 1,64 → 1,96 | −23 ms | −21,5 % | 6 → 0 |

Am deutlichsten zeigt sich der Unterschied im Ringtunnel von Midnight Express. Dort waren neben dem Tunnel auch die Rückseiten der darüberliegenden Bahnhofsfassaden aufwendig zu zeichnen. Die geschlossenen Teile verwenden jetzt eine einfachere Beleuchtung und zeichnen nur die Vorderseiten. Im Stereotest sank die p95-Bildzeit der Strecke von 1.541 auf 598 ms.

Im Mobilprofil von Neon Switchback lag eine Bildzeit bei 605 ms. Bei zwei Wiederholungen auf beiden Ständen traten auf dem alten Stand keine Spitzen auf. Der neue Stand hatte im zweiten Lauf eine Spitze von 507 ms an einer anderen Position und im dritten keine. Die drei p95-Werte betrugen vorher 396, 395 und 391 ms, nachher 496, 390 und 342 ms. Die Tabellen enthalten den ersten Lauf, die CSV-Datei zusätzlich beide Wiederholungen. Aus den einzelnen Spitzen lässt sich keine regelmässig stockende Kurve ableiten.

## Entscheidung nach Palm Sprint

Den Anfang machte eine komplette Runde auf Palm Sprint. Ihr erster Test fand vor der Arbeit an den sechs weiteren Strecken statt. Dabei stieg der Durchsatz auf dem Desktop von 2,62 auf 2,75 Bilder/s, im Mobilprofil von 3,58 auf 4,15 und in Stereo von 1,65 auf 1,98. Das erste Bild dauerte 1,71 → 1,93 s, 1,45 → 1,46 s bzw. 2,09 → 2,15 s. Die folgenden Tabellen zeigen die separate Schlussmessung mit allen sieben Umgebungen im Client.

Bei **Hoch** spiegelt eine zweite Kamera die Küste im Meer. Der erste Entwurf zeichnete dafür die ganze Szene noch einmal. Die endgültige Version beschränkt sich auf Himmel und Küstenkulisse. Das reduzierte den Aufwand auf Palm Sprint von durchschnittlich 90 auf 73 Zeichenaufrufe je Bild. Sobald die Strasse nass ist, nutzt der Asphalt denselben Spiegelpuffer. In VR und auf den Stufen Niedrig und Mittel entfällt dieser zweite Durchlauf.

Gegenüber dem Ausgangsstand kostet die Spiegelung auf Hoch weiter Rechenzeit. Der Durchsatz sank von 2,33 auf 2,08 Bilder/s, die Zeit bis zum ersten Bild stieg von 1,89 auf 2,75 s. **Ultra bleibt zurückgestellt**, bis auf einem leistungsstarken PC genügend Reserven für zusätzliche Effekte gemessen sind.

## Messwerte je Strecke

Jede Zelle zeigt den bisherigen Stand → die neuen Streckenwelten. Zeichenaufrufe und Dreiecke sind Durchschnittswerte je Bild einschliesslich aller Renderdurchläufe. Bei WebXR sind beide Augen enthalten.

### Desktop

| Strecke | Bilder/s | Laden (s) | p95 (ms) | Spitzen | Zeichenaufrufe | Dreiecke (Tsd.) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Palm Sprint | 2,62 → 2,76 | 1,71 → 1,92 | 484 → 459 | 0 → 0 | 59 → 64 | 140,2 → 143,9 |
| Tidal Viaduct | 2,66 → 3,25 | 1,74 → 1,58 | 488 → 391 | 0 → 0 | 58 → 64 | 131,8 → 108,4 |
| Neon Switchback | 2,53 → 2,60 | 1,59 → 1,91 | 543 → 501 | 0 → 0 | 51 → 58 | 109,3 → 124,4 |
| Midnight Express | 2,30 → 2,85 | 1,45 → 1,61 | 645 → 456 | 0 → 0 | 52 → 54 | 134,8 → 118,8 |
| Redrock Rally | 2,36 → 2,85 | 1,58 → 1,84 | 535 → 425 | 0 → 0 | 57 → 62 | 132,6 → 127,8 |
| Summit Run | 2,43 → 2,79 | 1,55 → 1,57 | 505 → 489 | 0 → 0 | 56 → 61 | 158,5 → 144,0 |
| Caldera Rift | 2,12 → 2,36 | 1,86 → 1,85 | 585 → 549 | 0 → 0 | 62 → 65 | 191,2 → 199,7 |

### Mobil mit Touch-Emulation

| Strecke | Bilder/s | Laden (s) | p95 (ms) | Spitzen | Zeichenaufrufe | Dreiecke (Tsd.) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Palm Sprint | 3,58 → 4,33 | 1,45 → 1,48 | 362 → 302 | 0 → 0 | 36 → 37 | 104,9 → 76,8 |
| Tidal Viaduct | 3,60 → 4,96 | 1,41 → 1,25 | 357 → 275 | 0 → 0 | 36 → 37 | 99,7 → 59,1 |
| Neon Switchback | 3,46 → 3,57 | 1,17 → 1,47 | 396 → 496 | 0 → 1 | 32 → 33 | 82,5 → 64,7 |
| Midnight Express | 3,25 → 4,22 | 1,10 → 1,30 | 479 → 343 | 0 → 0 | 33 → 32 | 96,4 → 67,5 |
| Redrock Rally | 3,55 → 4,46 | 1,28 → 1,33 | 370 → 276 | 0 → 0 | 33 → 35 | 81,9 → 69,3 |
| Summit Run | 3,50 → 4,47 | 1,18 → 1,17 | 363 → 284 | 0 → 0 | 33 → 33 | 95,8 → 79,6 |
| Caldera Rift | 3,00 → 3,43 | 1,35 → 1,48 | 410 → 369 | 0 → 0 | 37 → 38 | 114,9 → 109,5 |

### Quest 3 in IWER

| Strecke | Bilder/s | Laden (s) | p95 (ms) | Spitzen | Zeichenaufrufe | Dreiecke (Tsd.) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Palm Sprint | 1,65 → 1,98 | 2,09 → 2,21 | 693 → 591 | 0 → 0 | 91 → 92 | 216,5 → 159,9 |
| Tidal Viaduct | 1,55 → 2,15 | 2,03 → 1,91 | 788 → 564 | 0 → 0 | 89 → 90 | 205,8 → 124,3 |
| Neon Switchback | 1,72 → 1,97 | 1,75 → 2,03 | 697 → 606 | 0 → 0 | 82 → 84 | 171,7 → 136,0 |
| Midnight Express | 1,34 → 1,98 | 2,23 → 1,78 | 1541 → 598 | 6 → 0 | 83 → 81 | 199,2 → 141,2 |
| Redrock Rally | 1,78 → 1,95 | 1,83 → 1,90 | 672 → 602 | 0 → 0 | 86 → 89 | 170,6 → 145,4 |
| Summit Run | 1,80 → 1,98 | 1,87 → 1,86 | 667 → 611 | 0 → 0 | 84 → 85 | 198,0 → 165,6 |
| Caldera Rift | 1,61 → 1,76 | 2,01 → 1,97 | 724 → 685 | 0 → 0 | 92 → 94 | 236,5 → 225,8 |

### Palm Sprint auf Hoch

| Strecke | Bilder/s | Laden (s) | p95 (ms) | Spitzen | Zeichenaufrufe | Dreiecke (Tsd.) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Palm Sprint | 2,33 → 2,08 | 1,89 → 2,75 | 517 → 619 | 0 → 0 | 61 → 73 | 140,2 → 202,8 |

[Einzelne Bildzeiten in Millisekunden](bildzeiten.csv)

## Durchgehende Fahrten

Die [Testseite für Geräte](../../tests/browser/course_worlds.html) lief zusätzlich im selben Chromium mit SwiftShader. Auf Palm Sprint kamen alle vier Profile zum Einsatz. Auf Neon Switchback und Midnight Express wurden die beiden Profile mit auffälligen Bildzeitspitzen wiederholt. Jeweils eine vollständige Runde auf dem Ausgangsstand und eine mit den neuen Welten liefen nacheinander, ohne parallele Browsertests.

Hier folgt die Kamera dem Fahrzeug ohne Zurücksetzen und es gibt kein synchrones Auslesen von Pixeln. Die Seite misst den zeitlichen Abstand zwischen zwei Aufrufen des Renderers. Alle Spalten zeigen vorher → nachher. Der erste Abstand umfasst das Laden und die erste Darstellung. Die folgenden Abstände ergeben die Bildrate und die p95-Zeit. Eine Spitze dauert länger als das Doppelte des jeweiligen Medians. Der letzte Wert zeigt die längste Pause und den gefahrenen Weg am Ende dieser Pause. Diese Messung erfasst auch Wartezeiten des Browsers. Der Vergleich gilt jeweils innerhalb derselben Tabelle.

| Strecke und Profil | Bilder/s | Erster Abstand (ms) | p95 (ms) | Spitzen / Bilder | Längste Pause (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Palm Sprint · Desktop | 2,48 → 2,67 | 1.057 → 1.214 | 752 → 767 | 11 / 222 → 16 / 239 | 1.466 bei 44 m → 1.564 bei 42 m |
| Palm Sprint · Mobil | 3,42 → 4,19 | 1.532 → 1.444 | 593 → 448 | 19 / 306 → 17 / 375 | 1.128 bei 74 m → 876 bei 34 m |
| Palm Sprint · WebXR | 1,59 → 1,89 | 2.056 → 2.152 | 1.296 → 1.085 | 14 / 142 → 10 / 169 | 1.498 bei 133 m → 1.368 bei 123 m |
| Palm Sprint · Desktop auf Hoch | 2,22 → 1,98 | 1.013 → 1.200 | 841 → 1.133 | 8 / 200 → 13 / 178 | 1.570 bei 46 m → 1.580 bei 46 m |
| Neon Switchback · Mobil | 3,27 → 4,07 | 745 → 1.104 | 568 → 510 | 10 / 336 → 21 / 418 | 1.587 bei 1.610 m → 1.024 bei 39 m |
| Midnight Express · WebXR | 1,57 → 1,74 | 2.167 → 2.270 | 1.263 → 1.069 | 9 / 166 → 6 / 184 | 2.008 bei 136 m → 1.236 bei 1.289 m |

Auf Palm Sprint stieg der Durchsatz auf der Grafikstufe Mittel. Gleichzeitig nahm der Anteil langer Abstände von 5,0 auf 6,7 Prozent zu. Auf Hoch lag die längste Pause auf beiden Ständen nach 46 m. Die neue Version lieferte in diesem Profil wie schon bei den einzeln ausgelesenen Bildern rund 11 Prozent weniger Bilder pro Sekunde.

Auf Neon Switchback im Mobilprofil stieg der Anteil der Spitzen von 3,0 auf 5,0 Prozent. Die längste Pause fiel von 1,59 auf 1,02 s, die p95-Zeit sank ebenfalls. Die Schwelle für eine Spitze hängt vom Median der jeweiligen Fahrt ab. Bei schnellerer Ausgabe können daher auch kürzere Pausen als Spitzen zählen.

Auf Midnight Express in WebXR dauerte die längste Pause im Ausgangsstand 2,01 Sekunden und lag im Ringtunnel bei 136 m. Mit den neuen Welten dauerte die längste Pause 1,24 Sekunden und lag viel später auf der Strecke. In dieser Runde sank auch die p95-Zeit von 1.263 auf 1.069 ms. Die Emulation erlaubt keine Aussage darüber, ob eine solche Pause im Headset sichtbar wäre.

## Cockpit in WebXR

In einem separaten Test mit Cockpitinstrumenten und Streckenkarte zählte `tests/browser/xr_budget.py` die an WebGL übergebenen Zeichenaufrufe. Die Werte umfassen beide Augen im Profil „Ausgewogen“. Die Aufstellung der Fahrzeuge ist pro Strecke für beide Stände gleich. Die letzte Spalte zählt die Dreiecke mit sieben nahen Gegnern. Alle Spalten zeigen vorher → nachher.

| Strecke | Allein | 7 nahe Gegner | 7 entfernte Gegner | Dreiecke im nahen Achterfeld |
| --- | ---: | ---: | ---: | ---: |
| Palm Sprint | 106 → 102 | 268 → 264 | 134 → 130 | 319.346 → 255.600 |
| Tidal Viaduct | 96 → 100 | 258 → 262 | 124 → 128 | 307.188 → 225.228 |
| Neon Switchback | 106 → 108 | 268 → 270 | 134 → 136 | 274.344 → 241.228 |
| Midnight Express | 108 → 110 | 270 → 272 | 136 → 138 | 302.904 → 245.736 |
| Redrock Rally | 98 → 100 | 260 → 262 | 126 → 128 | 272.754 → 245.894 |
| Summit Run | 94 → 98 | 256 → 260 | 122 → 126 | 299.134 → 270.390 |
| Caldera Rift | 110 → 116 | 272 → 278 | 138 → 144 | 339.674 → 330.224 |

Gegenüber dem Ausgangsstand reichte der Renderer in der nahen Achtergruppe auf allen sieben Strecken weniger Dreiecke ein. Auf Palm Sprint sank auch die Zahl der Zeichenaufrufe um vier. Bei den anderen sechs Strecken kamen je Stereobild zwei bis sechs Aufrufe hinzu.

## Zeitfahren im Browser

Jede Fahrt begann über die Streckenauswahl im Race Hub in einer eigenen Chromium-Sitzung auf Niedrig mit wechselhaftem Wetter. Ein lokaler Playwright-Test ersetzte die Steuereingaben durch `makeCourseDriver` aus `tests/support/course-driver.js`. Das Spiel berechnete die Fahrt, zeichnete die jeweilige Kulisse und speicherte den Ghost. Der lokale Server bestätigte den Streckenrang. Auf jeder Strecke passierte der Sportwagen die vier Checkpoints in der richtigen Reihenfolge, erreichte das Ziel ohne Respawn und speicherte fünf Abschnittszeiten.

| Strecke | Zeit | Gespeicherte Ghost-Positionen |
| --- | ---: | ---: |
| Palm Sprint | 1:29,41 | 896 |
| Tidal Viaduct | 1:35,91 | 961 |
| Neon Switchback | 1:42,67 | 1.028 |
| Midnight Express | 1:45,04 | 1.052 |
| Redrock Rally | 1:38,07 | 982 |
| Summit Run | 1:58,39 | 1.185 |
| Caldera Rift | 2:44,30 | 1.644 |

## Fahrbetrieb und Kompatibilität

- `node --test tests/courses.test.js tests/course-worlds.test.js` fährt die Hauptstrecken und die Liefergasse von allen acht Startplätzen ab. Die neuen Tests prüfen unter anderem die Abstände der Modelle zu den Fahrbahnzellen, einschliesslich der bewegten Teile zu elf Zeitpunkten. Beim Zurückspulen kehren die Fahrzeuge der Kulisse zur gleichen Position zurück. Ein Vergleich der Fahrbahn auf sieben Bauteiltypen prüft zusätzlich, dass die bisherigen Geometriedaten mit und ohne die neuen Oberflächen identisch sind.
- Beim Bildvergleich prüft `--compare` zusätzlich die Sichtlinie zwischen der Karosserie und der nahen und weiten Verfolgerkamera. Die sieben Hauptrouten und die Liefergasse liefern zusammen 104.032 Kamerapositionen. Statische Modelle werden in jedem 60-Hz-Schritt geprüft, bewegte alle sechs Schritte. Die Prüfung nutzt die umschliessenden Boxen der Modelle. Der Kamerastrahl traf auf keine dieser Boxen.
- Auf Niedrig wurden bei Nacht und Regen 41 weitere Stellen aus der Verfolgerkamera geprüft, darunter die Liefergasse, die Ausfahrten der Tunnel, die Landungen und die Hochbrücken. Fahrbahnränder und Checkpoints blieben in diesen Bildern sichtbar. Im gebauten Client starteten alle sieben Strecken im Zeitfahren mit Regen auf Hoch. Der Sportwagen reagierte überall auf die Tastatur. Diese Stichproben ergänzen die Prüfung der Sichtlinien.
- `tests/browser/hub.py` öffnete alle sieben Briefings mit den neuen Bildern und startete ein Rennen zu zweit auf Midnight Express. `custom_course.py` prüfte den Import und den gemeinsamen Start einer eigenen Strecke. Mit `unified_leaderboard.py` liessen sich eine frühere Bestzeit und ein aktueller Rivale in derselben Rangliste vergleichen, die alte Fahrt abspielen und als Ghost herausfordern.
- `ghost_competition.py` prüfte das lokale Speichern einer Fahrt ohne Verbindung, das spätere Übermitteln und die Anzeige des Ghosts im normalen Rennen. Bei `online_ghost.py` lief der erste Versuch mit einem zweiten WebGL-Test gleichzeitig und wartete vergeblich auf den Verbindungswechsel. Im separaten Durchlauf mit zwei Gästen wurde eine schnellere Fahrt trotz eines Verbindungsabbruchs gewertet. Der vollständige Ghost blieb erhalten.
- `community.py` prüfte mit zwei Browserprofilen auf einem lokalen Testserver den Entwurf, die Veröffentlichung und Bewertung einer eigenen Strecke sowie ein gemeinsames Rennen. `leaderboard.py` prüfte die Wiedergabe mit Pause und Zeitsprüngen. `offline.py` startete ein Einzelrennen und ein Zeitfahren mit abgeschalteter Verbindung.
- Für jede der sieben Strecken lief `node scripts/course-network-acceptance.js <Strecken-ID>` mit acht WebSocket-Clients. In allen 56 Fahrten erreichten die Fahrer die vier Checkpoints und das Ziel ohne Respawn. Alle acht Clients eines Rennens sahen dieselbe Wertung. Der Server lieferte jedem Fahrer seine persönliche Zeit. In der Serverstatistik gab es auf Summit Run einen ausgelassenen Simulationsschritt, bei den anderen Rennen keinen.
- In einem weiteren Rennen auf Palm Sprint steuerte der Referenzfahrer vier unabhängige WebSocket-Clients. Ein fünfter Client trat über den Race Hub als Zuschauer bei. Chromium zeichnete die Rennszene mit allen vier Fahrzeugen und der neuen Hafenkulisse. Die Fahrer passierten jeden Checkpoint und erreichten das Ziel ohne Respawn. Die angezeigte Reihenfolge entsprach der Serverwertung aller vier Clients.
- `tests/browser/weather.py` prüft auf Palm Sprint den Wechsel von klar zu Regen und zurück. Im trockenen Hafen berücksichtigt die Spiegelkamera die Küste. Bei Regen gehört die Reflexion der Fahrbahn. Auf Mittel und in einer trockenen Editorkopie bleibt die Spiegelkamera aus.
- `tests/browser/xr_budget.py` prüft bei zwei Augen den eigenen Wagen allein, mit sieben nahen und mit sieben weiter entfernten Gegnern. `tests/browser/render_resources.py` wechselt in sieben Durchgängen zwischen einem Editor mit 500 Teilen und den offiziellen Strecken. Die Zahl der Geometrien, Texturen und Programme blieb in den letzten drei Durchgängen je Strecke konstant. Je nach Strecke waren es 44 bis 54 Geometrien, 15 bis 17 Texturen und 28 bis 30 Shaderprogramme.
- Die Auswahl der Kulisse verlangt im Client die offizielle ID und die passende Streckenversion. Editorkopien, Community-Strecken und geänderte Layouts mit alter ID behalten ihre bisherige Umgebung. Ein zusätzlicher Bildtest hat alle sieben Layouts ohne offizielle ID geladen. Bei der ersten Vergleichsposition jeder Strecke waren die WebP-Dateien der beiden Stände auf Niedrig mit 740 × 420 CSS-Pixeln bytegleich. Der Server und die gemeinsame Simulation bleiben unverändert.

## Messung wiederholen

Voraussetzungen sind Node 24, `npm ci`, Playwright für Python und ein installiertes Chromium mit WebGL 2. Für die VR-Emulation kann IWER getrennt vom Spiel installiert werden. Für einen direkten Vergleich beide Vite-Server starten und die Messreihen nacheinander laufen lassen. Alle Aufrufe von `course_worlds.py` verwenden das Skript aus dem neuen Stand.

```sh
# In einem Terminal den Ausgangsstand in einem neuen temporären Ordner bereitstellen
alt=$(mktemp -d)
git archive 112e7d7 | tar -x -C "$alt"
cp tests/browser/course_worlds.html tests/browser/course_worlds.js "$alt/tests/browser/"
cp tests/support/course-cameras.js "$alt/tests/support/"
npm ci --prefix "$alt"
(cd "$alt" && node_modules/.bin/vite --host 127.0.0.1 --port 5174 --strictPort)
```

```sh
# Den neuen Stand in einem zweiten Terminal starten
npm run dev
```

```sh
# In einem dritten Terminal die Bildpaare prüfen und Messdaten erfassen
ausgabe=$(mktemp -d)
npm install --prefix "$ausgabe" --no-save iwer@2.8.0
export IWER_BUNDLE="$ausgabe/node_modules/iwer/build/iwer.min.js"
testlauf=tests/browser/course_worlds.py
BASE_URL=http://127.0.0.1:5174 python3 "$testlauf" "$ausgabe/vorher"
BASE_URL=http://127.0.0.1:5173 python3 "$testlauf" "$ausgabe/nachher" \
  --compare "$ausgabe/vorher" --briefings "$ausgabe/briefing"
for profil in desktop mobile quest
do
  BASE_URL=http://127.0.0.1:5174 python3 "$testlauf" "$ausgabe/vorher" --bench "$profil"
  BASE_URL=http://127.0.0.1:5173 python3 "$testlauf" "$ausgabe/nachher" --bench "$profil"
done
BASE_URL=http://127.0.0.1:5174 python3 "$testlauf" "$ausgabe/vorher" palm-sprint --bench desktop-high
BASE_URL=http://127.0.0.1:5173 python3 "$testlauf" "$ausgabe/nachher" palm-sprint --bench desktop-high
```

Für eine einzelne Strecke die ID direkt nach dem Ausgabeordner ergänzen, zum Beispiel `python3 tests/browser/course_worlds.py "$ausgabe/palm" palm-sprint --bench desktop-high`. Die JSON-Dateien enthalten je nach Modus Kameradaten oder Messwerte einschliesslich der einzelnen Bildzeiten. Die erzeugten WebP-Dateien im Ordner `briefing` entsprechen den Dateinamen unter `public/assets/previews/`.

### Runde auf dem Gerät

Die [lokale Testseite](../../tests/browser/course_worlds.html) ist nur im Entwicklungsserver enthalten. Sie spielt dieselben 60-Hz-Fahrzeugposen in Echtzeit ab und verwendet die übliche Kameraführung. Sie überträgt keine Ergebnisse. In der ausgelieferten Version gibt es diese Seite nicht.

1. Im selben Browser zuerst `http://localhost:5174/tests/browser/course_worlds.html` und danach `http://localhost:5173/tests/browser/course_worlds.html` öffnen. Für den Test auf einem anderen Gerät die beiden Server über die Entwicklungsumgebung erreichbar machen. WebXR braucht einen sicheren Kontext, etwa HTTPS oder eine USB-Portweiterleitung auf localhost.
2. Dieselbe Strecke und Grafikstufe wählen. Auf der Quest 3 **WebXR · Ausgewogen** wählen, im Sitzen nach vorne schauen und die Runde starten. Mit der Auswahltaste lässt sie sich jederzeit abbrechen.
3. Die Bildgrösse, das Gerätemodell, die Browser-Version und die Bildwiederholrate festhalten. Den Tab im Vordergrund lassen. Sichtbare Ruckler mit der Stelle auf der Strecke notieren und jede Runde mindestens dreimal wiederholen.
4. Nach dem Ziel zeigt die Seite die Abstände der Renderaufrufe. `firstIntervalMs` misst vom Start des Streckenaufbaus bis zum nächsten Bildaufruf. `fps`, `p95Ms` und `spikes` beziehen sich auf die anschliessende Fahrt. `maxMs` und `longestGapAtMetres` nennen die längste Pause und die Position, an der die Fahrt danach fortgesetzt wurde. Dieser Test läuft ohne synchrones Auslesen der Grafikkarte. Das Headset kann zusätzlich Zwischenbilder erzeugen, die der Test nicht erfasst.
