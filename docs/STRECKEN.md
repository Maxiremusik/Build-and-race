# Strecke 01 · Caldera Rift

**Extrem schwierig · 3.325 m · 0 bis 24 m Höhe · acht Startplätze.** Die Länge folgt der horizontalen Mittellinie zwischen Start und Ziel. Die zehn Meter breite Fahrbahn verbindet enge 6-m-Kehren, weite 30-m-Bögen und zwei übereinanderliegende Streckenabschnitte.

![Fahrt auf der Hochbrücke von Caldera Rift](../public/assets/previews/caldera-rift.webp)

| Checkpoint | Ab Start | Fahrlinie |
| --- | ---: | --- |
| Bohrfeld | 234 m | Auf der Turbo-Geraden durch den 60 m langen Basaltstollen fahren. Nach dem Checkpoint für den Aufstieg und die engen Werkskehren bremsen. |
| Aschesprung | 797 m | Den Wagen vor der Schanze ausrichten. Die Landefläche führt zum Checkpoint, danach wechselt der Belag auf Schotter. |
| Druckleitung | 2.135 m | Durch die S-Schikanen zur Hochbrücke aufsteigen. Zwei Seitenwindfelder versetzen den Wagen vor den Diagonalen. Die Fahrbahn kreuzt hier den tieferen Streckenteil. |
| Ventilkehren | 2.696 m | Auf der Abfahrt das Öffnen des Takttors abpassen. Nach dem Checkpoint folgen Schotter, zwei enge Gegenkurven und die Zielgerade. |

Im Streckenbriefing kannst du ein Rennen, ein Zeitfahren oder eine private Lobby starten. Über **Rangliste** erreichst du die bestätigten Bestzeiten, Sektoren und Replays dieses Layouts. Die Vorlage lässt sich im Editor öffnen und als JSON importieren. [Editierbare Strecke](../examples/caldera-rift.json)

## Durchfahrtsprüfung

`node --test tests/courses.test.js` vergleicht die JSON-Datei mit dem Spielkurs und fährt ihn von jedem Startplatz mit Gas, Bremse und Lenkung ab. `node scripts/course-network-acceptance.js caldera-rift` wiederholt das Rennen mit acht WebSocket-Clients und prüft für jeden Fahrer die persönliche Zielzeit in der Serverrangliste.
