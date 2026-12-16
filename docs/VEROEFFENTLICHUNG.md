# Freigabe, Moderation und Löschung

Stand 15. Dezember 2026 für [#56](https://github.com/Maxiremusik/Build-and-race/issues/56) und [#106](https://github.com/Maxiremusik/Build-and-race/issues/106). Technische Grundlage für [#85](https://github.com/Maxiremusik/Build-and-race/issues/85). Kontakt, Fristen, Rechtsgrundlagen, Altersvorgaben und Portalbedingungen müssen vor dem öffentlichen Start durch den Betreiber geprüft werden.

## Was Spieler entscheiden

Auf der Website und im Spiel unter `/crazygames` genügt ein Spitzname. Solo und Zeitfahren starten ohne Freigabe. Vor dem ersten manuellen Teilen einer Zeit, einer Kursveröffentlichung oder einem Raumbeitritt erklärt ein Dialog die Folgen. **Privat bleiben** speichert die Ablehnung. **Abbrechen** lässt die bisherige Entscheidung bestehen. **Freigeben** gilt für dieses Profil auf dem Gerät. Die bisherige Freigabe aktiviert keine automatischen Uploads. Kurse teilst du weiterhin einzeln im Editor oder der Bibliothek.

Nach **Privat bleiben** fragt die Lobby auch bei einer Einladung oder einem automatischen Gruppenstart nicht erneut. Das Spiel verbindet dich erst nach einer Freigabe mit dem Raum. Mit **Freigabe ändern** im Multiplayer-Dialog kannst du die Entscheidung ändern, ohne den Raumcode neu einzugeben. Anschliessend wählst du **Beitreten** oder **Lobby erstellen**. Die [Speicherwege](SPEICHERZUGRIFFE.md#antworten-beim-spielstart-und-in-der-lobby) hängen vom Browser und der verfügbaren Profilkennung ab.

**Automatisches Teilen** ist anfangs aus. Beim Start und im **Fahrerprofil** beantwortet der Spieler die Frage **Solo-Bestzeiten teilen?** mit **Privat bleiben** oder **Automatisch teilen**. Die Speicherwahl hat darauf keinen Einfluss. Nach Aktivierung sendet das Spiel jede neu beendete, vollständig aufgezeichnete Solofahrt zur Prüfung, auch Fahrtraining und Zeitfahren. Der Server führt die beste Zeit. Die Wahl erlaubt weder Raumbeitritte noch das Veröffentlichen eigener Kurse. Ausschalten beendet die Automatik. Die einzelne Freigabe im Ergebnis bleibt möglich.

**Fahrerprofil → Freigabe ändern** erlaubt den Widerruf und verlässt eine offene Lobby. Die Einstellung betrifft zukünftige Übermittlungen. Bereits gesendete Daten können beim Server angekommen sein. Für bestehende Einträge gibt es **Fahrerprofil → Löschung beantragen**. Das Löschen der Browserdaten entfernt die lokale Zuordnung und kann diesen Weg erschweren.

| Vorgang | Spielserver und andere Empfänger | Für andere Fahrer sichtbar |
| --- | --- | --- |
| Lokal fahren oder fortsetzen | Lokaler Spielstand einschließlich Eingaben und Ghost. Bei aktivem CrazyGames Data Module und [erlaubtem Abgleich](SPEICHERZUGRIFFE.md#speicherwahl-im-race-hub) werden ausgewählte Spielstände mit der Plattform abgeglichen, darunter persönliche Zeiten, Sektoren und gespeicherte Kurse. [Umfang der Synchronisierung](../TESTING.md#crazygames-spielstände) | Keine öffentliche Fahrt |
| Rangliste ansehen | Der Client sendet den SHA-256-Wert der Streckenversion. Eine vorhandene Gastkennung dient der persönlichen Platzierung. Bei aktiven Onlinefunktionen erfolgt diese Abfrage auch nach dem ersten Fahrtraining auf Palm Sprint. | Kein neuer Eintrag. Erst die Freigabe und das Teilen der Fahrt ermöglichen eine Veröffentlichung. |
| Solofahrt teilen | Ohne Gastschlüssel reserviert der Client nach der Freigabe zuerst eine Gastkennung. Die eigentliche Übermittlung enthält Strecke, Eingaben, Physikstand, Spitzname und Fahrzeug zur Nachsimulation. Rohbefehle werden verworfen. Für die Moderation bleibt bei neuen Replays auf eigenen Strecken die Geometrie ohne privaten Titel und ursprüngliche Bauteil-IDs erhalten. | Bestzeit, Platz, Name, Sektoren, Fahrzeug mit Lackierung und abspielbare Fahrspur. Eine langsamere Fahrt kann den Namen aktualisieren. |
| Multiplayer | Der Server verarbeitet Raumticket, Gastkennung, gewählten Kurs und Steuereingaben. Er archiviert Strecke und eigenes Rundenergebnis je Teilnehmer. | Mitspieler sehen Fahrer, Auto, Ping, Fahrverlauf, Reaktionen und Ergebnisse. Öffentliche Räume listen Host, Kurs, Spielerzahl und Raumcode. Auch bei privatem Raumcode sind Bestzeiten und Replays öffentlich. |
| Kurs veröffentlichen und bewerten | Der Server speichert den Kurs mit Zuordnung zum Gast. Pro Gast und Kurs zählt eine Stimme. | Autor, Titel, Umgebung, Layout, Zahl der Likes und Dislikes. Andere Spieler können lokale Kopien behalten. |
| Melden | Nur Kategorie und Verweis vom Client. Der Server ergänzt Zeitpunkt und betroffenen Inhalt für die Prüfung. Bei Layouts gehört die Geometrie dazu, auch wenn die Lobby endet. Keine Identität des Meldenden, kein Freitext und keine IP im Meldedatensatz. | Keine öffentliche Meldung |

Das Spiel verwendet Gastschlüssel als geheime Zugangsberechtigung. SQLite enthält den Hash des Schlüssels. Der Gastschlüssel, Raumtickets und die lokale Freigabe werden nicht mit dem SDK synchronisiert. Die Einwilligungsversion wird bei öffentlichen Schreibvorgängen und beim Beitritt geprüft. Sie verhindert versehentliche Übermittlung durch alte Clients und stellt keinen Nachweis einer Portalidentität dar.

Gast, SDK-Konten und temporäre Sitzungen haben getrennte Speicherbereiche. Die Serverzugänge eines SDK-Kontos gelten nur während der jeweiligen Anmeldung. Ein zufälliges lokales Merkmal bindet die Aufnahme an diesen Bereich. Ältere oder fremde Aufnahmen ohne passendes Merkmal bleiben lokal spielbar. Beim Profilwechsel schliessen sich offene Rückfragen, wartende Schreibaufträge verfallen. Weder eine Wiederherstellung noch ein Verbindungsfehler startet einen erneuten Upload.

## Portal und Inhaltsprüfung

Am 16. Dezember 2026 für den Basic Launch im eigenen iframe geprüft. Die [Multiplayer-Regeln](https://docs.crazygames.com/requirements/multiplayer/) verlangen Moderation von Nutzerinhalten in beiden Phasen. Nach [Ziffer 4.5 der Developer Terms](https://files.crazygames.com/documents/developer_terms_20260414.pdf) fallen auch frei gewählte Namen in die Verantwortung des Entwicklers. Vor dem Start die tatsächliche Betreuung, den Meldeweg und den Betrieb der Filter nachweisen. [Konten](https://docs.crazygames.com/requirements/account-integration/), [Spielvorgaben wie disableChat](https://docs.crazygames.com/sdk/game/) und die [offenen Portaltests](CRAZYGAMES.md) getrennt prüfen.

- Beim SDK-Gruppenstart wird nach Freigabe eine ungelistete Lobby mit Palm Sprint und Standardregeln erstellt. Das SDK erhält den Beitrittscode nur bei einer für Freunde offenen Gruppe, einer offenen öffentlichen Lobby oder der Linkerstellung. Jeder mit Code kann bei freiem Platz beitreten. Auch dort können Namen, Zeiten und Replays öffentlich werden.

- Der Multiplayer zeigt den verfügbaren CrazyGames-Spitznamen vor dem Beitritt an. Für Soloveröffentlichungen und Kurse wird der im Spiel gewählte Name verwendet. Es gibt keine Anmeldung über den Namen.
- Die drei festen Reaktionen bleiben die einzige Nachrichtenfunktion. Die Plattformvorgabe `disableChat` unterbindet Anzeige und Versand. Es gibt keinen freien Chat.
- Der Server normalisiert Fahrer- und Kursnamen, prüft Zeichen, offensichtliche Kontaktangaben und ausgewählte Beleidigungen. Ersatznamen sind **Gastfahrer** und **Community Track**. Bei Kursveröffentlichungen gilt zusätzlich die unten beschriebene automatische Prüfung.
- In Kursdetails, Lobby und Rangliste führt **Melden** zur passenden Auswahl. Meldungen derselben Kategorie zum selben Ziel werden zusammengefasst. Bei einer Fahrermeldung aus der Rangliste bleiben die gemeldeten Wertungen mit dem Fall verknüpft, bis sie ersetzt oder gelöscht werden oder der Fall abgeschlossen ist. Eine Meldung allein sperrt nichts.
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

### Einrichtung

1. [Sicherung erstellen](../DEPLOYMENT.md) und das Update zuerst mit einer isolierten Kopie erproben. Schema 8 übernimmt offene Fälle und Sperren und setzt den ersten Löschzeitpunkt für bestehende Profile auf 24 Monate nach dem Update. Laufende Räume und Betreibersitzungen enden beim Prozessneustart.
2. Für jeden verwendeten Schlüssel **unabhängig** 32 zufällige Bytes als 64 kleine Hexzeichen erzeugen, etwa mit `openssl rand -hex 32` in einer geschützten Umgebung. Die Werte in der privaten Serverkonfiguration oder einem Secret-Manager hinterlegen. Compose reicht die drei Variablen nur an das Spielbackend durch. Keine produktiven Schlüssel in Git, in Befehlsargumenten oder in der Ausgabe eines CI-Laufs verwenden.
3. Den Dienst neu starten. Über HTTPS **/admin** im eigenen Browserprofil für den Betrieb öffnen. Der Proxy muss den ursprünglichen Host erhalten und darf die Admin-Seiten und die API weder cachen noch protokollieren. Die HTTP-Ausnahme ist für lokale Tests auf dem Loopback-Host gedacht. Auf dem Server laufen Website und eingebettetes Spiel mit derselben Warteschlange.
4. Mit dem Schlüssel der zugewiesenen Rolle anmelden, die sichtbaren Bereiche prüfen und nach der Bearbeitung **Abmelden** wählen. Der Server begrenzt jede Sitzung auf 30 Minuten und setzt ein Cookie mit `Secure`, `HttpOnly` und `SameSite=Strict`. Er prüft Herkunft, Sitzungskennung und CSRF-Wert. Die Verwaltungsseite lädt keine Spielmodule, SDKs oder Analysedienste und lässt sich in keinen Frame einbetten. Den Schlüssel im Browser nicht speichern. Bei Verlust oder Personalwechsel den betroffenen Rollenschlüssel wechseln und den Server neu starten.

| Variable | Berechtigung |
| --- | --- |
| `MODERATION_TOKEN` | Bestehender privilegierter Serverzugang. Ausschliesslich auf dem Server verwahren. Im Browser ist dieser Wert als Anmeldeschlüssel ungültig. |
| `ADMIN_MODERATOR_KEY` | Erforderlich für das Portal. Meldungen, AutoMod, Inhalte, Profile, Wertungen, Stimmen, Räume und Sperren. Löschanträge und Vorgangsnummern bleiben ausgeblendet. |
| `ADMIN_ERASURE_KEY` | Optional. Enthält die Moderationsrechte und zusätzlich Einsicht, Schliessung und Ausführung von Löschanträgen. Nur an die dafür Verantwortlichen ausgeben. |

Das Portal bleibt bei fehlendem Server- oder Moderationsschlüssel, ungültigem Format oder gleichen Schlüsseln gesperrt. Ein leerer Löschschlüssel deaktiviert die erweiterte Rolle. Meldungen, AutoMod und Löschanträge gehen weiterhin ein. Das Portal verwendet für geschützte Daten JSON-Anfragen an `/api/community/moderation`. Die bisherige Server-Schnittstelle mit Bearer-Authentisierung bleibt für vertrauenswürdige Serverprozesse verfügbar und hat volle Rechte. Sie liefert mit `GET` die Fallliste, mit `?id=<Fallnummer>` die Details und akzeptiert Entscheidungen mittels `POST`. Die Filter `kind`, `status`, `number`, `from` und `until` (Unix-Millisekunden, Ende exklusiv) greifen vor dem Limit von 50 Fällen. Weitere Seiten über `offset` oder den bisherigen Parameter `after` abrufen.

### Fall bearbeiten

- **Übersicht und Posteingang** zeigen offene Meldungen, AutoMod, Sperren und je nach Rolle Löschanträge. Eine Kachel öffnet die passende Liste. Im Posteingang nach Fallart, Status, UTC-Datum oder interner Fallnummer filtern. Die ältesten Fälle stehen zuerst. Die Fallnummer ist von der privaten Vorgangsnummer des Antragstellers getrennt.
- **Fahrer und Strecken** erlauben das Öffnen oder Anlegen eines Falls ohne Spielermeldung. Bei Namensgleichheit den Profilverweis und verknüpfte Veröffentlichungen, Wertungen oder Raumplätze abgleichen. Vor einer Entscheidung Fallnummer, Ziel, Zeitpunkt, aktuellen Inhalt, Zahl weiterer Einträge, betroffene Räume und Wünsche prüfen.
- **Fahrer** betreffen alle Veröffentlichungen und Zeiten dieses Profils. Eine vorläufige Sperre verbirgt sie und verhindert weitere Veröffentlichungen und Beitritte. Anonymisieren ersetzt den Namen dauerhaft durch „Gastfahrer“. Entfernen löscht öffentliche Kurse und Zeiten und sperrt das Profil für Veröffentlichungen. Die Gastzuordnung bleibt erhalten.
- **Titel** betreffen bei einer zugeordneten Community-Veröffentlichung nur diesen Upload. Bei einem Namensproblem den Titel neutralisieren. Entfernen löscht den Upload samt Stimmen. Bei direkt importierten Lobbykursen und älteren Fällen ohne eindeutige Zuordnung die angezeigte Layoutreichweite beachten.
- **Layouts** in der 2D-Vorschau prüfen. Eine Layoutsperre trifft alle identischen Geometrien derselben Umgebung, auch umbenannte oder umsortierte Kopien und direkte Lobbyimporte. Entfernen löscht zugehörige Kurse, Stimmen, Wertungen, Replays und Archivkopien. Die Serienwertung einer gesperrten Community-Kopie eines mitgelieferten Kurses bleibt erhalten.
- **AutoMod** zeigt den betroffenen Upload und das ausgelöste Feld. Freigabe und neutrale Freigabe sind oben beschrieben. Eine Entfernung erfasst keine fremden Kopien desselben Layouts.
- **Ranglisten und Replays** zeigen Fahrer, Streckenversion, Zeit und die vorhandene Fahrspur. Den Regler mit den Pfeiltasten bewegen. Bei alten Wertungen können Geometrie oder Aufzeichnung fehlen. Ausblenden, Freigeben und Entfernen wirken hier nur auf die einzelne Wertung samt Replay. Eine bessere Zeit erhält einen neuen Verweis.
- **Bewertungen** lassen sich über den Kurs oder direkt öffnen. Vor dem Entfernen der Einzelstimme Profilverweis, Kursnummer und Richtung prüfen. Die Zähler ändern sich in derselben Transaktion.
- **Räume** zeigen Kurs, Teilnehmer, Spielleitung und Wünsche. Nur den gewählten Wunsch zurückziehen, einen Teilnehmer für diesen Raum ausschliessen oder den gesamten Raum schliessen. Die Spielleitung wechselt bei Bedarf. Raumaktionen erzeugen keine dauerhafte Sperre. Bei Bedarf über den verknüpften Eintrag einen separaten Fall eröffnen.
- **Sperren** listet ausgeblendete Einträge, dauerhafte Anonymisierungen und Entfernungen. Nur vorläufige Sperren lassen sich aufheben. Unabhängige Sperren bleiben wirksam. Geschlossene Räume und deren Tickets werden durch eine Freigabe nicht wiederhergestellt. Ungültige Wünsche entfallen. Bereits geladene oder lokal kopierte Inhalte können nicht zurückgerufen werden.

**Verwerfen** schliesst eine unbegründete Meldung. Bei einem zurückgezogenen Löschantrag **Zurückgezogenen Antrag schließen** wählen. Beides erhält die Spielerdaten. Im Bestätigungsdialog liegt der Fokus zuerst auf **Abbrechen**. Für die endgültige Gastlöschung zusätzlich die Vorgangsnummer abgleichen und das Kontrollkästchen aktivieren. Nur ein offener, dem Gast serverseitig zugeordneter Antrag kann diese Aktion auslösen.

**Bei Zeitüberschreitung oder paralleler Bearbeitung** zunächst den neu geladenen Serverstand prüfen. Bleibt die Verbindung unterbrochen, nach Wiederherstellung **Aktualisieren** wählen. Keine endgültige Entscheidung auf Verdacht wiederholen. Eine geänderte Fassung erfordert eine erneute Prüfung.

### Entscheidungsnachweis und Sicherungen

Die SQLite-Tabelle `decisions` ist nur für den berechtigten Datenbankbetrieb zugänglich. Sie enthält Zeitpunkt, Bereich, Aktion, Ergebnis und ggf. interne Fallnummer oder gekürzten Prüfwert einer zufälligen Eintragskennung. Sie enthält keine Namen, Fallinhalte, Vorgangsnummern, Gastschlüssel oder Anmeldedaten. Die Bereinigung löscht Einträge älter als 30 Tage beim Start und danach stündlich. Der Zugriff auf Sicherungen ist ebenso eng zu begrenzen. Keine Anfrage- oder Antwortkörper, Cookies, Header, Bildschirmaufnahmen oder Datenbankauszüge in Logs, Analysedienste oder GitHub übernehmen.

Sicherungen verschlüsseln und spätestens nach 30 Tagen rotieren. Vor einer Wiederherstellung die Sicherung in einem getrennten Volume öffnen. Spätere Löschungen und Sperren über den geschützten Betriebsvorgang nachziehen und die Ergebnisse prüfen, bevor der Dienst öffentlich erreichbar ist. Das minimale Entscheidungsprotokoll allein enthält dafür zu wenig Zuordnungsdaten. Lokale Browserdaten, CrazyGames-Spielstände und fremde Kopien separat behandeln.

## Anfragen, Kontakt und Fristen

Für Auskunft, Berichtigung, Widerspruch oder Löschung den **privaten Kontakt im Impressum** verwenden. Auf der Website ist er über `/impressum`, im Portal über **Impressum und Kontakt** erreichbar. Der Betreiber prüft die Erreichbarkeit vor Freigabe. Keine personenbezogenen Daten in GitHub-Issues oder Testdaten eintragen.

1. Wer den Gastzugang noch hat, beantragt im Fahrerprofil des zugehörigen Browsers die Löschung vor dem Abmelden oder Leeren des Speichers. Die Anfrage nutzt den vorhandenen Gastzugang ohne Preisgabe des Schlüssels an den Support. Die angezeigte Vorgangsnummer privat aufbewahren. Sie entspricht dem Feld `receipt` in der Detailansicht und erteilt keine Zugriffsrechte. Der Betreiber prüft den Vorgang vom Typ `erasure` und führt `erase` aus. Eine andere Person kann über eine Meldung keine Kontolöschung auslösen. Bei einer aktiven manuellen Layoutsperre bleibt der Fall ohne Gastbezug, Titel und Layoutkopie für die spätere Freigabe erhalten.
2. Bei verlorenem Gastzugang den Eintrag über Kurs, angezeigten Spitznamen und ungefähre Zeit privat eingrenzen. Namensgleichheit genügt nicht als Identitätsnachweis. Keine Gastschlüssel, Raumtickets oder SDK-Tokens anfordern. Nur erforderliche Nachweise vertraulich prüfen. Bei unsicherer Zuordnung keine fremden Daten herausgeben. Öffentliche Inhalte separat prüfen und gegebenenfalls anonymisieren oder entfernen. Die Plattform verwaltet SDK-Kontodaten und Cloud-Speicher gesondert.
3. **Vorgeschlagene Betriebsfristen zur Freigabe** sind eine tägliche Sichtung der Warteschlange, sofortige Prüfung dringender Gefahren, Eingangsbestätigung bei vorhandenem Rückkanal binnen sieben Tagen und Bearbeitung von Betroffenenanfragen binnen eines Monats. Der Betreiber prüft geltende kürzere Fristen und informiert rechtzeitig über begründete Verzögerungen. Diese Ziele sind keine automatische Fristensteuerung.
4. Ausgeblendete Fälle und verbleibende Sperrvermerke regelmässig überprüfen. [Inaktive Gastprofile](DATENSCHUTZ.md#inaktive-gastprofile) samt zugehörigen Daten löscht der Server nach 24 Monaten automatisch. Ein Löschantrag verlängert diese Frist nicht. Anträge zeitnah bearbeiten. Vor einer Wiederherstellung spätere Löschungen und Sperren anhand des geschützten Betriebsvorgangs erneut anwenden.
5. Support-Mails und Anhänge spätestens 90 Tage nach Abschluss manuell aus allen Ordnern einschliesslich Papierkorb entfernen. Begründete Ausnahmen nur so lange aufbewahren wie erforderlich. Die [Betriebsfristen](DATENSCHUTZ.md#löschfristen-im-betrieb) für eigene Logs und die Sicherungen von Netzdachs separat kontrollieren.
