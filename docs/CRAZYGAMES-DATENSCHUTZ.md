# CrazyGames im eigenen iframe · Textvorschlag zur Prüfung

**Stand 16. Dezember 2026. Offen in [#117](https://github.com/Maxiremusik/Build-and-race/issues/117).** Dieser Vorschlag wird an keiner Spielroute ausgeliefert. Die Freigabe in [#124](https://github.com/Maxiremusik/Build-and-race/pull/124) gilt für die dort dokumentierte Fassung. Die Hinweise für neue Funktionen und die Quellenänderungen brauchen eine eigene Entscheidung des Betreibers.

## Welche Stellen betroffen sind

- In `server/privacy.js` den letzten Absatz zum Gastschlüssel sowie den Abschnitt **CrazyGames und Spielstandabgleich** in beiden Sprachen prüfen. Die folgenden Vorschläge setzen die Freunde-Lobby und einen für die Installation freigeschalteten, freiwilligen Abgleich voraus. Bleibt der Abgleich deaktiviert, das in der endgültigen Fassung ausdrücklich sagen.
- In den Feldern `transfers`, `retention` und `minors` von `server/datenschutz.public.json` und einer allfälligen Installationsfassung die Bezugnahme auf Juni 2024 durch die nachgeprüfte [CrazyGames-Fassung vom September 2025](https://www.crazygames.com/privacy-policy) ersetzen. Die aktuelle Fassung nennt weiterhin die Übermittlung aus dem EWR mit geeigneten Garantien, mögliche frühere Löschung oder Archivierung bei Inaktivität und die Altersregeln des jeweiligen Angebots. Diese Angaben beschreiben die Plattform. Die Fristen des Spielservers sind separat nachzuweisen.
- Über die üblichen Serverdaten und allenfalls öffentliche Ranglisten oder Replays weiterhin vor einem Onlinebeitritt informieren. Auch eine ungelistete Lobby kann zu einem öffentlichen Ergebnis führen. Die automatische Ranglistenabfrage nach dem Training ist in #124 gesondert beschrieben.
- Die in `DATENSCHUTZ_JSON` hinterlegten Felder haben Vorrang vor der Projektfassung. Ein Update des Repos allein ersetzt diese Angaben auf dem Host nicht. Vor einem Wechsel Inhalt und Dienste privat vergleichen. Keine privaten Nachweise, Anfragen, Schlüssel oder Adressen in Issues oder Protokolle kopieren.

## Deutsch

### Gastzugang

Als Gast behältst du den Schlüssel im Browserspeicher. Mit CrazyGames-Konto gilt ein eigener Gastzugang nur für die aktuelle Sitzung. Dein CrazyGames-Name dient nicht zur Anmeldung am Spielserver. Wenn das Spiel keine dauerhafte Profilkennung erhält, gilt deine Speicherwahl nur für die aktuelle Sitzung.

### CrazyGames und Spielstandabgleich

Nur die Portalversion lädt beim Start die CrazyGames-Schnittstelle (SDK), auch für Gäste. Dabei können Netzwerkadresse und Browserangaben an die Plattform gelangen. Das Spiel liest Sprache, Gerätetyp, Ton- und Chatvorgaben und gegebenenfalls Profildaten wie Spitznamen und Kennung. Es meldet Lade- und Spielphasen, Raumkennung und Beitrittsstatus.

Bei offenen öffentlichen Lobbys, beim Erstellen einer privaten Lobby mit freien Plätzen und beim Erstellen eines Einladungslinks erhält das SDK den Raumcode. Private Lobbys bleiben ungelistet. Nur wer sie erstellt, meldet sie automatisch als für Freunde beitretbar. Wer den Code kennt, kann beitreten, solange die Lobby offen ist und Platz hat.

Nur mit deiner Speicherfreigabe gleicht das Spiel auch vorhandene Profil- und Fahrzeugeinstellungen, Rennoptionen, Serien, abgeschlossene Serienstrecken, eigene Strecken und private Bestzeiten samt Streckenlayout und Zwischenzeiten über das SDK ab. Bei Bedarf ordnet ein zufälliger Schlüssel den lokalen Spielstand dem SDK-Spielstand zu. Gastzugang zum Spielserver, Raumtickets, Freigaben, Eingaben und Ghosts bleiben vom Abgleich ausgenommen.

CrazyGames kann beim SDK-Start bereits gespeicherte Spielstände vorladen. Bereits an das SDK übergebene Gaststände speichert CrazyGames zunächst im Browser. Beim Anmelden lädt CrazyGames den Kontospielstand oder übernimmt die Gastdaten, wenn noch kein Kontospielstand vorliegt. Das Konto kann den Spielstand auf anderen Geräten bereitstellen. Beim Abmelden wechselt das SDK zurück zum Gaststand. Deine Speicherwahl im Spiel steuert diese automatischen Vorgänge der Plattform nicht.

## English

### Guest access

Guests keep the key in browser storage. With a CrazyGames account, separate guest access lasts only for the current session. Your CrazyGames name cannot sign you in to the game server. When the game receives no persistent profile ID, your storage choices last only for the current session.

### CrazyGames and save syncing

Only the portal version loads the CrazyGames interface (SDK) at startup, including for guests. This may send your network address and browser details to the platform. The game reads language, device type, sound and chat settings and, when available, profile details such as your nickname and ID. It reports loading and gameplay states, room ID and join availability.

The SDK receives the room code for open public lobbies, when you create a private lobby with available slots and when you create an invitation link. Private lobbies stay unlisted. Only the creator automatically reports them as joinable by friends. Anyone with the code can join while the lobby is open and has space.

Only with your storage permission does the game sync existing profile and car settings, race options, series, completed series courses, custom tracks and private records with layouts and split times via the SDK. Where needed, a random key links a local save to the SDK save. Sync excludes guest credentials for the game server, room tickets, permissions, inputs and ghosts.

CrazyGames may preload previously stored game data at SDK startup. CrazyGames stores guest saves already shared with its SDK in the browser. At sign-in, it loads the account save or transfers the guest data if there is no account save yet. Account saves may be available across devices. At sign-out, the SDK switches back to guest data. Your in-game storage choice does not control these automatic platform actions.

## Vor einer neuen Freigabe

1. In der echten Vorschau die über [Game](https://docs.crazygames.com/sdk/game/), [User](https://docs.crazygames.com/sdk/user/) und [Data](https://docs.crazygames.com/sdk/data/) tatsächlich ausgetauschten Daten prüfen. Dabei als Gast und mit Testkonten die deaktivierte und aktivierte Speicherung, den Widerruf und einen Kontowechsel durchspielen.
2. Für jede Übermittlung Zwecke, Empfänger, Rechtsgrundlage, Speicherort und Löschung prüfen. Die [Developer Terms, insbesondere Ziffer 10](https://files.crazygames.com/documents/developer_terms_20260414.pdf) begrenzen den Austausch personenbezogener Daten. Den Umfang einer schriftlichen Vereinbarung vor der Übermittlung klären. Das gilt auch für verknüpfbare Kennungen, Streckennamen und Einladungen.
3. Beide Sprachen durch den Betreiber mit der Betriebskonfiguration abgleichen und die neue Fassung gesondert freigeben. Änderungen bis dahin als Entwurf behandeln. Nach dem Rollout HTML, Dialoge und CDN über den [Freigabecheck](CRAZYGAMES.md) vergleichen. Die technische Prüfung kann Vertragslage und Rechtmässigkeit nicht feststellen.
