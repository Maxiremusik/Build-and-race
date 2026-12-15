# Freigabe, Moderation und Löschung

Stand 15. Dezember 2026 für [#56](https://github.com/Maxiremusik/Build-and-race/issues/56). Technische Grundlage für [#85](https://github.com/Maxiremusik/Build-and-race/issues/85). Kontakt, Fristen, Rechtsgrundlagen, Altersvorgaben und Portalbedingungen müssen vor dem öffentlichen Start durch den Betreiber geprüft werden.

## Was Spieler entscheiden

Auf der Website und im Spiel unter `/crazygames` genügt ein Spitzname. Solo und Zeitfahren starten ohne Freigabe. Vor dem ersten Teilen einer Zeit, einer Kursveröffentlichung oder einem Raumbeitritt erklärt ein Dialog die Folgen. **Privat bleiben** speichert die Ablehnung. **Abbrechen** lässt die bisherige Entscheidung bestehen. **Freigeben** gilt für dieses Profil auf dem Gerät. Auch mit Freigabe muss jede Solofahrt einzeln im Ergebnis und jeder Kurs im Editor oder der Bibliothek geteilt werden.

**Fahrerprofil → Freigabe ändern** erlaubt den Widerruf und verlässt eine offene Lobby. Die Einstellung betrifft zukünftige Übermittlungen. Bereits gesendete Daten können beim Server angekommen sein. Für bestehende Einträge gibt es **Fahrerprofil → Löschung beantragen**. Das Löschen der Browserdaten entfernt die lokale Zuordnung und kann diesen Weg erschweren.

| Vorgang | Spielserver und andere Empfänger | Für andere Fahrer sichtbar |
| --- | --- | --- |
| Lokal fahren oder fortsetzen | Lokaler Spielstand einschließlich Eingaben und Ghost. Bei aktivem CrazyGames Data Module und [erlaubtem Abgleich](SPEICHERZUGRIFFE.md#speicherwahl-im-race-hub) werden ausgewählte Spielstände mit der Plattform abgeglichen, darunter persönliche Zeiten, Sektoren und gespeicherte Kurse. [Umfang der Synchronisierung](../TESTING.md#crazygames-spielstände) | Keine öffentliche Fahrt |
| Rangliste ansehen | Der Client fragt den SHA-256-Wert der Streckenversion und die Wertung ab. Eine vorhandene Gastkennung dient der persönlichen Platzierung. | Kein neuer Eintrag |
| Solofahrt teilen | Ohne Gastschlüssel reserviert der Client nach der Freigabe zuerst eine Gastkennung. Die eigentliche Übermittlung enthält Strecke, Eingaben, Physikstand, Spitzname und Fahrzeug zur Nachsimulation. Rohbefehle werden nicht als Replay gespeichert. | Bestzeit, Platz, Name, Sektoren, Fahrzeug mit Lackierung und abspielbare Fahrspur. Eine langsamere Fahrt kann den Namen aktualisieren. |
| Multiplayer | Der Server verarbeitet Raumticket, Gastkennung, gewählten Kurs und Steuereingaben. Er archiviert Strecke und eigenes Rundenergebnis je Teilnehmer. | Mitspieler sehen Fahrer, Auto, Ping, Fahrverlauf, Reaktionen und Ergebnisse. Öffentliche Räume listen Host, Kurs, Spielerzahl und Raumcode. Auch bei privatem Raumcode sind Bestzeiten und Replays öffentlich. |
| Kurs veröffentlichen und bewerten | Der Server speichert den Kurs mit Zuordnung zum Gast. Pro Gast und Kurs zählt eine Stimme. | Autor, Titel, Umgebung, Layout, Zahl der Likes und Dislikes. Andere Spieler können lokale Kopien behalten. |
| Melden | Nur Kategorie und Verweis vom Client. Der Server ergänzt Zeitpunkt und betroffenen Inhalt für die Prüfung. Bei Layouts gehört die Geometrie dazu, auch wenn die Lobby endet. Keine Identität des Meldenden, kein Freitext und keine IP im Meldedatensatz. | Keine öffentliche Meldung |

Das Spiel verwendet Gastschlüssel als geheime Zugangsberechtigung. SQLite enthält den Hash des Schlüssels. Der Gastschlüssel, Raumtickets und die lokale Freigabe werden nicht mit dem SDK synchronisiert. Die Einwilligungsversion wird bei öffentlichen Schreibvorgängen und beim Beitritt geprüft. Sie verhindert versehentliche Übermittlung durch alte Clients und stellt keinen Nachweis einer Portalidentität dar.

Gast, SDK-Konten und temporäre Sitzungen haben getrennte Speicherbereiche. Die Serverzugänge eines SDK-Kontos gelten nur während der jeweiligen Anmeldung. Ein zufälliges lokales Merkmal bindet die Aufnahme an diesen Bereich. Ältere oder fremde Aufnahmen ohne passendes Merkmal bleiben lokal spielbar. Beim Profilwechsel schliessen sich offene Rückfragen, wartende Schreibaufträge verfallen. Weder eine Wiederherstellung noch ein Verbindungsfehler startet einen erneuten Upload.

## Portal und Inhaltsprüfung

Die [CrazyGames-Dokumentation](https://docs.crazygames.com/) war aus der Testumgebung gesperrt. Abgeglichen wurden die Abschnitte [Multiplayer und Nutzerinhalte](https://github.com/cosmicrafts/Adventures-Bevy/blob/dc7303d59eb438165d4ba6d789eec92bc011035f/crazygames.md#L550-L594), [Konten](https://github.com/cosmicrafts/Adventures-Bevy/blob/dc7303d59eb438165d4ba6d789eec92bc011035f/crazygames.md#L496-L516) und [disableChat](https://github.com/cosmicrafts/Adventures-Bevy/blob/dc7303d59eb438165d4ba6d789eec92bc011035f/crazygames.md#L1101) einer versionierten Dokumentationskopie. **Vor dem Start offen** bleiben der aktuelle Originaltext, die für das Spiel geltenden Basic- oder Full-Launch-Vorgaben und der Test im echten Portal.

- Der Multiplayer zeigt den verfügbaren CrazyGames-Spitznamen vor dem Beitritt an. Für Soloveröffentlichungen und Kurse wird der im Spiel gewählte Name verwendet. Es gibt keine Anmeldung über den Namen.
- Die drei festen Reaktionen bleiben die einzige Nachrichtenfunktion. Die Plattformvorgabe `disableChat` unterbindet Anzeige und Versand. Es gibt keinen freien Chat.
- Der Server normalisiert Fahrer- und Kursnamen, prüft Zeichen, offensichtliche Kontaktangaben und ausgewählte Beleidigungen. Ersatznamen sind **Gastfahrer** und **Community Track**. Bei Kursveröffentlichungen gilt zusätzlich die unten beschriebene automatische Prüfung.
- In Kursdetails, Lobby und Rangliste führt **Melden** zur passenden Auswahl. Meldungen derselben Kategorie zum selben Ziel werden zusammengefasst. Eine Meldung allein sperrt nichts.
- **Testfahrt empfohlen.** Eine erfolgreiche Erstellerfahrt würde unlösbare Kurse erkennen, aber weder Darstellungen noch Namen bewerten. Eine verlässliche Pflichtprüfung würde eine verifizierte Fahrt pro Layout erfordern. Deshalb bleibt die Testfahrt freiwillig. Die technische Prüfung mit Start, Ziel, Pflicht-Checkpoints, Baufeld und Limits bleibt verbindlich. Bestehende IDs, Wertungen und Stimmen bleiben erhalten. Schema 6 prüft vorhandene Namen und vergibt Meldeverweise auch für ältere Zeiten ohne Replay.

## AutoMod für Strecken

AutoMod prüft Titel und Autor beim Veröffentlichen und bei jeder erneuten Übermittlung. Ein Treffer speichert eine technisch gültige Strecke mit ihrer ID und den bisherigen Stimmen. Das Spiel meldet **Zur Prüfung gespeichert. Nur für dich sichtbar.** Mit demselben Gastzugang kann der Ersteller den Kurs in der Bibliothek öffnen, fahren, bearbeiten und mit korrigiertem Titel oder Spitznamen erneut einreichen. Eine unauffällige Korrektur schliesst die automatische Prüfung. Manuelle Sperren bleiben bestehen.

Andere Spieler erhalten weder die Karte noch den Direktlink oder die Möglichkeit abzustimmen. Die Strecke fehlt in Lobbys und Wünschen. Räume, die sie bereits verwenden, schliessen. Der eigene Ranglisteneintrag samt Replay für dieses selbst gebaute Layout bleibt während der Prüfung verborgen. Andere Ersteller mit demselben Layout und die Serienwertungen bleiben unbeeinflusst. Technisch ungültige Kurse können weiterhin nicht hochgeladen werden.

Die Prüfung läuft offline mit [2Toad Profanity](https://github.com/2Toad/Profanity) und den [LDNOOBW-Listen](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) von Shutterstock und Mitwirkenden. Der Server gleicht deutsche und englische Begriffe, häufige Schreibvarianten, Trennzeichen, Ziffernersatz und ausgewählte ähnliche Unicode-Zeichen ab. [Lokale Regeln und Ausnahmen](../server/names.js) schützen etwa harmlose Rennbegriffe. Keine Namen oder Entwürfe gehen an Filterdienste. Die Listen können Fehler machen und erkennen keine Bilder aus Streckenbauteilen. Für solche Fälle bleibt **Melden** wichtig.

### Automatische Fälle prüfen

In der Betreiber-API erscheinen Treffer mit `kind=automod` und `state=hidden`. Die Detailansicht enthält die Strecke und den Grund `title` oder `author`. Pro Veröffentlichung gibt es höchstens einen offenen automatischen Fall. Bei einer geänderten auffälligen Einreichung verfällt die alte Fallnummer.

| Aktion im automatischen Fall | Wirkung |
| --- | --- |
| `restore` | Fehlalarm freigeben. Die Freigabe gilt für dieselbe Veröffentlichung mit unverändertem Titel und Autor. |
| `anonymize` | Mit neutralem Titel oder bereits ersetztem Fahrernamen freigeben. |
| `remove` | Nur diese Veröffentlichung samt Bewertungen und eigenen Wertungen des Erstellers für den selbst gebauten Kurs entfernen. |

Ein neuer Treffer wird auch ohne konfigurierten Betreiberzugang privat gespeichert. Zur manuellen Freigabe den Zugang wie folgt einrichten.

## Betreiberzugang und Bearbeitung

Vor dem Update ein [Backup](../DEPLOYMENT.md) erstellen. Für die private Serverkonfiguration mit `openssl rand -hex 32` ein eigenes Geheimnis erzeugen und als `MODERATION_TOKEN` hinterlegen. Bei leerem oder ungültigem Wert ist die Verwaltung gesperrt. Meldungen und Löschanfragen gehen weiter in die SQLite-Warteschlange. Zugriff nur für zuständige Betreiber über eine geschützte Verbindung. Keine Werte oder Antworten in Browsercode, Tickets, Screenshots, Shellhistorie oder öffentliche Logs kopieren.

Der Betreiber sendet `Authorization: Bearer <MODERATION_TOKEN>` an `/api/community/moderation`. Die Spieloberfläche enthält keinen Betreiberzugang. Normale Gäste erhalten HTTP 403.

1. Mit `GET` die ältesten 50 Vorgänge prüfen, weitere mit `?after=<letzte ID>` laden. `GET ?id=<ID>` liefert den ausgewählten Fall. Ein gemeldetes Layout bei Bedarf in einem isolierten, lokalen Editor ohne Cloud-Synchronisierung öffnen.
2. Aktionen als `POST` mit `Content-Type: application/json` und beispielsweise `{"id":17,"action":"hide"}` senden. Die ID stammt aus der privaten Liste. Bei Gefahr zunächst ausblenden, Ziel und Reichweite vor endgültiger Entfernung prüfen.
3. Ergebnis aus einem zweiten Profil kontrollieren. Vorher verteilte lokale Kopien und bereits geladene Daten können nicht zurückgerufen werden.

| Aktion für manuelle Meldungen und Löschanfragen | Wirkung |
| --- | --- |
| `dismiss` | Unbegründete offene Meldung oder zurückgezogene Löschanfrage schliessen |
| `hide` / `restore` | Ziel ausblenden oder wieder freigeben. Während der Sperre bleibt der Vorgang zur Prüfung verfügbar. |
| `anonymize` | Fahrernamen oder Streckentitel dauerhaft durch neutrale Bezeichnungen ersetzen. Fahrten bleiben erhalten. Dies allein löscht keine Gastzuordnung. |
| `remove` | Öffentliche Inhalte des betroffenen Fahrers oder Kurses entfernen. Die Sperre bleibt als Hash erhalten. |
| `erase` | Nur für eine über den Gastschlüssel zugeordnete Löschanfrage. Entfernt Gast, dessen Kurse, Stimmen, Zeiten, Replays, eigene Archive und zugehörige Meldungen. |

**Reichweite beachten.** Fahrersperren betreffen den Servergast mit seinen Veröffentlichungen. Kurssperren treffen alle identischen Layouts derselben Umgebung, auch unter neuem Namen, mit anderer Bauteilreihenfolge oder als direkter Lobbyimport. Bei einem reinen Titelproblem bevorzugt anonymisieren. Das Entfernen eines Layouts löscht auch zugehörige Wertungen, Replays und archivierte Kopien. Die Serienwertung eines mitgelieferten Kurses bleibt bei einer gesperrten Community-Kopie erhalten. Betroffene Räume schliessen, Einladungen und Raumtickets verlieren ihre Wirkung. Ungültige Wünsche werden aus anderen Räumen entfernt.

## Anfragen, Kontakt und Fristen

Für Auskunft, Berichtigung, Widerspruch oder Löschung den **privaten Kontakt im Impressum** verwenden. Auf der Website ist er über `/impressum`, im Portal über **Impressum und Kontakt** erreichbar. Der Betreiber prüft die Erreichbarkeit vor Freigabe. Keine personenbezogenen Daten in GitHub-Issues oder Testdaten eintragen.

1. Wer den Gastzugang noch hat, beantragt im Fahrerprofil des zugehörigen Browsers die Löschung vor dem Abmelden oder Leeren des Speichers. Die Anfrage nutzt den vorhandenen Gastzugang ohne Preisgabe des Schlüssels an den Support. Die angezeigte Vorgangsnummer privat aufbewahren. Sie entspricht dem Feld `receipt` in der Detailansicht und erteilt keine Zugriffsrechte. Der Betreiber prüft den Vorgang vom Typ `erasure` und führt `erase` aus. Eine andere Person kann über eine Meldung keine Kontolöschung auslösen. Bei einer aktiven manuellen Layoutsperre bleibt der Fall ohne Gastbezug, Titel und Layoutkopie für die spätere Freigabe erhalten.
2. Bei verlorenem Gastzugang den Eintrag über Kurs, angezeigten Spitznamen und ungefähre Zeit privat eingrenzen. Namensgleichheit genügt nicht als Identitätsnachweis. Keine Gastschlüssel, Raumtickets oder SDK-Tokens anfordern. Nur erforderliche Nachweise vertraulich prüfen. Bei unsicherer Zuordnung keine fremden Daten herausgeben. Öffentliche Inhalte separat prüfen und gegebenenfalls anonymisieren oder entfernen. Die Plattform verwaltet SDK-Kontodaten und Cloud-Speicher gesondert.
3. **Vorgeschlagene Betriebsfristen zur Freigabe** sind eine tägliche Sichtung der Warteschlange, sofortige Prüfung dringender Gefahren, Eingangsbestätigung bei vorhandenem Rückkanal binnen sieben Tagen und Bearbeitung von Betroffenenanfragen binnen eines Monats. Der Betreiber prüft geltende kürzere Fristen und informiert rechtzeitig über begründete Verzögerungen. Diese Ziele sind keine automatische Fristensteuerung.
4. Erledigte Meldungen werden mit der Entscheidung gelöscht. Ausgeblendete Fälle bis zur Entscheidung regelmässig überprüfen. Für Gastdaten, Archive, Sperrvermerke und externe Protokolle gibt es keine automatische Ablaufzeit. Aufbewahrungsdauer und Rechtsgrundlagen vor Freigabe festlegen. Sicherungen nur eingeschränkt zugänglich halten, eine Rotation von höchstens 30 Tagen vorsehen und vor einem Restore spätere Löschungen und Sperren anhand des geschützten Betriebsvorgangs erneut anwenden. Keine alten Einträge ungeprüft wieder freischalten.
