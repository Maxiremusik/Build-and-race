# Die sechs Rennstrecken

Jede Startaufstellung umfasst acht Plätze. Start, vier Richtungs-Checkpoints und Ziel bilden eine durchgehende Punkt-zu-Punkt-Prüfung. Die Strecken lassen sich als Vorlage im freien Editor öffnen. Die gleichnamigen JSON-Dateien in `examples/` enthalten dieselben Objekte wie die integrierten Originale.

Auf der Strecke dauert der Wechsel von einem Sonnenaufgang zum nächsten rund drei Minuten. Beim ersten Laden ist es an der Küste und im Canyon hell, in der Neonstadt ist es Nacht. Mit der Einstellung **Reduzierte Kamerabewegung** bleibt die Tageszeit stehen. Grip und Zeitwertung sind zu jeder Tageszeit gleich.

![Dieselbe Brücke auf Tidal Viaduct bei Tag (links) und bei Nacht (rechts).](Tag-und-Nacht.webp)

| Strecke | Länge¹ | Höhenprofil | Fahrlinie |
| --- | ---: | --- | --- |
| Palm Sprint | 1.827 m | Meereshöhe bis 9 m | Zwei diagonale Fahrbahnen versetzen die Promenade quer in den Hafen und zurück. Weite Bögen verbinden Palmenallee und Klippenblick. Am Kai wechselt die schnelle Küstenpassage in einen engeren Infield-Abschnitt. |
| Tidal Viaduct | 2.135 m | Meereshöhe bis 15 m | Zwei Überführungen kreuzen frühere Streckenteile. Die zweite Querung führt zurück zum Hafenkai. Für die enge Schlusskurve lohnt es sich, das Tempo vor dem Einlenken zu reduzieren. |
| Neon Switchback | 2.094 m | Meereshöhe bis 9 m | Kurze Richtungswechsel rund um den Markt führen auf einen offenen Boulevard. An der ersten Marktquerung führt der Hauptweg um den Block; geradeaus liegt die offene Liefergasse mit Takttor. Beide Wege erreichen vor dem zweiten Pflicht-Checkpoint dieselbe Strecke. |
| Midnight Express | 2.380 m | Meereshöhe bis 18 m | Auf die Startgerade folgt der 144 m lange Ringtunnel unter dem Bahnhof mit Gleisen und angrenzenden Häusern. Auf den gestaffelten Aufstieg zum Skyway folgt eine seitlich versetzte Hochstrasse über der unteren Expressway. |
| Redrock Rally | 1.878 m | Meereshöhe bis 12 m | Gegenläufige S-Schikanen im Steinbruch wechseln mit befestigten Brücken und langen Schotterabschnitten. Auf die zwei kleinen Schanzen folgen ebene Landeflächen. Vor dem Ziel durchquert die Fahrbahn den 24 m langen Stollen der alten Mine. |
| Summit Run | 2.411 m | Anstieg auf 21 m | Eine Folge immer kürzerer Serpentinen führt über sieben Höhenstufen. Vor den letzten Kehren lösen flache S-Schikanen die Geraden auf. Am Observatorium mündet die letzte Spitzkehre in die Gipfelgerade. |

¹ Gerundete horizontale Länge der Mittellinie vom Startzentrum bis zum Zielzentrum, bei Neon Switchback entlang der Hauptstrasse. Die tatsächlich gefahrene Linie und die gewählte Startposition ändern den Weg.

## Fahrbahnbreite, Kurven und Höhen

Die Serienkurse haben eine 10 m breite Fahrbahn. Auf Hauptwegen und Abkürzungen laufen die Randmarkierungen mit gleichem Abstand zur Asphaltkante weiter. Auch die Rampen, Landeflächen, Boostfelder und Brücken schliessen in dieser Breite an.

Die Vorlagen kombinieren enge 6-m-Kurven mit Links- und Rechtsbögen von 18 m und 30 m Radius. Die Bögen haben dieselbe Fahrbahnbreite und tangentiale Anschlüsse wie die anschliessende Gerade. Ihre festen Rasterflächen von 2 × 2 bzw. 3 × 3 Zellen sind auch im freien Editor reserviert. Die diagonalen Hafen- und Skyway-Passagen folgen einer 44 m langen 45°-Geraden zwischen zwei tangentialen Übergangsbögen. Ihr Fahrweg versetzt sich über 72 m um 48 m seitlich. Eine S-Schikane schwingt über 48 m bis zu 9 m aus und endet auf der ursprünglichen Achse. Alle neuen Formen stehen im Editor zur Verfügung. Steigungen verbinden jeweils 3 m Höhenunterschied. Bei einer Überführung entscheidet die erreichbare Fahrbahnhöhe, auf welchem Deck ein Fahrzeug fährt.

Die Wegführung, Abschnittsnamen, Kurvenradien, Höhen und Beläge sind in `shared/courses.js` je Strecke festgelegt. Der Compiler erzeugt daraus normale, editierbare Streckenobjekte und die Mittellinie. Die Serverphysik verwendet dieselben Fahrbahnflächen wie bei den von Spielern erstellten Karten.

## Durchfahrtsprüfung

`node --test --test-isolation=none tests/courses.test.js` prüft die sechs Dateien, die Kurvenflächen und 56 vollständige Fahrten. Ein Prüffahrer setzt nur Gas, Bremse und Lenkung. Er korrigiert keine Position. Jede Hauptstrecke sowie beide Wege bei Neon Switchback wurden von jedem der acht Plätze aus mit allen vier Checkpoints und ohne Respawn abgeschlossen.

Im Headless-Lauf ab Startplatz 1 benötigte der Prüffahrer mit der Fahrphysik von Version 2.3 rund 89 s für Palm Sprint, 96 s für Tidal Viaduct, 103 s für Neon Switchback (93 s durch die Liefergasse), 105 s für Midnight Express, 98 s für Redrock Rally und 118 s für Summit Run. An den beiden ersten Kuppen von Summit Run hob das Auto bei rund 94 km/h jeweils für 0,40 Sekunden ab. Die tatsächliche Rennzeit hängt von Fahrweise und Verkehr ab.
