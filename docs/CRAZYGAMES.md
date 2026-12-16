# Build & Race auf CrazyGames

**Prüfstand 16. Dezember 2026 · Basic Launch im eigenen iframe**

Der lokale Build ist bereit für die Prüfung in der Vorschau. Für die Einreichung fehlen die Abnahme der öffentlichen Installation, die Bestätigung zu Rechten und Datenschutz, die echte Portalprüfung und die Medien. Diese Liste trennt lokale Ergebnisse von der Freigabe durch Betreiber und CrazyGames.

| Einstellung | Vorgesehener Wert |
| --- | --- |
| Spieladresse | `https://playbuildandrace.com/crazygames` auf der eigenen Domain. Auch `/crazygames/` antwortet direkt. Die [FAQ](https://docs.crazygames.com/faq/) lässt eigenständige Hosts zu. |
| Phase | [Basic Launch](https://docs.crazygames.com/requirements/intro/) mit HTML5-SDK v3, ohne Spielwerbung, Käufe und externe Anmeldung |
| Spiel | WebGL 2, acht mitgelieferte Strecken, Editor, Solo, Zeitfahren, online bis acht Fahrer. Die Lobbygrösse im Portal angeben. |
| Start | Desktop im Querformat, Tastatur und Maus. Bei Mobilfreigabe Touch im Querformat prüfen. Das Hochformat wurde zusätzlich getestet. |
| Betrieb | `GAME_BACKEND=online` für Onlinefunktionen. Bei ausstehender Freigabe von Community und Bestenlisten kann `web-only` diese Funktionen im Portal bis zur Abnahme ausschalten. Das SDK lädt dort weiterhin. |

## 1. Rechtliches

### Vor der Einreichung entscheiden

- [ ] **Betreiber, Kontakt und Datenwege** nach [#117](https://github.com/Maxiremusik/Build-and-race/issues/117) bestätigen. Die [private Impressumscheckliste](IMPRESSUM-CHECKLISTE.md) umfasst Rechtsform, Zuständigkeit, vollständige Anschrift und Kontaktweg. Die [Spielhinweise](DATENSCHUTZ.md) mit der tatsächlich aktiven Infrastruktur abgleichen. Hosting, Sicherungen, Proxy, E-Mail, Portal, Länder, Garantien, Fristen, Auskunft und Löschung einbeziehen. Für den Schweizer Betreiber sind insbesondere die EDÖB-Hinweise zur [Information](https://www.edoeb.admin.ch/de/informationspflicht), [Bekanntgabe ins Ausland](https://www.edoeb.admin.ch/de/bekanntgabe-von-personendaten-ins-ausland) und [Speicherung im Browser](https://www.edoeb.admin.ch/de/merkblatt-cookies) relevant.
- [x] **Projektfassung übernehmen.** Der Betreiber hat die Hinweise aus [#124](https://github.com/Maxiremusik/Build-and-race/pull/124) in beiden Sprachen freigegeben. Die Fassung ist seit 16. Dezember in `main`. Der [Freigabevermerk](DATENSCHUTZ.md#separater-freigabevermerk) und die Schutzprüfungen für fehlende Anschriften und eigene Installationen bleiben erhalten.
- [ ] **Auslieferung abgleichen.** Der öffentliche Host lieferte am 16. Dezember um 07:32 MEZ noch `index-D35buh40.js`. In beiden Sprachen wichen alle sechs betreiberspezifischen Abschnitte von #124 ab. Die Entwurfsmarkierung fehlte bereits. Den gemeinsamen Server- und Clientstand aktualisieren und den Vorrang einer eigenen Fassung in `DATENSCHUTZ_JSON` prüfen. Die vollständige Anschrift in `IMPRESSUM_ADDRESS` beibehalten. [Anleitung für den Wechsel](../DEPLOYMENT.md#datenschutz-vor-dem-öffentlichen-start).
- [ ] **Ergänzung zum Portal prüfen.** Die [aktuelle CrazyGames-Richtlinie](https://www.crazygames.com/privacy-policy) nennt September 2025. Die Projektfassung aus #124 bezieht sich auf Juni 2024. Der [zweisprachige Nachtrag](CRAZYGAMES-DATENSCHUTZ.md) behandelt zusätzlich die Freundesgruppe und die automatischen Speicherwechsel der Plattform. Er liegt getrennt zur Freigabe vor.
- [ ] **Vertragsumfang prüfen.** Nach den [Developer Terms vom 14. April 2026](https://files.crazygames.com/documents/developer_terms_20260414.pdf) gelten Entwickler und Maxflow für die jeweiligen Daten als eigenständig Verantwortliche. Ziffer 10.3 sieht für den Austausch personenbezogener Daten eine gesonderte schriftliche Vereinbarung vor. Klären, was sie für Anzeigenamen, Einladungen, verknüpfbare Kennungen, Spielstände und eigene Strecken abdeckt. Ziffer 10.2 regelt auch weitergehende Datennutzung und Eigenwerbung. Bei Unklarheit die betroffenen Funktionen bis zur Klärung auslassen. Zustimmung im Spiel ersetzt keine Vereinbarung der Parteien.
- [ ] **Zielgruppe und Speicherzugriffe** pro Zielmarkt prüfen. Das reguläre Portal richtet sich an Personen ab 13 bzw. dem örtlichen Mindestalter. CrazyGames verlangt [PEGI-12-taugliche Inhalte](https://docs.crazygames.com/requirements/gameplay/). Das ist keine Altersprüfung. Die Projektdokumentation schliesst Kinder ein. Es gibt keinen verifizierten Elternnachweis im Spiel. Bei einschlägigem Recht insbesondere [DSGVO, Art. 3, 6, 8, 13, 27 und 35](https://eur-lex.europa.eu/legal-content/EN-DE/TXT/?uri=CELEX%3A32016R0679), [§ 25 TDDDG](https://www.gesetze-im-internet.de/ttdsg/__25.html) und für die USA die [FTC-Hinweise zu COPPA](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) bewerten. Die erforderliche Beteiligung von Eltern hängt unter anderem von Land, Alter, Zweck und Rechtsgrundlage ab. Die Prüfung gilt für das reguläre Portal. Eine gesonderte Freigabe für ein Kinderportal liegt nicht vor.
- [ ] **Rechte und Herkunft** nach [#118](https://github.com/Maxiremusik/Build-and-race/issues/118) privat dokumentieren. Titel, Logo, Illustrationen einschliesslich Generatorbedingungen, Film, Ton, Schriften, Modelle, Drittbeiträge und spätere Marketingmedien abgleichen. Die [Assetliste](../ASSETS.md) dokumentiert die Herkunftsangaben im Projekt. Ziffern 3.8 und 7 der [Developer Terms](https://files.crazygames.com/documents/developer_terms_20260414.pdf) betreffen insbesondere ausreichende Nutzungsrechte und Softwarelizenzen, die Maxflow eigene Pflichten auferlegen würden. Solche Fälle vorab gesondert schriftlich klären.

### Bereits umgesetzt und geprüft

- `/licenses.txt` enthält Projektlizenz, Three.js, @noble/hashes, Vite-Clienthelfer und beide Barlow-Familien. Die Hinweise sind im Impressum der Website verlinkt und im iframe als Text aufklappbar. Die Serverpakete haben eigene Lizenzdateien.
- Direkt beim ersten Training, im Hub und vor der Veröffentlichung ist der Datenschutz erreichbar. Im Portal bleibt der Dialog im Spiel. Mit synthetischen Daten wurden Ablehnung, Widerruf, Löschantrag und serverseitige Löschung einschliesslich Replay getestet. Die [Speicherübersicht](SPEICHERZUGRIFFE.md) trennt Browser, Spielserver und SDK. Der Löschweg für Kontodaten bei der Plattform bleibt separat.
- Eine Onlinefahrt kann auch mit privatem Raumcode zu einer öffentlichen Zeit samt Replay führen. Das steht in der Freigabe. Vor dem Betrieb prüfen, ob der gemeinsame Dialog für Teilnahme und Veröffentlichung im Zielmarkt ausreicht. Eine abgelehnte Veröffentlichung lässt Solofahrten zu.

## 2. Sicherheit und öffentliche Auslieferung

Die Änderungen zu [#119](https://github.com/Maxiremusik/Build-and-race/issues/119) betreffen die Browser-Schutzrichtlinien und Betriebsmetriken. Website, Portal, Rechtstexte und Verwaltung haben getrennte Regeln. Nur das Portal darf das vorgesehene SDK-Skript laden. Die beiden bekannten SDK-Stilblöcke sind über Hashes freigegeben. Bei einem SDK-Update die Stile und den Verbindungsaufbau in der Vorschau prüfen. Die Seite für die Verwaltung bleibt gegen Einbettung gesperrt.

- [x] Automatisiert geprüft wurden unter anderem Rollentrennung, Sitzungen, Wiederverbindung, Eingabegrenzen, abgewiesene Fremdursprünge, Moderation, Gastlöschung sowie die Einschränkung von `/metrics` auf direkten Loopback-Zugriff. `/health` bleibt öffentlich. Das ist eine defensive Code- und Funktionsprüfung. Die produktive Infrastruktur wurde nicht belastet.
- [ ] **Host und CDN** nach [#125](https://github.com/Maxiremusik/Build-and-race/issues/125) prüfen. Der öffentliche HTML-Abruf enthielt einen zusätzlichen externen Entwicklerlink, eine Umschreibung der Kontaktadresse mit JavaScript und noch keine Lizenzdatei. Die Portaloberfläche blendet den bekannten Link aus. Den Zusatz an der Quelle für beide Portalpfade entfernen. Der Spielserver setzt jetzt `no-transform` für die HTML-Rechtstexte. Am [CDN](../deploy/cloudflare/README.md) kontrollieren, dass Anschrift und Kontakt mit ausgeschaltetem JavaScript lesbar bleiben.
- [ ] **Betrieb** nach [DEPLOYMENT.md](../DEPLOYMENT.md) prüfen. Nur HTTPS und WSS öffentlich betreiben, Proxy-Vertrauen passend konfigurieren, Verwaltungszugänge und Löschberechtigung trennen, Protokolle minimieren, Wiederherstellung und anschliessende Löschungen durchspielen. Für Fehler, Moderation und Support eine erreichbare Person festlegen. Ziffer 4.6 der [Developer Terms](https://files.crazygames.com/documents/developer_terms_20260414.pdf) betrifft Aktualisierungen, Fehlerbehebung und Unterstützung.

## 3. SDK und Einbettung

| Thema | Lokaler Stand | Abnahme im echten Portal |
| --- | --- | --- |
| Frame-Kette · [#120](https://github.com/Maxiremusik/Build-and-race/issues/120) | Die öffentlich beobachtete Frame-Freigabe lässt sich jetzt mit `CRAZYGAMES_FRAME_ANCESTORS=crazygames` reproduzieren. Beide Portalpfade und Einladungsparameter verwenden dasselbe Spiel. Website und Administration bleiben getrennt. | Alle Vorfahren des iframe prüfen. Der [offizielle Satz](https://docs.crazygames.com/resources/html5/sitelock/) umfasst HTTPS-Subdomains sowie `capacitor://*.crazygames.com` für iOS. Keine zweite, widersprechende Richtlinie am Proxy setzen. |
| Start · [#121](https://github.com/Maxiremusik/Build-and-race/issues/121) | Das [SDK](https://docs.crazygames.com/sdk/intro/) lädt nur im Portal. Der erste Klick auf **Losfahren** startet während des überspringbaren Intros das private Training. Der [Game-Adapter](https://docs.crazygames.com/sdk/game/) meldet `gameplayStart` ab dem ersten steuerbaren Bild, auch wenn das Training auf die erste Eingabe wartet. Ladeansicht, Countdown, Menü, Zuschauer und Replay zählen nicht. | SDK-Ereignisse in der Vorschau beobachten. Bei Pause, Ziel oder Abbruch muss die aktive Phase enden. Nur tatsächliches Weiterspielen darf eine neue starten. Auch verzögerte und blockierte Skripte testen. |
| Ton, Gerät und Sprache | Gespeicherte Sprache hat Vorrang. Fehlt die SDK-Sprache, gilt die Browsersprache. Für nicht unterstützte Sprachen erscheint Englisch. Der Gerätetyp des SDK geht der Touch-Erkennung vor. Stummschaltung, Wiederaufnahme nach Unterbrechung, alle vier Displayränder und der Offline-Modus sind angebunden. | [Apps](https://docs.crazygames.com/resources/crazygames-app/) in beiden Orientierungen, Wechsel in den Hintergrund, Anrufunterbrechung, erneutes Tippen und Stummschaltung in der Plattform testen. Bei `isOfflineMode` müssen Onlinebereiche entfallen. Ein vollständiger App-Download wurde nicht nachgewiesen. |
| Freunde · [#122](https://github.com/Maxiremusik/Build-and-race/issues/122) | Der SDK-Gruppenstart öffnet nach Freigabe eine ungelistete Standardlobby auf Palm Sprint. Vorhandene Einladungen haben Vorrang. Auch bei manuell erstellten privaten Lobbys meldet nur der Ersteller den Raum als für Freunde beitretbar. Die Lobby bleibt ungelistet und behält die gewählten Einstellungen. Bei Platzmangel, Start oder Trennung aktualisiert sich der Status. | Mit zwei echten Konten den Einladungslink, den Beitritt ins geöffnete Spiel, den Kontonamen, die Kapazität von acht, die nächste Runde mit derselben Gruppe und das Verlassen abnehmen. Der vollständige [Freunde-Ablauf](https://docs.crazygames.com/requirements/multiplayer/) ist im Basic Launch freiwillig. |
| Gäste und Konten | Keine externe Anmeldung. Gäste und angemeldete Personen können über den Gastzugang des Spielservers spielen. Der CrazyGames-Name wird bei Verfügbarkeit für die Lobby verwendet. Er authentifiziert keine Serveraktion. | Im Portal Kontowechsel, Abmeldung, Profiltrennung und fehlende Kontofunktionen prüfen. Für Full Launch das passende [Kontomodell](https://docs.crazygames.com/requirements/account-integration/) mit Benutzername, Avatar und gegebenenfalls serverseitig verifiziertem Token einschliesslich Spiel-ID umsetzen. |
| Spielstand · [#123](https://github.com/Maxiremusik/Build-and-race/issues/123) | Der optionale Abgleich ist zunächst aus. Mit Freigabe erkennt der Client vom SDK übernommene Gastdaten auch bei einem Konto ohne stabile ID. Ältere Kontodaten gehen vor. Das lokale Budget von 900 KiB berücksichtigt den bekannten parallelen Eintrag. Zugangsschlüssel, Freigaben und Tickets bleiben ausserhalb. | **Keine vollständige Cloud-Sicherung zusagen.** Vor einer Aktivierung unter **Progress Save** das [Data Module](https://docs.crazygames.com/sdk/data/) auswählen und den Abgleich beider Profilarten mit zwei Geräten prüfen. Die Plattform kann Daten bereits bei Initialisierung vorladen. Sie begrenzt die Gesamtdaten auf 1 MB und kann das Speichern bis zu 30 Sekunden verzögern. Der aktuelle selektive Abgleich mit lokaler Speicherung belegt keine vollständige Umsetzung der SDK-Vorgabe. |
| Monetarisierung | Kein Zugriff auf das Anzeigenmodul im Produktionsprofil, keine Kaufangebote, keine funktionslosen Belohnungsknöpfe. Die simulierte Werbung bleibt in Tests. | Im Basic Launch keine eigene Werbung, externen Werbenetze oder Käufe freischalten. Für später gelten die [Werberegeln](https://docs.crazygames.com/requirements/ads/) und gesonderte Zulassungen. |

## 4. Weitere CrazyGames-Vorgaben

### Messwerte und Bedienung

Nach den [technischen Anforderungen](https://docs.crazygames.com/requirements/technical/) wird die erste Datenmenge mit SDK bis zum ersten tatsächlichen Spielstart gezählt. Bei externem Hosting bewertet die QA besonders die Zeit bis zur Spielbarkeit.

| Prüfung | Ergebnis im lokalen Produktionsbuild | Massstab |
| --- | --- | --- |
| Vollständiges `dist/` | 36 Dateien, 5,76 MB unkomprimiert | Maximal 1 500 Dateien und 250 MB mit SDK |
| Kaltstart bis zur ersten aktiven Fahrt | Ca. 3,35–3,36 MB summierte Antwortgrössen im iframe-Test mit SDK-Ersatz | Maximal 50 MB, für die mobile Startseite maximal 20 MB |
| Erstes spielbares Bild | In diesem Chromium-Lauf nach 1,34–4,38 Sekunden inklusive automatisierter Layoutkontrollen | Bei externer Auslieferung höchstens 20 Sekunden in der tatsächlichen QA. Lokaler Wert ohne CDN und echtes Portal. |
| [Fenstergrössen](https://docs.crazygames.com/requirements/gameplay/) | Alle zehn vorgeschlagenen Grössen bei DPR 1 sowie zusätzlich 390 × 844. Die Tests prüfen Startknopf, Ränder, Bedienelemente und Überlappungen beim Training. | 907 × 510, 1216 × 684, 1077 × 606, 821 × 462, 1366 × 768, 1920 × 1080, 1536 × 864, 1280 × 720, 800 × 450 und 1080 × 607 |
| Fahrphysik | Bei simulierten 60, 144 und 165 Hz auf derselben Geraden je 3,994720 s, identische Zwischenzeiten und 41 identische Ghost-Posen | Stabile Simulation unabhängig von der Monitorfrequenz. Kein Leistungsnachweis auf einem realen 165-Hz-Gerät. |

- [x] Relative Referenzen auf gebündelte Dateien, WebGL-Fehleranzeige und erneutes Laden geprüft. Die gemeinsamen Dateien liegen am Domainstamm. API und WebSocket verwenden den eigenen Ursprung.
- [x] Tastatur, Maus, Touch, anpassbare Tasten, reduzierte Bewegung und überspringbares Training geprüft. Pfeile ergänzen die physischen Bewegungstasten. Das sichtbare Menü funktioniert unabhängig von Escape. Der eigene Vollbildknopf ist im Portal aus. Siehe [Qualitätsempfehlungen](https://docs.crazygames.com/requirements/quality/).
- [x] Die drei festen Reaktionen sind die einzige Nachrichtenfunktion. Bei `disableChat` sind Versand und Anzeige gesperrt. Wortfilter, technische Streckenprüfung, Meldungen und Moderationsoberfläche sind vorhanden.
- [ ] **Moderation praktisch absichern.** Namen, Titel, grafisch problematische Layouts, Meldungen und Löschanfragen mit zuständiger Person durchspielen. Nutzerinhalte erfordern [Moderation schon im Basic Launch](https://docs.crazygames.com/requirements/multiplayer/). [Betreiberablauf](VEROEFFENTLICHUNG.md) und Ziffer 4.5 der Developer Terms beachten.
- [ ] **Darstellung und Leistung am Zielgerät** prüfen. Chrome und Edge, möglichst Safari auf Apple-Geräten und ein Chromebook mit 4 GB RAM einbeziehen. WebKit, simulierte Touch-Eingaben und lokale Softwaregrafik ersetzen diese Prüfung nicht. Lesbarkeit, Vor- und Zurücknavigation, Audio, Wechsel der Ausrichtung, Menüs, Editor und Langzeitstabilität prüfen.
- [ ] **Alle externen Verweise** in der tatsächlich gerenderten Portalversion sichten. Die [Gameplay-Regeln](https://docs.crazygames.com/requirements/gameplay/) beschränken Cross-Promotion und nennen enge Ausnahmen, etwa untergeordnete Entwicklerlinks im Menü ohne direkten Spielzugang. Der vom Host ergänzte Footer gehört nicht zur vorgesehenen Oberfläche. Datenschutz und Impressum bleiben im Spiel erreichbar.

### Metadaten und Medien

Zur weiteren Bearbeitung im Developer Portal, auf Englisch und ohne Versprechen zu Cloudspeicherung oder Geräten.

**Description**

Build your own stunt tracks, race the clock and challenge up to seven other drivers in an online room. Learn the controls on Palm Sprint, try eight built-in courses or piece together a new route in the track editor. Test each turn and jump, then race your ghost to improve your time.

**Controls**

Use WASD or the arrow keys to drive. Press Space to drift, R to reset and C to switch cameras. Use the on-screen menu to pause a solo run or change settings. On touchscreens, drag the steering pad and hold the gas, brake or drift button. In the editor, choose a track piece and click or tap the grid to place it.

Diese Beschreibung setzt den Onlinebetrieb voraus. Bei Portalbetrieb ohne Backend den Hinweis auf Onlineräume weglassen. Die [Steuerungsübersicht](../CONTROLS.md) enthält weitere Funktionen.

**Für später vom Betreiber vorgesehen** gemäss den [Medienvorgaben](https://docs.crazygames.com/requirements/game-covers/)

- [ ] Drei zusammengehörige scharfe Cover in 1920 × 1080, 800 × 1200 und 800 × 800. Keine Rahmen, Icons oder Store-Logos. Als Text höchstens den Spieltitel zeigen.
- [ ] Zwei stumme Vollbildvideos, jeweils 15–20 Sekunden, höchstens 50 MB. 1080p in 16:9 und 2:3. Mit dem jeweiligen statischen Cover starten, repräsentatives Gameplay zeigen und Originaltempo beibehalten. Keine schwarzen Balken oder Schwarzblenden, Logoübergänge, Mauszeiger, Werbetexte oder App- und Social-Icons. Das achtsekündige Spielintro mit Ton erfüllt diese Vorgaben nicht.

Der [Basic Launch Guide](https://docs.crazygames.com/resources/basic-launch-metrics/) zählt für Starts und Neustarts seit 23. November 2026 die Klickrate neben Spielzeit, Rückkehr am Folgetag und Konversion. Die Testphase endet, sobald mindestens sieben Tage und mindestens 500 Spielaufrufe erreicht sind, spätestens nach 21 Tagen. Die Plattform misst selbst. Eine Annahme oder spätere Monetarisierung wird damit nicht garantiert.

## Abnahme nach der Bereitstellung

1. Den geprüften Stand von Client und Server gemeinsam mit der unter [Einbettung](../DEPLOYMENT.md#einbettung-unter-crazygames) beschriebenen Konfiguration ausliefern. Die [Cloudflare-Prüfung](../deploy/cloudflare/README.md) einschliesslich beider Sprachversionen durchführen.
2. Mit den Dateien desselben Releases die öffentliche Adresse nur lesend prüfen.

   ```sh
   CRAZYGAMES_FRAME_ANCESTORS=crazygames node scripts/check-portal.mjs https://playbuildandrace.com --release
   ```

3. In der [Entwicklervorschau](https://developer.crazygames.com/) mit frischen Profilen und leerem Cache starten. Die über die lokale Prüfung hinausgehenden Schritte in der SDK-Tabelle abhaken. Ladezeit, Browser, Gerät, Auflösung, Ergebnis und offene Punkte privat festhalten. Keine echten Kontodaten, Zugangsschlüssel oder personenbezogenen Protokolle in öffentliche Issues übernehmen.
4. Bei erfüllten Voraussetzungen Medien und Metadaten ergänzen und die Fassung der [Developer Terms](https://files.crazygames.com/documents/developer_terms_20260414.pdf) im Portal nochmals vergleichen. Die endgültige Einreichung und die Annahme von Vertragsbedingungen liegen beim Betreiber.

Die [Prüfanleitung](../TESTING.md#crazygames-sitzung) enthält die wiederholbaren Tests für den lokalen Build. Die Einordnung zu Rechten und Datenschutz ist eine technische Vorprüfung mit Fundstellen. Sie ersetzt keine abschliessende rechtliche Beurteilung der konkreten Veröffentlichung.
