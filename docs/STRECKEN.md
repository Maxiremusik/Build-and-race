# Die sieben Rennstrecken

| Platz im Hub | Strecke | Länge der Hauptstrecke |
| ---: | --- | ---: |
| 1 | Caldera Rift | 3.325 m |
| 2 | Palm Sprint | 1.827 m |
| 3 | Tidal Viaduct | 2.135 m |
| 4 | Neon Switchback | 2.094 m |
| 5 | Midnight Express | 2.380 m |
| 6 | Redrock Rally | 1.878 m |
| 7 | Summit Run | 2.411 m |

Jede Strecke hat acht Startplätze, vier Pflicht-Checkpoints und eine eigene Rangliste. Im Streckenbriefing kannst du ein Rennen, ein Zeitfahren oder eine private Lobby starten. Über **Im Editor öffnen** kannst du die Strecke als Vorlage bearbeiten. [Alle sieben JSON-Vorlagen](../examples)

[Alle sieben Strecken aus der Rennkamera](streckenwelten/README.md) · [Grafikvergleich und Messwerte](streckenwelten/MESSUNGEN.md)

| Palm Sprint | Tidal Viaduct | Neon Switchback |
| --- | --- | --- |
| ![Abendlicht im Yachthafen](../public/assets/previews/palm-sprint.webp) | ![Kräne über den Containerkais](../public/assets/previews/tidal-viaduct.webp) | ![Restaurants im Regen](../public/assets/previews/neon-switchback.webp) |
| **Midnight Express** | **Redrock Rally** | **Summit Run** |
| ![Schnellzug am Skyway](../public/assets/previews/midnight-express.webp) | ![Tankstelle und Motel](../public/assets/previews/redrock-rally.webp) | ![Gondeln an der Adlerwand](../public/assets/previews/summit-run.webp) |

## Strecke 01 · Caldera Rift

**Extrem schwierig · 3.325 m · 0 bis 24 m Höhe · acht Startplätze.** Die Länge folgt der horizontalen Mittellinie zwischen Start und Ziel. Die zehn Meter breite Fahrbahn verbindet enge 6-m-Kehren, weite 30-m-Bögen und zwei übereinanderliegende Streckenabschnitte.

![Fahrt auf der Hochbrücke von Caldera Rift](../public/assets/previews/caldera-rift.webp)

| Checkpoint | Ab Start | Fahrlinie |
| --- | ---: | --- |
| Bohrfeld | 234 m | Auf der Turbo-Geraden durch den 60 m langen Basaltstollen fahren. Nach dem Checkpoint für den Aufstieg und die engen Werkskehren bremsen. |
| Aschesprung | 797 m | Den Wagen vor der Schanze ausrichten. Die Landefläche führt zum Checkpoint, danach wechselt der Belag auf Schotter. |
| Druckleitung | 2.135 m | Durch die S-Schikanen zur Hochbrücke aufsteigen. Zwei Seitenwindfelder versetzen den Wagen vor den Diagonalen. Die Fahrbahn kreuzt hier den tieferen Streckenteil. |
| Ventilkehren | 2.696 m | Auf der Abfahrt das Öffnen des Takttors abpassen. Nach dem Checkpoint folgen Schotter, zwei enge Gegenkurven und die Zielgerade. |

Über **Rangliste** erreichst du die bestätigten Bestzeiten, Sektoren und Replays von Caldera Rift. [Editierbare Strecke](../examples/caldera-rift.json)

## Durchfahrtsprüfung

`node --test tests/courses.test.js` vergleicht alle sieben JSON-Dateien mit den Spielkursen und fährt jede Hauptstrecke sowie die Liefergasse auf Neon Switchback von allen acht Startplätzen ab. `node scripts/course-network-acceptance.js caldera-rift` wiederholt das Rennen auf Caldera Rift mit acht WebSocket-Clients und prüft für jeden Fahrer die persönliche Zielzeit in der Serverrangliste.
