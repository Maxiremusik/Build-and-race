# Datenschutzhinweise für Website und Portal

**Betreiber und Kontakt für [#85](https://github.com/Maxiremusik/Build-and-race/issues/85) sind bestätigt. Die rechtliche Freigabe beider Sprachfassungen steht aus.** Der [zweisprachige Entwurf für die öffentliche Spieladresse](../server/datenschutz.public.json) enthält alle sechs Abschnitte. Offene Punkte vor dem öffentlichen Einsatz privat prüfen und die Entscheidung separat festhalten.

## Wer informiert im Portal?

Auch bei einem Start über CrazyGames verarbeitet der Spielbetreiber selbst Gastzugänge, Spielstände, Onlinepartien, Veröffentlichungen, Meldungen und Anfragen. Diese Vorgänge bleiben erklärungsbedürftig, auch wenn das Spiel noch keine Einnahmen erzielt. Ein Portalhinweis kann Aufgaben nur insoweit abdecken, wie er die tatsächliche Verarbeitung, Rollen und Entscheidungswege umfasst.

Der [Spielcode](../client/platform.js) meldet Lade- und Spielphasen. In diesem Build ruft er keine Werbung über das SDK ab. CrazyGames kann im Portal Werbung ausspielen und die Nutzung analysieren. Die Speicherwahl im Spiel betrifft Bedienhilfen und den Spielstandabgleich. Sie steuert weder den SDK-Start noch die Werbung des Portals. In der echten Einbettung prüfen, was bereits vor einer Auswahl geladen wird und wie spätere Änderungen an alle beteiligten Dienste gelangen.

## Belegte Angaben und Grenzen

| Vorgang | Grundlage für den Entwurf | Was noch zu klären ist |
| --- | --- | --- |
| Verantwortlicher | Der im Impressum genannte Schweizer Betreiber ist für das Spiel verantwortlich. Kontakt und die serverseitige Hinterlegung der Anschrift sind vom Betreiber bestätigt. | Die tatsächliche Ausgabe auf dem Zielserver kontrollieren. Eine etwaige EU-Vertretung und einen ggf. erforderlichen Datenschutzkontakt prüfen. |
| Server und Sicherungen | Spielserver und Backups liegen laut Betreiber in Deutschland. Deutschland ist in Anhang 1 DSV aufgeführt. [Cloudflare](../deploy/cloudflare/README.md) vermittelt die Verbindung. Der Mail-Empfang läuft über Apple iCloud Mail. | Empfänger, weitere Verarbeitungsländer, Zugriff aus dem Ausland, Verträge, Unterauftragnehmer und ggf. Schutzgarantien für jeden Dienst einschliesslich CrazyGames prüfen. Eine Mailroute belegt keinen Speicherort. |
| Speicher und Verbindungen | [API-Zähler](../server/json-api.js) laufen nach 60 Sekunden ab. [Leere Räume](../server/index.js) verfallen nach `ROOM_TTL`, standardmässig 300 Sekunden. Das [Zeitlimit für die aktive Prüfung](../server/leaderboard.js) beträgt 45 Sekunden zuzüglich Wartezeit. Der [lokale Rekordspeicher](../client/progress.js) hält höchstens zwölf Ghosts pro Profil. | Laufende Konfiguration mit den genannten Standardwerten vergleichen. Zugriffe vor einer Auswahl für jeden Zweck und jedes Zielgebiet prüfen. |
| Löschung | [Gastdaten](../server/store.js) haben keinen automatischen Ablauf nach Alter. [Löschanträge](../server/moderation.js) bleiben bis zur Entscheidung. Nur die Ausführung löscht die zugeordneten Gastdaten. [Caddy](../Caddyfile) aktiviert kein eigenes Zugriffsprotokoll. Der Spielcode löscht weder externe Protokolle noch E-Mails oder Backups. | Löschkonzept für inaktive Einträge, Sperren, Support, Logs und Sicherungen festlegen und tatsächlich umsetzen. Die in der [Moderationsanleitung](VEROEFFENTLICHUNG.md#entscheidungsnachweis-und-sicherungen) vorgesehene Rotation innerhalb von 30 Tagen ist keine konfigurierte Frist. |
| Verwaltung | Der [Entscheidungsnachweis](../server/cases.js) enthält weder den Fallinhalt noch die Vorgangsnummer des Spielers. Einträge älter als 30 Tage werden beim Start und [stündlich](../server/admin.js) entfernt. Das Sitzungscookie der Verwaltung gilt höchstens 30 Minuten. | Rechte auf die zuständigen Personen beschränken. Prüfen, dass auch nach einer Wiederherstellung bereits gelöschte Inhalte gesperrt bleiben. |
| Kinder und Jugendliche | Weltweite Zielgruppe einschliesslich Kindern. Im Spiel gibt es keine Altersprüfung und keine verifizierte Elternfreigabe. Ein privater Raumcode verhindert öffentliche Replays nicht. | Vor Freischaltung pro Land Alter, Elternbeteiligung, Werbe- und Analysevorgaben, öffentliche Profile und Speicherfristen klären. Wo ein erforderlicher Schutz fehlt, betroffene Funktionen oder Märkte bis zur Umsetzung ausnehmen. |

## Rechtliche Einordnung vor der Freigabe

- **Schweiz.** Für private Verantwortliche gelten insbesondere die Grundsätze des DSG und die Regeln zu Persönlichkeitsverletzungen. Bei einer Bekanntgabe ins Ausland nennt der Hinweis den Staat und gegebenenfalls die Garantien oder Ausnahme. Die Angemessenheit Deutschlands deckt weitere Auslandstransfers eines Dienstes nicht automatisch ab. Bei Auskunft in der Regel 30 Tage ab Eingang beachten, bei Verzögerung den erwarteten Termin nennen.
- **EU und EWR.** Die geplante weltweite Ansprache erfordert eine Prüfung von Art. 3 DSGVO. Pro Zweck die konkrete Grundlage festhalten. Für die Einwilligung Freiwilligkeit, getrennte Auswahl, Nachweis und Widerruf prüfen. Bei Vertragserfüllung die Erforderlichkeit begründen. Bei berechtigten Interessen die Abwägung besonders für Kinder dokumentieren. Für Gerätezugriffe die nationalen Regeln zusätzlich prüfen. Eine technisch nützliche Speicherung ist nicht automatisch unbedingt erforderlich.
- **Besonders wichtig für Multiplayer.** Der [Freigabedialog](../client/publication.js) bündelt Raumbeitritt und die mögliche öffentliche Wertung. Vor einer Berufung auf Einwilligung prüfen, ob eine freiwillige, getrennte Wahl für öffentliche Replays nötig ist. Die lokale Auswahl allein belegt weder eine wirksame Einwilligung noch die Berechtigung der Eltern. Steuerung des Portal-SDK und Rollenverteilung mit CrazyGames gesondert belegen.
- **Weitere Prüfungen.** EU-Vertretung nach Art. 27 DSGVO, Datenschutz-Folgenabschätzung nach Art. 22 DSG bzw. Art. 35 DSGVO und Zuständigkeit für Auskunft, Widerspruch, Übertragung und Beschwerden prüfen. Nach der DSGVO gilt für Anträge regelmässig ein Monat. Die Fristen für die Antwort sind keine Löschfristen für Daten.
- **USA und weitere Zielmärkte.** Für Kinder unter 13 Jahren Reichweite und Ausnahmen der COPPA Rule prüfen, einschliesslich dauerhafter Kennungen, öffentlicher Informationen und der eingebundenen Anbieter. Bei Anwendbarkeit insbesondere Elterninformation, überprüfbare Zustimmung, ggf. gesonderte Zustimmung zur Weitergabe, Elternrechte und eine schriftliche, umgesetzte und veröffentlichte Aufbewahrungsregel mit Löschfristen vorsehen. Das Spiel kann dies aktuell nicht allein gewährleisten. Weitere Länder benötigen eine eigene Prüfung.

## Was der Build liefert

- `/datenschutz` und `/datenschutz?lang=en` funktionieren ohne Anmeldung, JavaScript und WebGL. Website und Spiel verwenden die [gleichen Texte](../server/privacy.js). Die Kontaktdaten stammen aus dem [Impressum](../DEPLOYMENT.md#impressum-vor-dem-öffentlichen-start) der Installation.
- Die Website öffnet die Hinweise in einem eigenen Tab. Im Portal öffnet sich ein Dialog über der aktuellen Ansicht. Er lädt erst auf Wunsch `/api/datenschutz` oder im [reinen Solo-Modus](../DEPLOYMENT.md#spielserverzugriffe) `/datenschutz.json` in der Spielsprache, ohne Gastberechtigung, Cookies oder Referrer. Er enthält keine externen Links und löst weder Freigabe noch Veröffentlichung aus. Escape oder **Schliessen** führt zurück. In einem laufenden Online-Rennen läuft die Serverzeit weiter.
- Bei `GAME_BACKEND=web-only` entfallen die Onlinefunktionen im Portal, bei `solo` in beiden Einstiegen. Für frühere Serverdaten bleibt der Kontakt im Hinweis nutzbar. SDK, optionaler Spielstandabgleich und Auslieferung über den Proxy sind separat zu bewerten.
- Der [Abgleich der Speicherzugriffe](SPEICHERZUGRIFFE.md) umfasst lokale Spielstände, freiwillige Bedienhilfen, Gastzugang, Kontowechsel, SDK-Start und optionalen Abgleich. Die [Veröffentlichungsprüfung](VEROEFFENTLICHUNG.md) beschreibt Raumbeitritt, Ranglisten, Replays, Kurse, Stimmen, Meldungen und das Löschen in SQLite. Die technischen Löschkriterien sind von den noch zu bestätigenden Betriebsfristen getrennt.
- Die [versionierte Kopie der Portalregeln](https://github.com/cosmicrafts/Adventures-Bevy/blob/dc7303d59eb438165d4ba6d789eec92bc011035f/crazygames.md#L312-L317) empfiehlt einen einfachen Hinweis und nennt die Darstellung im Spiel. Der Zugriff auf die [Originaldokumentation](https://docs.crazygames.com/) war in der Testumgebung gesperrt. Die aktuell geltenden Regeln und die echte Portalvorschau sind noch zu prüfen.

### Fundstellen und Prüfgrenze

Die amtlichen Seiten und die aktuellen CrazyGames-Vorgaben waren aus der Prüfumgebung nicht erreichbar. Für den Textabgleich dienten die unten verlinkten versionierten Kopien. Massgeblich bleiben die aktuellen amtlichen Fassungen, die tatsächlichen Dienste und die anwendbaren Vereinbarungen. Eine weltweite Rechtsfreigabe ergibt sich aus diesem Abgleich nicht.

| Amtliche Fundstelle | Herangezogene Textfassung |
| --- | --- |
| [DSG](https://www.fedlex.admin.ch/eli/cc/2022/491/de), insbesondere Art. 6–9, 16–19, 21–22, 25, 28, 30–32 und 49 | [Gesetz vom Stand 7. Juli 2025](https://github.com/P6g9YHK6/lex-helvetica-de/blob/5a0b0fd1fca99aadb6d973f510b7d2ddc4593241/2%20Privatrecht/23%20Geistiges%20Eigentum%20und%20Datenschutz/235%20Datenschutz/235.1%20Bundesgesetz%20%C3%BCber%20den%20Datenschutz%20%28Datenschutzgesetz,%20DSG%29.md) |
| [DSV](https://www.fedlex.admin.ch/eli/cc/2022/568/de), Art. 18 und Anhang 1 | [Verordnung vom Stand 1. Dezember 2025](https://github.com/P6g9YHK6/lex-helvetica-de/blob/5a0b0fd1fca99aadb6d973f510b7d2ddc4593241/2%20Privatrecht/23%20Geistiges%20Eigentum%20und%20Datenschutz/235%20Datenschutz/235.11%20Verordnung%20%C3%BCber%20den%20Datenschutz%20%28Datenschutzverordnung,%20DSV%29.md) |
| [FMG](https://www.fedlex.admin.ch/eli/cc/1997/2187_2187_2187/de), Art. 45c und [ZGB](https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de), Art. 16 und 19c | [Gerätezugriffe](https://github.com/P6g9YHK6/lex-helvetica-de/blob/5a0b0fd1fca99aadb6d973f510b7d2ddc4593241/7%20%C3%96ffentliche%20Werke/78%20Post-%20und%20Fernmeldeverkehr/784%20Fernmeldeverkehr/784.1%20Fernmeldedienste/784.10%20Fernmeldegesetz%20%28FMG%29.md) und [Urteilsfähigkeit](https://github.com/legalize-dev/legalize-ch/blob/bb25076ced856706100f601346a87764d8530630/ch/cc-24-233_245_233.md) |
| [DSGVO](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=de), insbesondere Art. 3, 5–8, 12–22, 27, 35, 44 ff. und 77, sowie [§ 25 TDDDG](https://www.gesetze-im-internet.de/tdddg/__25.html) | [Verordnungstext](https://github.com/rfordatascience/tidytuesday/blob/b4a59a55f944712196945c36f099c65cff0f40e0/data/2020/2020-04-21/gdpr_text.tsv) und [Gerätezugriff in Deutschland](https://github.com/kmein/gesetze/blob/fe94692ca0493587e7a56430db88c883c15b51b7/laws/TDDDG-BJNR198210021.md) |
| [US COPPA Rule](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312), 16 CFR §§ 312.2, 312.4–6, 312.10 | [Anwendungsbereich, Elternrechte und Aufbewahrung](https://github.com/lexifina/united-states-cfr-law/tree/9f7497f2edb43e4cb22b25ec75ace71c0c5ac30a/title-16-part-0312) |

Cloudflare dokumentiert [regionale Verarbeitung](https://github.com/cloudflare/cloudflare-docs/blob/157ef08c0f222a3d547075ec89e2e87e9915152c/src/content/docs/data-localization/regional-services/index.mdx) und [Logpull](https://github.com/cloudflare/cloudflare-docs/blob/157ef08c0f222a3d547075ec89e2e87e9915152c/src/content/docs/logs/logpull/enabling-log-retention.mdx) als konfigurationsabhängig. Der aktive Proxy und der Mail-Empfang wurden geprüft. Regionale Verarbeitung und Logaufbewahrung liessen sich mit den verfügbaren Rechten nicht bestätigen.

## Öffentliche Ergänzungen der Installation

`DATENSCHUTZ_JSON` ist eine Servervariable wie `IMPRESSUM_JSON`. Der Inhalt wird als Text **öffentlich** ausgeliefert, auch bei `approved: false`. Nur zur Anzeige bestimmte Angaben einsetzen. Keine internen Notizen, Verträge, Schlüssel, Anfragen oder Prüfnachweise einfügen. Keine persönlichen Angaben in Git oder Tickets übernehmen.

Ohne die Variable verwendet das mitgelieferte Impressum einschliesslich einer per `IMPRESSUM_ADDRESS` ergänzten Anschrift den Projektentwurf. Bei einem ersetzten Impressum über `IMPRESSUM_JSON` erscheinen nur die allgemeinen Spieltexte und ein Hinweis auf fehlende Angaben. So werden Betreibern anderer Installationen keine fremden Anbieter zugeordnet.

Für Build & Race die [Vorlage](../server/datenschutz.public.json) ausserhalb des Repositorys kopieren. In beiden Sprachen die offenen Betriebsangaben ergänzen und die bedingten Rechtsgrundlagen durch die geprüften Entscheidungen ersetzen. Die Freigabe bleibt bis dahin auf `false`. Eine eigene Konfiguration ersetzt die sechs Abschnitte vollständig. Sie enthält `approved` als booleschen Wert und je ein Objekt `de` und `en` mit genau diesen sechs nicht leeren Textfeldern.

| Feld | Vom Betreiber je Sitz und Zielmarkt zu klären |
| --- | --- |
| `bases` | Zweck und Rechtsgrundlage pro Verarbeitung, einschliesslich Gerätezugriffen, möglichen Einwilligungen und Widerruf |
| `recipients` | Verantwortlicher und Kontakt, ggf. Datenschutzbeauftragter, eigene Aufgaben und Plattformaufgaben, tatsächliche Empfänger und Dienste mit ihren Zwecken |
| `transfers` | Tatsächliche Speicherorte und Übermittlungen, ggf. Schutzmassnahmen und Auskunftsweg |
| `retention` | Fristen oder Kriterien für Veröffentlichungen, Archive, Sperren, Anfragen, Hosting- und Proxyprotokolle, SDK und Sicherungen |
| `rights` | Anwendbare Rechte und Verfahren, Antwortfristen, Beschwerdeweg und zuständige Stelle |
| `minors` | Altersvorgaben, verständliche Hinweise für Minderjährige und ggf. Beteiligung der Sorgeberechtigten nach Land und Portal |

Das Objekt einzeilig in der privaten Serverkonfiguration hinterlegen. Bei Compose die Variable in der privaten `.env` in einfache Anführungszeichen setzen, Zeilenumbrüche in Texten als `\n` schreiben und den Spielcontainer neu erstellen. Bei direktem Betrieb die Variable dem Node-Prozess übergeben und ihn neu starten. Ungültige, unvollständige oder zusätzliche Felder stoppen den Start ohne Ausgabe der Werte. Ein fehlender Wert der gesamten Variable, `approved: false` oder eine fehlende Postanschrift im Impressum lassen den Entwurfshinweis sichtbar.

## Private Abnahme und Freigabe

Diese Liste in einen geschützten Bereich kopieren. Nur dort ausfüllen.

- [ ] [Impressum](IMPRESSUM-CHECKLISTE.md) samt Zuständigkeit, Anschrift und erreichbarem privatem Kontakt prüfen. Mit einer synthetischen Anfrage die Bearbeitung von Auskunft, Korrektur und verlorenem Gastzugang erproben. Keine Schlüssel oder öffentlichen Identitätsnachweise anfordern.
- [ ] Auf beiden Routen die tatsächlichen Zugriffe mit der [Prüfmatrix](SPEICHERZUGRIFFE.md#anonymisierte-prüfmatrix) vergleichen. SDK, Hosting, Protokolle und Sicherungen einbeziehen. Später aktivierte Dienste vor Freischaltung gesondert erklären und erneut prüfen.
- [ ] Beide Sprachen einschliesslich aller sechs Felder fachlich prüfen. Die im Moderationsleitfaden vorgeschlagenen Zeiten nur bei bestätigter Umsetzung übernehmen. Bei abweichendem Betrieb auch die festen Spieltexte anpassen.
- [ ] Im echten Portal die aktuellen Kontakt-, Link- und Hinweisregeln für die jeweilige Veröffentlichungsphase prüfen. Auf kleinen Geräten die Hinweise vor der ersten Veröffentlichung lesen und zur Fahrt zurückkehren. Die [technische Abnahme](../TESTING.md#datenschutz-und-löschweg) wiederholen.
- [ ] Mit eingerichtetem Betreiberzugang den [Löschweg](VEROEFFENTLICHUNG.md#anfragen-kontakt-und-fristen) einschliesslich Sicherungen und Wiederherstellung erproben. Die private Warteschlange regelmässig prüfen. Der Antrag allein entfernt keine Einträge.

### Separater Freigabevermerk

Privat festhalten, wer welche Revision, Texte, Sprachen, Zielmärkte und Portalversion wann freigegeben hat. Prüffundstellen und erneuten Prüftermin ergänzen. Erst danach `approved` auf `true` setzen, den Server neu starten und beide Seiten und Dialoge kontrollieren. Bei offenem Punkt, Testwerten oder sichtbarem Entwurf die Veröffentlichung stoppen. Bei Änderungen die Freigabe zurücksetzen und die betroffenen Punkte erneut prüfen.
