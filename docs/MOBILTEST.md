# Mobile Rennen · Prüfung zu [#87](https://github.com/Maxiremusik/Build-and-race/issues/87)

## Messumgebung

Linux x86_64 auf AMD EPYC 9V74 mit vier CPU-Kernen als Containerlimit, Chromium 156.0.8078.79, ANGLE und SwiftShader, lokaler HTTP-Server auf Loopback ohne Bandbreitendrosselung. Alle Angaben stammen aus der **Emulation mit Software-WebGL**. Die Touchfolgen benutzen Chromium-Eingabeereignisse mit eigenen Kontakt-IDs. Das eingebettete Spiel verwendet ein lokales SDK-Testobjekt. Die Messung benötigt weder Konten noch Telemetrie.

Die Vergleichsmessungen stammen aus dem Stand `cf04220` vor der Integration von [#112](https://github.com/Maxiremusik/Build-and-race/pull/112). Die Aufnahmen der Testfahrt zeigen die aktualisierte Ergebnisansicht mit der Aktion „Schlag deinen Ghost“.

## Bedienung

| Fenster in CSS-Pixeln | Eingabe und Sprache | Bestanden |
| --- | --- | --- |
| 640 × 360, 667 × 330, 800 × 450, 907 × 510, 1024 × 576 | Touch, Deutsch, eingebettetes Spiel | Lobbyaktionen nach Scrollen, erreichbare Fahrfelder ab 48 × 48, keine verdeckten Pedale oder Ergebnisaktionen |
| 640 × 360 | Zwei Finger im Frame, linksseitige Pedale | Gas zur Bremse ohne Abheben, nur die Bremse markiert, Scrollposition der umgebenden Seite unverändert |
| 667 × 330 | Touch, Deutsch | Mit Auto-Gas gleichzeitig lenken und driften, zur Bremse wechseln und Berührung abbrechen |
| 568 × 320, 1024 × 576 und 800 × 450 | Touch, Deutsch | Auf der eigenen Teststrecke zurücksetzen, pausieren, ins Ziel fahren und erneut mit persönlichem Ghost starten |
| 568 × 320 bis 1024 × 576, 330 × 667 und 320 × 640 | Touch, Deutsch | Editor, Testfahrt, Drehung mit gedrücktem Gas, stehende Solo-Uhr in der Pause, erneuter Start. Bildschirmtastatur und Browserleisten durch Verschieben und Verkleinern des sichtbaren Bereichs simuliert |
| 1024 × 576 | Touch, Englisch, eigenes Fenster | Vollbild ein und aus, danach 1,5-facher Zoom. Auto-Gas, linke Pedale, Empfindlichkeit 50 % und Grösse 70 % nach Neuladen erhalten |
| 1194 × 695 und 640 × 360 | Tablet, simulierter Hybrid-Laptop, Tastatur, Deutsch und Englisch | Gas, Bremse, Drift und Lenkung mit getrennten Kontakten, zweiter Finger auf dem Lenkfeld, Verlassen, Abbruch, Capture-Verlust, Seitenwechsel, A/D und Pfeiltasten |

Die Lenkmitte umfasst je 3 % der Feldbreite nach links und rechts. Beim Loslassen wird der Befehl sofort neutral. Die vorhandene Physik stellt die Räder sanft zurück. Die Anzeige folgt in 150 ms, sofern reduzierte Bewegung ausgeschaltet ist. Nach einem Abbruch bleibt automatisches Gas bis zur nächsten Fahraktion aus. Der aktive Kontakt kann zwischen den Pedalen wechseln. In den Lücken ist kein Pedal gedrückt.

### Aufnahmen aus dem Touchtest

Beim Wechsel von Gas zur Bremse bleibt der Daumen auf dem Bildschirm. Im Bild ist die Bremse türkis markiert. Für diese Fahrt lagen die Pedale links.

![Bremse und Lenkung gleichzeitig bei 640 × 360](mobiltest/pedalwechsel.webp)

Der folgende Durchgang auf der eigenen Strecke lief vom Reset bis zum Neustart ausschliesslich über Touch. Beim Loslassen von Gas im Ziel blieb der Ergebnisdialog geöffnet.

| Pause nach dem Reset | Fahrt zum Checkpoint |
| --- | --- |
| ![Rennmenü mit Auto-Gas](mobiltest/pause.webp) | ![Gedrücktes Gaspedal vor dem Checkpoint](mobiltest/fahrt.webp) |
| **Zieleinfahrt** | **Zweiter Start mit persönlichem Ghost** |
| ![Ergebnis mit 5,478 s](mobiltest/ziel.webp) | ![Ghost auf der Startgeraden](mobiltest/ghost.webp) |

## Rennstart

Der Produktionstest öffnet `/crazygames` mit 640 × 360, Pixeldichte 2 und Grafik **Automatisch**. Er wählt Palm Sprint direkt im Hub und hält Gas. Jeweils ein neuer Browserkontext und anschliessend dieselbe URL im selben Kontext bilden ein Paar. Der Test prüft die übertragene JavaScript-Datenmenge mit Resource Timing. HTTP-Routing durch Playwright bleibt aus, damit der Cache aktiv bleibt. Ein kalter HTTP-Cache garantiert keinen leeren Treiber-Cache.

Alle Zeiten stehen in Millisekunden ab Navigationsbeginn. Die Tabelle zeigt pro Spalte den Median aus drei Durchläufen, die letzte Zeile die längste beobachtete Bildlücke. Als Vergleich dient `c0bcfa3`. Der Abstand vom ersten sichtbaren Hub bis zum Antippen ist in den Zeitpunkten enthalten. Die beiden bereinigten Werte ziehen diesen Abstand je Lauf ab.

| Messpunkt | Vorher kalt | Vorher warm | Nachher kalt | Nachher warm |
| --- | ---: | ---: | ---: | ---: |
| HTML fertig | 13 | 11 | 13 | 18 |
| Letzte JS-Datei geladen | 464 | 1716 | 495 | 690 |
| Übertragene JS-Daten in Bytes | 1050915 | 0 | 1053476 | 0 |
| Hub mit sichtbarem Schnellstart | 416 | 1596 | 324 | 585 |
| SDK meldet Ladeende | 543 | 1799 | 519 | 725 |
| Schnellstart angetippt | 616 | 1990 | 642 | 884 |
| Davon Wartezeit im Hub | 241 | 293 | 318 | 162 |
| WebGL-Kontext angefordert | 630 | 2010 | 657 | 895 |
| Erster Shader-Aufruf | 1074 | 2355 | 1036 | 1270 |
| Erste Zeichenbefehle abgeschickt | 1683 | 3392 | 1828 | 2023 |
| Erstes Bild von der GPU bestätigt | 2855 | 4767 | 2807 | 2817 |
| Countdown 3 / 2 / 1 | 1688 / 3390 / 3414 | 3413 / 5359 / 5503 | 2814 / 4067 / 5170 | 2864 / 3859 / 5330 |
| Gas gedrückt | 3956 | 5935 | 3110 | 2881 |
| Startsignal des SDK | 4007 | 5920 | 5882 | 5954 |
| Erste wirksame Eingabe | – | – | 5886 | 5954 |
| Erster positiver Tacho-Wert | 5130 | 6814 | 6357 | 6776 |
| **Eingabe ohne Wartezeit** | – | – | 5568 | 5792 |
| **Tacho ohne Wartezeit** | 4930 | 6521 | 6039 | 6614 |
| FPS direkt nach Start | 1,9 | 2,2 | 3,8 | 4,5 |
| p95 der Bildabstände in ms | 1806 | 1252 | 668 | 503 |
| Grösste Bildlücke in ms | 1934 | 1280 | 1226 | 565 |

Zuvor erschien die 3 in allen sechs Durchläufen vor der GPU-Bestätigung. In vier davon kam der Gasdruck erst nach der Startfreigabe an. Im neuen Build lag die Bestätigung jedes Mal vor der 3 und der Gasdruck vor dem Startsignal. Der vollständige Countdown kostet Zeit. Nach Abzug der Hubzeit erschien die erste positive Geschwindigkeitsanzeige im Median kalt 1,11 s und warm 0,09 s später.

Die Marke `race-input` entsteht nach dem ersten Simulationsschritt mit einer Fahraktion. Im Vergleichsbuild fehlt sie. Der Tacho liefert für beide Versionen denselben sichtbaren, durch die HUD-Aktualisierung verzögerten Vergleichswert. Im neuen Build lagen alle sechs Eingaben nach Abzug der Hubzeit zwischen 5,07 und 6,39 s. Die 12 bis 13 Bildabstände pro Start zeigen nur die erste Beschleunigung. SwiftShader blieb dabei deutlich unter 30 FPS.

Das Laden im SDK endet mit den Modulen. Das Startsignal für die Spielzeit folgt erst bei freigegebener Steuerung. Nur der lokale Countdown wartet auf das erste Bild. Ein WebGL-Synchronisationsobjekt wird ohne blockierendes Auslesen geprüft. Die Programme für Bremsspuren, Funken, Rauch und Tempolinien werden dabei vorbereitet. Die Online-Uhr bleibt beim Server.

## Lastszenen

Vergleich mit `c0bcfa3` in getrennten Läufen auf derselben Maschine, 640 × 360, Pixeldichte 2. Jede Zeile verwendet dieselben Fahrzeugposen in beiden Profilen. Nach drei Aufwärmbildern werden zwölf Renderzeiten in ms einschliesslich eines synchronen Pixelabrufs erfasst. Angegeben sind oberer Median und Maximum. Der Pixelabruf macht die GPU-Arbeit messbar. Die Werte sind keine Display-Bildraten.

| Szene | Automatisch vorher | Automatisch nachher | Niedrig vorher | Niedrig nachher |
| --- | ---: | ---: | ---: | ---: |
| Neon Switchback, Regen ab 200 m | 447 / 487 | 148 / 189 | 285 / 298 | 179 / 189 |
| Skyport Rush, Terminal ab 48 m | 326 / 343 | 112 / 157 | 211 / 244 | 127 / 145 |
| Skyport Rush, acht Wagen im Bild | 454 / 552 | 123 / 161 | 304 / 336 | 132 / 169 |
| Editor mit 500 Teilen, davon 20 bewegt | 500 / 571 | 104 / 121 | 332 / 490 | 129 / 157 |

Die Automatik startete zuvor mit 704 Pixeln Breite und blieb während der Stichprobe dort. Sie beginnt auf Touchgeräten jetzt mit 480 Pixeln wie **Niedrig** und ging unter Last auf 416 Pixel zurück. Nach mindestens 0,75 s unter 30 FPS wird verkleinert, nach drei Sekunden über 55 FPS schrittweise bis zum bisherigen Limit vergrössert. Bei dieser Messung liefen beide Touchprofile ohne Multisampling. Seit der Korrektur des Kantenflimmerns fordert **Automatisch** wieder Multisampling an. Die Zeitmessungen oben gelten für den früheren Stand. Ein späterer Profilwechsel ändert diese WebGL-Kontexteigenschaft erst mit der nächsten Szene.

Beide Profile zeichneten 900 Regentropfen ohne dynamische Schatten, Spiegelungen, Sprühnebel oder Nachbearbeitung. Der Wettertest prüft zusätzlich hohe und mittlere Details, trockene Fahrbahn, Tunnel und den Wechsel zurück auf niedrige Grafik. Die Zustände eines gezeichneten und eines ungerenderten Fahrzeugs stimmten nach jedem Simulationsschritt bis zum Ziel überein.

## Zehn Szenenwechsel

Bei 640 × 360, Pixeldichte 1 und Automatik folgt pro Durchgang auf den Hub die Garage, der Editor, ein Rennen mit Auto-Gas auf der Kuppen-Testgeraden und die vollständige Highlight-Wiedergabe. Dann wird im Hub nach erzwungener Speicherbereinigung gemessen. Die maximale Bildlücke enthält den Szenenaufbau. Parallel liefen weitere Prüfungen auf der CPU.

| Durchgang | Vorher | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JS-Heap in MiB | 3,42 | 6,71 | 7,09 | 7,51 | 7,66 | 7,87 | 7,89 | 7,95 | 8,01 | 8,22 | 8,24 |
| Längste Bildlücke in ms | 417 | 1817 | 1167 | 1300 | 1450 | 1183 | 1200 | 1900 | 1950 | 2017 | 1200 |

Jeder Durchgang erzeugte drei WebGL-Kontexte und startete 14 Audioquellen. Nach jeder Rückkehr blieben jeweils **null** aktive Audioquellen, Audio- oder WebGL-Kontexte. Es gab keinen unerwarteten Kontextverlust. Die Zahl der Listener stieg nach dem ersten Durchgang von 58 auf 71 und blieb dort. Die DOM-Knotenzahl blieb ab Runde eins bei 908. Der Heap wuchs noch um 1,53 MiB von Runde eins bis zehn. Für eine Aussage über längere Sitzungen reicht die Stichprobe nicht aus.

Separat wechselte ein einzelner Renderer zehnmal durch alle acht Strecken, jeweils mit acht Autos, 500 Teilen und Editorvorschau. In den letzten drei Durchgängen waren die Zähler pro Strecke identisch. Nach dem Wechsel zum jeweiligen Serienkurs lagen sie bei 44 bis 54 Geometrien, 15 bis 17 Texturen und 28 bis 30 Programmen.

## Kontrolllauf mit der neuen Ergebnisansicht

Nach der Integration von #112 in `5943ff3` bestanden die komplette Touchfahrt und zehn weitere Szenenwechsel. Bei jeder Rückkehr in den Hub waren alle drei WebGL-Kontexte und alle Audioquellen geschlossen. Die Zahl der Listener stieg von 59 auf 72, die der DOM-Knoten von 620 auf 932. Beide Zähler blieben ab dem ersten Durchgang konstant. Der JS-Heap wuchs nach Durchgang eins um weitere 1,58 MiB.

| Durchgang | Vorher | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JS-Heap in MiB | 3,46 | 6,77 | 7,18 | 7,57 | 7,73 | 7,95 | 7,97 | 8,03 | 8,11 | 8,32 | 8,35 |
| Längste Bildlücke in ms | 217 | 2867 | 2050 | 1033 | 867 | 1683 | 1617 | 1117 | 1050 | 933 | 1033 |

Parallel lief ein weiteres Paar Direktstarts. Kalt und warm blieb der Countdown vollständig, und beide Gasbefehle kamen vor der Freigabe an. Die erste wirksame Eingabe folgte nach Abzug der Hubzeit nach 7,30 bzw. 8,44 s. Wegen der gleichzeitigen CPU-Last fliessen diese beiden Stichproben getrennt vom Vorher-Nachher-Vergleich in die Prüfung ein.

## Wiederholen

Node 26, Chromium, Python und Playwright 1.66.0 verwenden. Aus dem Projektverzeichnis mit einer separaten Testdatenbank starten. Den Produktionsserver und den Vite-Server in getrennten Terminals laufen lassen.

```sh
npm ci --ignore-scripts --engine-strict
npm run build
DATA_DIR=/tmp/br-mobile-prod npm start
```

```sh
DATA_DIR=/tmp/br-mobile-dev npm run dev
```

```sh
python3 tests/browser/steering.py
python3 tests/browser/tablet_controls.py
python3 tests/browser/weather.py
python3 tests/browser/render_resources.py
BR_CAPTURE_DIR=/tmp/br-touch python3 tests/browser/mobile_landscape.py
python3 tests/browser/mobile_cycles.py
python3 tests/browser/mobile_start.py
```

`BASE_URL` bezeichnet Vite, `BR_URL` den Produktionsserver. Für den Vergleich denselben Starttest mit `BR_BASELINE=1` gegen den älteren Build ausführen. Die Zeitmessungen jeweils alleine laufen lassen. Die Aufnahmen des Touchtests stehen unter dem angegebenen Pfad als PNG bereit.

## Offene Geräteabnahme

Vorgeschlagene Referenzen sind ein Samsung Galaxy A14 4G mit Chrome und ein iPhone SE (2020) mit Safari. Beide Geräte waren für diese Prüfung nicht verfügbar. Die Ziele von unter zehn Sekunden bis zur Steuerung und stabilen 30 FPS bleiben auf Hardware offen. Auch native Zurück-Gesten am Bildschirmrand, echtes App-Umschalten, Browserleisten, Bildschirmtastatur und hörbare Tonaussetzer müssen dort geprüft werden.

Für den Vergleich im Vite-Testnetz `/tests/browser/course_worlds.html` öffnen. Der Knopf für die vier Lastszenen misst beide Profile. Für echte Bildabstände zusätzlich eine komplette Referenzfahrt mit derselben Grafikstufe starten. Je Gerät Betriebssystem, Browserstand, Verbindung, Fenstergrösse, Pixeldichte, Grafikprofil, FPS, p95 und Maximum festhalten. Für den Produktionsstart im Browserprofil drei kalte und warme Direktstarts vergleichen. Die lokale Performance-Marke `race-input` zeigt die erste angewandte Fahraktion. Sie enthält keine Nutzerdaten.
