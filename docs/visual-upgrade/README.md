# Visual Upgrade: vorher und nachher

Jedes Bild zeigt links `main` (Stand [9947e76](https://github.com/Maxiremusik/Build-and-race/tree/9947e76)) und rechts das Upgrade. Strecke, Position, Rennsekunde und Wetter sind gleich. Die Tageszeit kann abweichen, weil jede Strecke mit dem Upgrade zu einer eigenen Stunde startet. Beide Seiten zeichnet der Renderer des Spiels in der Stufe **Hoch** aus der Rennkamera. Es sind keine nachbearbeiteten Bilder.

Gestaltung: [Art Bible](../ART-BIBLE.md) · Technik: [Grafik](../GRAFIK.md) · Quellen: [Assets](../../ASSETS.md)

## Strecken

**Skyport Rush**, 1420 m

![Skyport Rush vorher und nachher](skyport-rush.webp)

**Palm Sprint**, 85 m

![Palm Sprint vorher und nachher](palm-sprint.webp)

**Tidal Viaduct**, 270 m

![Tidal Viaduct vorher und nachher](tidal-viaduct.webp)

**Neon Switchback**, 62 m im Regen

![Neon Switchback vorher und nachher](neon-switchback.webp)

**Midnight Express**, 1072 m

![Midnight Express vorher und nachher](midnight-express.webp)

**Redrock Rally**, 23 m

![Redrock Rally vorher und nachher](redrock-rally.webp)

**Summit Run**, 115 m

![Summit Run vorher und nachher](summit-run.webp)

**Caldera Rift**, 202 m

![Caldera Rift vorher und nachher](caldera-rift.webp)

## Fahrzeuge

[Alle fünf Fahrzeuge in Aussen- und Cockpitansicht](../Fahrzeuggarage.webp)

[Regen auf Neon Switchback](../Neon-Switchback-Regen.webp) · [Sonne auf Palm Sprint](../Palm-Sprint-Sonne.webp) · [Tag und Nacht auf Tidal Viaduct](../Tag-und-Nacht.webp)

## Messungen

Alle Zahlen stammen aus Software-Rendering (SwiftShader in Chromium 159, vier Prozessorkerne, keine Grafikkarte). Sie zeigen, was im Vergleich zu `main` teurer wird. **Sie sagen nichts über Bilder pro Sekunde auf echten Geräten.** Eine Grafikkarte verteilt die Last anders als ein Prozessor, besonders bei Kantenglättung und Texturen.

Gemessen wurde die Prozessorzeit des Grafikprozesses je Bild, gemittelt über 24 Punkte einer Runde bei klarem Wetter. Niedrig lief mit 600 × 270 Pixeln als emuliertes Touchgerät, Mittel und Hoch mit 640 × 360 Pixeln. Die Werte für `main` stammen aus einem früheren Lauf auf derselben Maschine.

**Niedrig (Touch)**

| Strecke | CPU je Bild vorher → nachher | Zeichenaufrufe | Dreiecke |
| --- | --- | --- | --- |
| Skyport Rush | 60 → 106 ms | 35 → 37 | 70k → 132k |
| Palm Sprint | 64 → 95 ms | 37 → 37 | 74k → 109k |
| Tidal Viaduct | 60 → 109 ms | 38 → 38 | 57k → 128k |
| Neon Switchback | 58 → 121 ms | 33 → 33 | 62k → 142k |
| Midnight Express | 56 → 125 ms | 31 → 33 | 64k → 153k |
| Redrock Rally | 63 → 119 ms | 35 → 50 | 67k → 132k |
| Summit Run | 63 → 90 ms | 33 → 43 | 77k → 135k |
| Caldera Rift | 75 → 120 ms | 38 → 45 | 105k → 180k |

**Mittel**

| Strecke | CPU je Bild vorher → nachher | Zeichenaufrufe | Dreiecke |
| --- | --- | --- | --- |
| Skyport Rush | 98 → 413 ms | 62 → 70 | 122k → 491k |
| Palm Sprint | 103 → 434 ms | 64 → 70 | 142k → 463k |
| Tidal Viaduct | 103 → 399 ms | 65 → 76 | 106k → 479k |
| Neon Switchback | 103 → 435 ms | 58 → 72 | 122k → 426k |
| Midnight Express | 92 → 400 ms | 54 → 72 | 116k → 456k |
| Redrock Rally | 104 → 433 ms | 62 → 89 | 125k → 452k |
| Summit Run | 107 → 406 ms | 60 → 82 | 141k → 601k |
| Caldera Rift | 127 → 438 ms | 66 → 79 | 195k → 561k |

**Hoch**

| Strecke | CPU je Bild vorher → nachher | Zeichenaufrufe | Dreiecke |
| --- | --- | --- | --- |
| Skyport Rush | 188 → 434 ms | 72 → 78 | 143k → 536k |
| Palm Sprint | 170 → 496 ms | 73 → 79 | 201k → 532k |
| Tidal Viaduct | 159 → 498 ms | 73 → 84 | 146k → 522k |
| Neon Switchback | 172 → 450 ms | 60 → 76 | 122k → 432k |
| Midnight Express | 140 → 434 ms | 56 → 75 | 118k → 475k |
| Redrock Rally | 157 → 468 ms | 64 → 97 | 135k → 486k |
| Summit Run | 144 → 445 ms | 63 → 86 | 143k → 604k |
| Caldera Rift | 163 → 515 ms | 68 → 84 | 205k → 572k |

Im Mittel kostet ein Bild auf Niedrig das 1,8-Fache, auf Mittel das 4,0-Fache und auf Hoch das 2,9-Fache von `main`. „Automatisch“ beginnt am Desktop mit Mittel. Fällt die Bildrate dauerhaft unter 48, sinkt zuerst die Auflösung, auf Bildschirmen mit einem Pixel je CSS-Pixel höchstens auf 85 Prozent. Unter 30 schaltet das Spiel auf Niedrig um.

Die Rechenzeit im Hauptthread steigt bei fortlaufender Fahrt auf Neon Switchback von 0,8 auf 1,5 ms je Bild (Niedrig) und von 1,2 auf 2,4 ms (Hoch).

### Kosten einzelner Effekte

Summit Run auf Hoch, klares Wetter, rund 410 bis 440 ms je Bild. Der Wert ist der Median aus fünf Vergleichen mit und ohne Effekt. Unterschiede unter etwa 15 ms liegen im Bereich der Streuung.

| Effekt | Ersparnis ohne den Effekt | Entscheidung |
| --- | --- | --- |
| 4× Kantenglättung | 86 ms (19 %) | bleibt, auf Grafikkarten deutlich günstiger |
| Himmelsspiegel und Umgebungslicht | 42 ms (10 %) | bleibt, trägt Lack, Glas und Nässe |
| Schattenkarten nah und fern | 33 ms (8 %) | bleibt, entfällt auf Niedrig und in VR |
| HDR-Kette gesamt | 30 ms (7 %) | bleibt, entfällt auf Niedrig und in VR |
| Bloom | 13 ms (3 %) | bleibt |
| Umgebungsverdeckung | 12 ms (3 %) | nur auf Hoch |
| Spiegelung in Strasse und Meer | 3 ms trocken, 78 ms (18 %) auf Neon Switchback im Regen | nur auf Hoch |

### Downloads und Speicher

| | Ergebnis | Grenze |
| --- | --- | --- |
| Bis zur ersten Fahrt, Mobil | 9,3 MB | 15 MB |
| Bis zur ersten Fahrt, Desktop | 18,9 MB | 35 MB |
| Texturen und Modelle je Strecke, Mobil | 3,3 bis 5,3 MB | |
| Texturen und Modelle je Strecke, Desktop | 10,9 bis 15,4 MB | |

Gemessen am Produktionsserver vom Öffnen der Seite bis zum Fahrtraining, einschliesslich des Introfilms mit 1,7 MB. Beim Wechsel zwischen Strecken bleibt die Zahl der Texturen nach der zweiten Runde gleich. Während der Fahrt übersetzte der Browser keine weiteren Shader.
