# Datenschutzhinweise für Website und Portal

**Der Betreiber hat die [deutsche und englische Projektfassung](../server/datenschutz.public.json) für [#85](https://github.com/Maxiremusik/Build-and-race/issues/85) freigegeben.** Mit dem mitgelieferten Impressum und vollständiger Postanschrift erscheinen die Hinweise auf der Website und im Spiel ohne Entwurfskennzeichnung. Die [Prüfungen für den tatsächlichen Betrieb](#private-abnahme-und-freigabe) bleiben davon unabhängig.

## Wer informiert im Portal?

Auch bei einem Start über CrazyGames verarbeitet der Spielbetreiber selbst Gastzugänge, Spielstände, Onlinepartien, Veröffentlichungen, Meldungen und Anfragen. Diese Vorgänge bleiben erklärungsbedürftig, auch wenn das Spiel noch keine Einnahmen erzielt. Ein Portalhinweis kann Aufgaben nur insoweit abdecken, wie er die tatsächliche Verarbeitung, Rollen und Entscheidungswege umfasst.

Der [Spielcode](../client/platform.js) meldet Lade- und Spielphasen. In diesem Build ruft er keine Werbung über das SDK ab. CrazyGames kann im Portal Werbung ausspielen und die Nutzung analysieren. Die Speicherwahl im Spiel betrifft das lokale Startziel, Bedienhilfen und den Spielstandabgleich. Sie steuert weder den SDK-Start noch die Werbung des Portals. In der echten Einbettung prüfen, was bereits vor einer Auswahl geladen wird und wie spätere Änderungen an alle beteiligten Dienste gelangen.

### Startziel im Portal (#130)

Beim Starten oder Überspringen des Trainings merkt sich das Spiel im Browser, dass es beim nächsten Aufruf im Hub fortsetzen soll. Das [Startziel](SPEICHERZUGRIFFE.md#web-storage) ist eine lokale Spieleinstellung. Der optionale SDK-Abgleich bleibt aus, bis der Spieler ihn erlaubt. Vor der Veröffentlichung die ergänzten Hinweise in beiden Sprachen prüfen und je Zielmarkt klären, ob das Fortsetzen ohne erneute Einführung ausdrücklich gewünscht und der Gerätezugriff dafür unbedingt erforderlich ist. Falls dafür eine vorherige Einwilligung nötig ist, reicht ein nachträgliches Abschalten nicht aus. Die Freigabe von #85 bezog sich auf die damalige Fassung. Die neue separate Wahl für [automatisches Teilen](VEROEFFENTLICHUNG.md#was-spieler-entscheiden) ebenfalls vor Veröffentlichung prüfen, insbesondere Information und Einwilligung bei Minderjährigen.

### Prüfung des Startfensters

**Alle akzeptieren** erlaubt auf der Website das Speichern der Bedienhilfen und im Portal zusätzlich den Austausch von Spielständen mit CrazyGames. **Alle ablehnen** ist gleich sichtbar und mit einem Klick erreichbar. Auf CrazyGames lässt sich über **Einzeln auswählen** auch nur ein Zweck erlauben. Änderungen sind im Race Hub unter **Speicheroptionen** möglich.

Erst die eigene Antwort **Automatisch teilen** auf die Frage **Solo-Bestzeiten teilen?** erlaubt automatische Veröffentlichungen. **Privat bleiben** ist gleichwertig erreichbar und schaltet die Automatik auch im **Fahrerprofil** wieder aus. Schliessen überspringt offene Fragen und lässt bereits gegebene Antworten bestehen. Frühere Veröffentlichungen und übertragene Daten bleiben nach einem Widerruf erhalten.

Die technische Prüfung orientiert sich an den [verlinkten Textfassungen](#fundstellen-und-prüfgrenze). Die aktuellen amtlichen Fassungen und die tatsächliche Portalumgebung konnten für diese Änderung nicht live geprüft werden. Vor einer Freigabe bleiben insbesondere folgende Punkte offen.

- **Schweiz** – Art. 45c lit. b FMG verlangt im dort geregelten Fall die Information über Bearbeitung, Zweck und Ablehnungsmöglichkeit. Art. 6 und 7 DSG betreffen unter anderem freiwillige, informierte Einwilligung, soweit erforderlich, und datenschutzfreundliche Voreinstellungen.
- **Deutschland und EU** – Gerätezugriffe einschliesslich Local Storage nach § 25 TDDDG gesondert beurteilen. Für jeden Zugriff vor einer Wahl und trotz Ablehnung die Ausnahme begründen oder den Zugriff bis zur Zustimmung sperren. Das betrifft besonders die lokale Rückkehr zum Hub und mögliche SDK-Zugriffe vor dem Dialog. Für die weitere Verarbeitung personenbezogener Daten Rechtsgrundlage und Information je Zweck prüfen (Art. 6 und 13 DSGVO).
- **Öffentliche Fahrten** – Die Voreinstellung schützt vor unbeabsichtigtem Teilen (Art. 25 DSGVO). Die lokale Auswahl allein belegt weder die angezeigte Textfassung noch eine erforderliche Elternfreigabe. Bei Einwilligung Nachweis und einfachen Widerruf sicherstellen (Art. 7 DSGVO). Für direkt an Kinder gerichtete Angebote gegebenenfalls Art. 8 DSGVO und das jeweilige Landesrecht umsetzen. Bis dahin betroffene Funktionen in diesen Märkten nicht freischalten.

## Belegte Angaben und Grenzen

| Vorgang | Grundlage der Hinweise | Im Betrieb prüfen |
| --- | --- | --- |
| Verantwortlicher | Der im Impressum genannte Schweizer Betreiber ist für das Spiel verantwortlich. Kontakt und die serverseitige Hinterlegung der Anschrift sind vom Betreiber bestätigt. | Die tatsächliche Ausgabe auf dem Zielserver kontrollieren. Eine etwaige EU-Vertretung und einen ggf. erforderlichen Datenschutzkontakt prüfen. |
| Server und Sicherungen | Netzdachs hostet den Spielserver laut Betreiber in Deutschland und erstellt dort die Backups. Deutschland ist in Anhang 1 DSV aufgeführt. [Cloudflare](../deploy/cloudflare/README.md) vermittelt die Verbindung. Der Mail-Empfang läuft über Apple iCloud Mail. | Empfänger, weitere Verarbeitungsländer, Zugriff aus dem Ausland, Verträge, Unterauftragnehmer und ggf. Schutzgarantien für jeden Dienst einschliesslich CrazyGames prüfen. Eine Mailroute belegt keinen Speicherort. |
| Speicher und Verbindungen | [API-Zähler](../server/json-api.js) laufen nach 60 Sekunden ab. [Leere Räume](../server/index.js) verfallen nach `ROOM_TTL`, standardmässig 300 Sekunden. Das [Zeitlimit für die aktive Prüfung](../server/leaderboard.js) beträgt 45 Sekunden zuzüglich Wartezeit. Der [lokale Rekordspeicher](../client/progress.js) hält höchstens zwölf Ghosts pro Profil. | Laufende Konfiguration mit den genannten Standardwerten vergleichen. Zugriffe vor einer Auswahl für jeden Zweck und jedes Zielgebiet prüfen. |
| Löschung | Der Server [löscht inaktive Gastprofile](../server/guest-retention.js) nach 24 Monaten. Eine frühere Löschung ist über [Antrag und Entscheidung](../server/moderation.js) möglich. [Caddy](../Caddyfile) aktiviert kein eigenes Zugriffsprotokoll. Der Spielcode löscht weder externe Protokolle noch E-Mails oder Backups. | Sperren regelmässig prüfen. Löschfristen für Support, eigene Logs und [Sicherungen](VEROEFFENTLICHUNG.md#entscheidungsnachweis-und-sicherungen) im Betrieb umsetzen und kontrollieren. |
| Verwaltung | Der [Entscheidungsnachweis](../server/cases.js) enthält weder den Fallinhalt noch die Vorgangsnummer des Spielers. Einträge älter als 30 Tage werden beim Start und [stündlich](../server/admin.js) entfernt. Das Sitzungscookie der Verwaltung gilt höchstens 30 Minuten. | Rechte auf die zuständigen Personen beschränken. Prüfen, dass auch nach einer Wiederherstellung bereits gelöschte Inhalte gesperrt bleiben. |
| Kinder und Jugendliche | Weltweite Zielgruppe einschliesslich Kindern. Im Spiel gibt es keine Altersprüfung und keine verifizierte Elternfreigabe. Ein privater Raumcode verhindert öffentliche Replays nicht. | Vor Freischaltung pro Land Alter, Elternbeteiligung, Werbe- und Analysevorgaben, öffentliche Profile und Speicherfristen klären. Wo ein erforderlicher Schutz fehlt, betroffene Funktionen oder Märkte bis zur Umsetzung ausnehmen. |

## Löschfristen im Betrieb

Ein privater Sololauf ohne Abgleich schreibt den persönlichen Rekord im Browser. Das Laden der Website erzeugt trotzdem Netzverkehr. Beim ersten Teilen kann bereits vor der Übermittlung der Fahrt ein Gastprofil entstehen. Der Prüfwert des Gastschlüssels verbindet das Profil mit Ergebnissen, veröffentlichten Strecken und Stimmen. Die Zuordnung ist pseudonym. Ein Löschantrag allein entfernt diese Daten noch nicht.

Bei der [Testfahrt im Browser](../tests/browser/privacy.py) mit leerer Testdatenbank und ausgeschaltetem Spielstandabgleich ergaben sich folgende Anzahlen. Die Messung erfasst nur diese fünf Tabellen des Spielservers.

| Schritt | Gastprofile | Bestzeiten | Replays | Offene Anträge | Entscheidungsnachweise |
| --- | ---: | ---: | ---: | ---: | ---: |
| Privat ins Ziel gefahren | 0 | 0 | 0 | 0 | 0 |
| Fahrt geteilt | 1 | 1 | 1 | 0 | 0 |
| Löschung beantragt | 1 | 1 | 1 | 1 | 0 |
| Löschung ausgeführt | 0 | 0 | 0 | 0 | 1 |

Bis zur Ausführung war das Replay abrufbar. Danach lieferte der Spielserver HTTP 404. Der lokale Rekord blieb im Browser erhalten.

Für jede Datenart den Zweck, das auslösende Ereignis, die Frist oder das Löschkriterium, Ausnahmen und den letzten erfolgreichen Prüflauf privat dokumentieren. Angaben im öffentlichen Text müssen dem tatsächlichen Betrieb entsprechen. Eine fehlende Automatik ist keine Rechtfertigung für unbegrenztes Speichern. Art. 6 Abs. 4 DSG und gegebenenfalls Art. 5 Abs. 1 Buchst. e DSGVO verlangen eine Begrenzung auf den erforderlichen Zeitraum.

| Bereich | Feststellbarer Stand | Nachweis für die Freigabe |
| --- | --- | --- |
| Sicherungen bei Netzdachs in Deutschland | Der Hoster erstellt die Sicherungen. Das Ziel sind höchstens 30 Tage ab Erstellung. Die separate [Anleitung für kalte Sicherungen](../DEPLOYMENT.md#sicherung-wiederherstellung-und-updates) erzeugt ein Archiv ohne Ablaufdatum. Kopien, Snapshots und Versionen beim Hoster können unabhängig fortbestehen. Die tatsächliche Rotation ist unbekannt. | Für jeden Speicherort älteste wiederherstellbare Kopie, Versionierung und Ablaufregel vergleichen. Die tatsächliche Frist beim Hoster mit dem Ziel abgleichen und beide Sprachfassungen aktualisieren. Eine Testkopie wiederherstellen und spätere Löschungen vor Wiederfreigabe nachziehen. |
| Support über iCloud Mail | Der Betreiber hat höchstens 90 Tage ab Abschluss einer Anfrage festgelegt. Die Bearbeitung im Postfach erfolgt manuell. Die [Anleitung zu iCloud Mail](https://support.apple.com/de-ch/guide/icloud/mm6b1a7ab7/icloud) beschreibt 30 Tage ab Verschieben in den Standard-Papierkorb ([archivierte Fassung](https://github.com/extratone/JSBox/blob/93a56c091766c37670248016cae683ea5e290d5b/root/siteEngine/sites/support.apple.com/guide/icloud/delete-email-mm6b1a7ab7/icloud.html)). Geräte und alternative Ordner können abweichen. | Abschluss und Fälligkeit im privaten Vorgang festhalten. Entbehrliche Inhalte frühzeitig entfernen. Bis zum Fristende Nachrichten und Anhänge auch in Gesendet, Archiv, Exporten und Papierkorb endgültig entfernen. Ausnahmen etwa wegen Rechtsansprüchen mit Grund und Wiedervorlage dokumentieren. Mit einer fiktiven Nachricht die tatsächlichen Einstellungen prüfen. |
| Cloudflare | Für [Security Events und Security Analytics](https://github.com/cloudflare/cloudflare-docs/blob/2d81c0b9de068a80c453057b4cd60d433f9062b4/src/content/partials/waf/analytics-dataset-limits.mdx) weist die Anbieter-Dokumentation im verwendeten Tarif jeweils bis zu 31 Tage Historie aus. Bei der Prüfung war kein Logpush-Job der Spielzone aktiv. Diese Angaben belegen keine allgemeine Löschfrist. | Logpull, weitere Exporte, Sicherheitsdienste und beim Empfänger erzeugte Kopien getrennt prüfen. Je Datensatz Speicherung, Frist und tatsächliche Entfernung bestätigen. |
| Eigene Protokolle und Netzdachs | Ziel für selbst verwaltete Protokolle sind höchstens 14 Tage ab Erstellung. Node führt keine allgemeine Zugriffsliste. Das gelieferte Caddyfile aktiviert kein eigenes Zugriffslog. Fehlerprotokolle sind möglich. Für eigene Protokolle ist die Umsetzung noch zu prüfen. Die separaten Netzdachs-Fristen sind unbekannt. | Auf dem Zielsystem die aktiven Logtreiber, Rotation, Aufbewahrung im Systemjournal und die Hoster-Vorgaben prüfen. Ein Grössenlimit allein belegt keine feste Frist in Tagen. |
| CrazyGames | Die [Datenschutzerklärung vom September 2025](https://www.crazygames.com/privacy-policy) nennt zweckbezogene Fristen, für Kontodaten grundsätzlich die beantragte Löschung. Sie nennt Ausnahmen sowie mögliche frühere Löschung oder Archivierung bei längerer Inaktivität. | SDK-Module, Plattformwerbung, Auswertung, Kontolöschung und Dienstleister im tatsächlichen Programm prüfen. |

### Inaktive Gastprofile

Der Server speichert pro Gast in `guests.expires_at` einen Löschzeitpunkt in UTC-Millisekunden. Die Frist von 24 Kalendermonaten ermöglicht die Rückkehr zu eigenen Strecken und Wertungen auch nach längeren Spielpausen. Ob diese Dauer für die angebotenen Funktionen und Altersgruppen erforderlich bleibt, regelmässig prüfen. Die Frist begründet keine Mindestaufbewahrung.

- **Beginn** bei der Anlage des Gastprofils. Bei der ersten Migration auf Schema 8 erhalten vorhandene Profile einmalig die volle Frist. Aus alten Bestzeiten lässt sich die letzte Nutzung nicht ableiten. Ein Neustart mit Schema 8 setzt die Frist nicht zurück. Für den 29. Februar gilt im Zieljahr der 28. Februar zur gleichen UTC-Zeit.
- **Erneuerung** bei Identifikation für Veröffentlichungen und Stimmen, persönlichen Ranglisten- und Katalogabrufen sowie beim Beitritt oder Wiederbeitritt. Bei den stündlichen Prüfungen berücksichtigt der Server weiter verbundene Spieler. Fremde Abrufe, rein lokale Fahrten, die öffentliche Raumliste, Löschanträge und Moderationsentscheidungen verlängern die Frist nicht.
- **Ausführung** beim Serverstart und stündlich, auch ohne angemeldeten Moderator. Der Server prüft und löscht jeweils bis zu 16 fällige Profile in einer Transaktion. Zwischen Gruppen verarbeitet er weitere Anfragen. Bei einem Fehler bleibt die betroffene Gruppe erhalten. Der nächste Versuch erfolgt nach einer Stunde. Auf die Meldung `Inaktive Gastprofile konnten nicht bereinigt werden.` achten und die Ursache untersuchen.
- **Umfang** wie bei der manuellen Gastlöschung. Der [Löschweg](../server/moderation.js) entfernt den Zugang, eigene Uploads, Stimmen, Bestzeiten, Replays, das Rennarchiv und zugehörige Fälle einschliesslich offener Löschanträge. Fremde Stimmen auf entfernten Kursen entfallen, Summen auf erhaltenen Kursen werden korrigiert. Aktive Layoutsperren können ohne Gastbezug bestehen bleiben. Eine automatische Löschung erzeugt keinen personenbezogenen Entscheidungsnachweis.

Für eine Kontrolle auf der freizugebenden Installation nach Abschluss des Bereinigungslaufs nur die Anzahl fälliger Profile prüfen. Bei älteren Datenbanken vorab den Versionsstand prüfen. Keine Profilkennungen exportieren und keine Zeitstempel auf einem echten Server vorverlegen.

```sql
PRAGMA user_version;
SELECT count(*) AS faellig FROM guests WHERE expires_at <= unixepoch('now') * 1000;
```

Bei einer [Wiederherstellung](../DEPLOYMENT.md#sicherung-wiederherstellung-und-updates) vor Freigabe den Ablauf und zwischenzeitliche Löschungen kontrollieren. Bei Sicherungen vor Schema 8 fehlt die ursprüngliche Frist. Diese nur nach gesonderter Prüfung verwenden, damit eine erneute Migration bereits gelöschte Profile nicht wieder zugänglich macht.

## Internationale Datenwege

Die folgende Übersicht unterscheidet bestätigte Betriebsangaben und allgemeine Anbietererklärungen. Für die Freigabe je Empfänger den konkreten Zweck, die Datenkategorien, das Land, Zugriffe aus dem Ausland, Unterauftragnehmer und das tatsächlich anwendbare Übermittlungsinstrument prüfen. Keine vertraulichen Vereinbarungen in Git ablegen.

| Dienst und Anlass | Einordnung |
| --- | --- |
| Betreiber in der Schweiz und Hosting in Deutschland | Netzdachs und der Standort Deutschland für Spielserver und Backups sind vom Betreiber bestätigt. Vertragspartner, Auftragsbearbeitungsvertrag, Supportzugriffe und Unterauftragnehmer für den gebuchten Dienst prüfen. Deutschland, Irland und Belgien sind in Anhang 1 der Schweizer DSV aufgeführt. Die Liste und ihren Geltungsbereich beim Einsatz prüfen. Weitergaben aus diesen Ländern separat bewerten. |
| Cloudflare bei HTTPS und WebSocket | Die [Erklärung vom November 2025](https://github.com/OpenTermsArchive/contrib-versions/blob/c1675844f7e813213cbd6f84f928bc7cde24a7f0/Cloudflare/Privacy%20Policy.md) beschreibt Speicherung vorwiegend im EWR und in den USA sowie mögliche weltweite Zugriffe. Für erfasste US-Transfers nennt der Anbieter das EU–US bzw. Swiss–US Data Privacy Framework und ersatzweise Standardvertragsklauseln. Vor einer Berufung auf die Zertifizierung den aktuellen Eintrag und dessen Geltungsbereich für Empfänger und Dienst prüfen. |
| Apple bei E-Mail-Kontakt | Die [Erklärung vom Juli 2025](https://github.com/OpenTermsArchive/contrib-versions/blob/c1675844f7e813213cbd6f84f928bc7cde24a7f0/Apple/Privacy%20Policy.md) nennt für Schweiz und EWR Apple Distribution International in Irland sowie allgemeine US-Speicherung und Standardvertragsklauseln. Die [iCloud-Bedingungen](https://github.com/OpenTermsArchive/contrib-versions/blob/c1675844f7e813213cbd6f84f928bc7cde24a7f0/iCloud/Terms%20of%20Service.md) und die für diesen Account geltenden Garantien abgleichen. Aus dem Mail-Empfang lässt sich der Speicherort einzelner Nachrichten nicht bestimmen. |
| CrazyGames bei Portalstart, Einladungen und optionalem Abgleich | Die [aktuelle Portalrichtlinie](https://www.crazygames.com/privacy-policy) nennt Maxflow BV in Belgien, mögliche Weitergaben ausserhalb des EWR und bei Bedarf Standardvertragsklauseln. Die abgesicherte Einbettung, die Empfänger für Werbung und Analyse und deren Länder sind mit dem aktuellen Portalvertrag zu klären. |

Bei Standardvertragsklauseln die passende Fassung, die Anwendung auf Schweizer Daten, das Schutzniveau im Empfängerland und erforderliche Zusatzmassnahmen prüfen. Einen Auskunftsweg für Kopien der Garantien bereithalten. Für jede weitere Bekanntgabe Art. 16–17 und 19 DSG sowie gegebenenfalls Art. 44 ff. DSGVO berücksichtigen. Weltweite Abrufbarkeit von Ranglisten und Replays im Freigabedialog separat erklären.

## Kinderschutz beim internationalen Angebot

Ein besonderer Spielmodus ist keine allgemeine Voraussetzung. Schutz kann auch durch geeignete Voreinstellungen für alle, verständliche Hinweise und wirksame Entscheidungen vor der Datenverarbeitung erreicht werden. Das Spiel führt selbst keine Alters- oder Elternprüfung durch.

1. **Erster Aufruf.** Mit einem frischen Testprofil die Website und die echte Portal-Einbettung vor jeder Auswahl prüfen. Erforderliche Zugriffe von optionalem Speichern, Werbung und Analyse trennen. Ablehnung und Widerruf testen. Die Speicherwahl im Spiel stoppt keinen bereits erfolgten SDK-Start.
2. **Teilen.** Im Test einen privaten Raum und eine Solofahrt vergleichen. Auch eine private Lobby kann öffentliche Bestzeiten und Replays erzeugen. Eine mögliche Einwilligung für die Veröffentlichung muss freiwillig sein. Wo diese fehlt, betroffene Veröffentlichungen vor dem Start ausnehmen. Ein Häkchen im Spiel weist keine elterliche Zustimmung nach.
3. **Schutz im Spiel.** Kurze Hinweise vor dem Teilen, Fantasienamen, Meldefunktion und menschliche Prüfung nutzen. Mit synthetischen Daten die Sichtbarkeit eines gemeldeten Inhalts, die Sperrung, den Einspruch und den Löschweg für Eltern prüfen. Keine Ausweisdokumente oder geheimen Schlüssel auf Vorrat erfassen.
4. **Portal und Werbung.** Die [Plattformrichtlinie](https://www.crazygames.com/privacy-policy) unterscheidet das reguläre Angebot ab 13 Jahren bzw. dem örtlichen Mindestalter vom separaten Angebot für jüngere Kinder. Dieser Basic Launch enthält keine Spielwerbung und richtet sich an das reguläre Portal. Altersregeln für den Zugang und die Wirksamkeit einer Einwilligung getrennt prüfen.

### Unterschiede nach Zielgebiet

| Zielgebiet | Für diesen Betrieb prüfen |
| --- | --- |
| Schweiz | Urteilsfähigkeit für die konkrete Entscheidung, Einbezug der gesetzlichen Vertretung, datenschutzfreundliche Voreinstellungen und Schutz der Persönlichkeit. |
| EU und EWR | Art. 8 DSGVO betrifft direkt an Kinder gerichtete Online-Dienste, soweit die Verarbeitung auf Einwilligung beruht. Je Land gilt eine Grenze von 13 bis 16 Jahren. Unterhalb der Grenze Zustimmung der Sorgeberechtigten mit angemessenen Mitteln prüfen. Für alle Zwecke die Interessen von Kindern besonders gewichten. |
| Vereinigtes Königreich | Der [Children’s Code](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/) sieht bei voraussichtlicher Nutzung durch Kinder unter anderem eine Risikobewertung, hohe Privatsphäre als Standard und Zurückhaltung bei Profilbildung vor. Schutz auf alle anwenden oder Alter risikogerecht berücksichtigen ([Auszüge, Standards 2–3, 7 und 12](https://github.com/ViaCara/compliance-references/blob/7b1bd9f81456f13b53c6fae8c70b9913bd6acc50/corpus/guidance/uk/ico/age-appropriate-design-code.md)). |
| USA | Die COPPA-Prüfung unten umfasst auch gastbezogene Kennungen. Die Ausnahme für rein interne Abläufe nicht pauschal auf öffentliche Inhalte oder Werbetracking übertragen. |
| Brasilien | Das [Estatuto Digital, Gesetz 15.211/2025](https://github.com/Licitei/leis/blob/fca72df66f8886192a1283d40ccaa07abe5b0d5a/federal/br-federal-lei-2025-09-17-15211.md) nennt in Art. 7 und 21–22 besonders schützende Vorgaben, Moderation und Elternbeteiligung beim Austausch von Inhalten in Spielen sowie ein Verbot kommerzieller Profilwerbung gegenüber Minderjährigen. Aktuelle Fassung und Anwendbarkeit auf Strecken, Reaktionen und Portalwerbung prüfen. |

Diese Auswahl deckt keine weltweite Freigabe ab. Pro weiterem Markt Zielgruppe, tatsächlich erreichbare Funktionen und die dort geltenden Vorgaben prüfen. Fehlen notwendige Schutzmassnahmen, die betroffene Funktion oder Region bis zur Klärung von der Veröffentlichung ausnehmen.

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
- CrazyGames empfiehlt unter [User Consent](https://docs.crazygames.com/requirements/technical/#user-consent) bei zusätzlichen personenbezogenen Daten einen einfachen Hinweis. Beim ersten Portaltraining ist der Datenschutz neben dem Startknopf erreichbar. [Textvorschlag für Freunde-Lobbys und SDK](CRAZYGAMES-DATENSCHUTZ.md) und tatsächliche Portalvorschau separat abnehmen.

### Fundstellen und Prüfgrenze

Für den Basic Launch am 16. Dezember 2026 wurden die [Originalvorgaben](CRAZYGAMES.md), die [Developer Terms, Ziffer 10](https://files.crazygames.com/documents/developer_terms_20260414.pdf), die EDÖB-Hinweise zu [Informationspflicht](https://www.edoeb.admin.ch/de/informationspflicht) und [Auslandsbekanntgabe](https://www.edoeb.admin.ch/de/bekanntgabe-von-personendaten-ins-ausland) sowie die amtlichen Fundstellen zur [DSGVO](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=de) und zu [§ 25 TDDDG](https://www.gesetze-im-internet.de/ttdsg/__25.html) herangezogen. Die unten aufgeführten Fassungen dokumentieren den früheren Textabgleich. Anwendbarkeit, freigegebene Dienste, Vertragsumfang und Länder bleiben im Einzelfall zu prüfen.

| Amtliche Fundstelle | Herangezogene Textfassung |
| --- | --- |
| [DSG](https://www.fedlex.admin.ch/eli/cc/2022/491/de), insbesondere Art. 6–9, 16–19, 21–22, 25, 28, 30–32 und 49 | [Gesetz vom Stand 7. Juli 2025](https://github.com/P6g9YHK6/lex-helvetica-de/blob/5a0b0fd1fca99aadb6d973f510b7d2ddc4593241/2%20Privatrecht/23%20Geistiges%20Eigentum%20und%20Datenschutz/235%20Datenschutz/235.1%20Bundesgesetz%20%C3%BCber%20den%20Datenschutz%20%28Datenschutzgesetz,%20DSG%29.md) |
| [DSV](https://www.fedlex.admin.ch/eli/cc/2022/568/de), Art. 18 und Anhang 1 | [Verordnung vom Stand 1. Dezember 2025](https://github.com/P6g9YHK6/lex-helvetica-de/blob/5a0b0fd1fca99aadb6d973f510b7d2ddc4593241/2%20Privatrecht/23%20Geistiges%20Eigentum%20und%20Datenschutz/235%20Datenschutz/235.11%20Verordnung%20%C3%BCber%20den%20Datenschutz%20%28Datenschutzverordnung,%20DSV%29.md) |
| [FMG](https://www.fedlex.admin.ch/eli/cc/1997/2187_2187_2187/de), Art. 45c und [ZGB](https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de), Art. 16 und 19c | [Gerätezugriffe](https://github.com/P6g9YHK6/lex-helvetica-de/blob/5a0b0fd1fca99aadb6d973f510b7d2ddc4593241/7%20%C3%96ffentliche%20Werke/78%20Post-%20und%20Fernmeldeverkehr/784%20Fernmeldeverkehr/784.1%20Fernmeldedienste/784.10%20Fernmeldegesetz%20%28FMG%29.md) und [Urteilsfähigkeit](https://github.com/legalize-dev/legalize-ch/blob/bb25076ced856706100f601346a87764d8530630/ch/cc-24-233_245_233.md) |
| [DSGVO](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=de), insbesondere Art. 3, 5–8, 12–22, 27, 35, 44 ff. und 77, sowie [§ 25 TDDDG](https://www.gesetze-im-internet.de/tdddg/__25.html) | [Verordnungstext](https://github.com/rfordatascience/tidytuesday/blob/b4a59a55f944712196945c36f099c65cff0f40e0/data/2020/2020-04-21/gdpr_text.tsv) und [Gerätezugriff in Deutschland](https://github.com/kmein/gesetze/blob/fe94692ca0493587e7a56430db88c883c15b51b7/laws/TDDDG-BJNR198210021.md) |
| [US COPPA Rule](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312), 16 CFR §§ 312.2, 312.4–6, 312.10 | [Anwendungsbereich, Elternrechte und Aufbewahrung](https://github.com/lexifina/united-states-cfr-law/tree/9f7497f2edb43e4cb22b25ec75ace71c0c5ac30a/title-16-part-0312) |

Cloudflare dokumentiert [regionale Verarbeitung](https://github.com/cloudflare/cloudflare-docs/blob/157ef08c0f222a3d547075ec89e2e87e9915152c/src/content/docs/data-localization/regional-services/index.mdx) und [Logpull](https://github.com/cloudflare/cloudflare-docs/blob/157ef08c0f222a3d547075ec89e2e87e9915152c/src/content/docs/logs/logpull/enabling-log-retention.mdx) als konfigurationsabhängig. Der Proxy und der Mail-Empfang wurden bestätigt. Die aktiven Einstellungen für regionale Verarbeitung und Logpull waren mit den verfügbaren Leserechten nicht einsehbar.

## Öffentliche Ergänzungen der Installation

`DATENSCHUTZ_JSON` ist eine Servervariable wie `IMPRESSUM_JSON`. Der Inhalt wird als Text **öffentlich** ausgeliefert, auch bei `approved: false`. Nur zur Anzeige bestimmte Angaben einsetzen. Keine internen Notizen, Verträge, Schlüssel, Anfragen oder Prüfnachweise einfügen. Keine persönlichen Angaben in Git oder Tickets übernehmen.

| Impressum | `DATENSCHUTZ_JSON` | Ausgabe |
| --- | --- | --- |
| Mitgelieferter Anbieter und `IMPRESSUM_ADDRESS` | Leer | Freigegebene Projektfassung |
| Mitgelieferter Anbieter ohne Anschrift | Beliebige gültige Einstellung | Hinweis auf die fehlende Postanschrift und Entwurfsstatus |
| Eigener Anbieter über `IMPRESSUM_JSON` | Leer | Allgemeine Spieltexte und Hinweis auf die fehlenden Angaben, ohne die Dienste des Projekts |
| Beliebiger Anbieter mit vollständiger Anschrift | Eigenes Objekt | Eigene Ergänzungen und deren Freigabestatus, auch bei `approved: false` |

Für eine abweichende Installation die [Projektfassung](../server/datenschutz.public.json) ausserhalb des Repositorys kopieren und zuerst `approved` auf `false` setzen. Beide Sprachen samt Anbieterangaben, Fristen, Rechtsgrundlagen und Stand der Fassung an die Installation anpassen. Eine eigene Konfiguration ersetzt die sechs Abschnitte vollständig. Sie enthält `approved` als booleschen Wert und je ein Objekt `de` und `en` mit genau diesen sechs nicht leeren Textfeldern.

| Feld | Vom Betreiber je Sitz und Zielmarkt zu klären |
| --- | --- |
| `bases` | Zweck und Rechtsgrundlage pro Verarbeitung, einschliesslich Gerätezugriffen, möglichen Einwilligungen und Widerruf |
| `recipients` | Verantwortlicher und Kontakt, ggf. Datenschutzbeauftragter, eigene Aufgaben und Plattformaufgaben, tatsächliche Empfänger und Dienste mit ihren Zwecken |
| `transfers` | Tatsächliche Speicherorte und Übermittlungen, ggf. Schutzmassnahmen und Auskunftsweg |
| `retention` | Fristen oder Kriterien für Veröffentlichungen, Archive, Sperren, Anfragen, Hosting- und Proxyprotokolle, SDK und Sicherungen |
| `rights` | Anwendbare Rechte und Verfahren, Antwortfristen, Beschwerdeweg und zuständige Stelle |
| `minors` | Altersvorgaben, verständliche Hinweise für Minderjährige und ggf. Beteiligung der Sorgeberechtigten nach Land und Portal |

Das eigene Objekt einzeilig in der privaten Serverkonfiguration hinterlegen. Bei Compose die Variable in der privaten `.env` in einfache Anführungszeichen setzen, Zeilenumbrüche in Texten als `\n` schreiben und den Spielcontainer neu erstellen. Bei direktem Betrieb die Variable dem Node-Prozess übergeben und ihn neu starten. Ungültige, unvollständige oder zusätzliche Felder stoppen den Start ohne Ausgabe der Werte. Nach dem Update die Kontaktangaben und den Stand auf `/datenschutz`, `/datenschutz?lang=en` sowie im Spiel vergleichen.

## Private Abnahme und Freigabe

Diese Liste in einen geschützten Bereich kopieren. Nur dort ausfüllen.

- [ ] [Impressum](IMPRESSUM-CHECKLISTE.md) samt Zuständigkeit, Anschrift und erreichbarem privatem Kontakt prüfen. Mit einer synthetischen Anfrage die Bearbeitung von Auskunft, Korrektur und verlorenem Gastzugang erproben. Keine Schlüssel oder öffentlichen Identitätsnachweise anfordern.
- [ ] Auf beiden Routen die tatsächlichen Zugriffe mit der [Prüfmatrix](SPEICHERZUGRIFFE.md#anonymisierte-prüfmatrix) vergleichen. SDK, Hosting, Protokolle und Sicherungen einbeziehen. Später aktivierte Dienste vor Freischaltung gesondert erklären und erneut prüfen.
- [ ] Beide Sprachen einschliesslich aller sechs Felder fachlich prüfen. Die Ziele für Logs und Backups erst nach bestätigter Umsetzung als tatsächliche Fristen angeben. Die manuelle 90-Tage-Regel für Support mit einem Testfall prüfen. Bei abweichendem Betrieb auch die festen Spieltexte anpassen.
- [ ] Im echten Portal die aktuellen Kontakt-, Link- und Hinweisregeln für die jeweilige Veröffentlichungsphase prüfen. Auf kleinen Geräten die Hinweise vor der ersten Veröffentlichung lesen und zur Fahrt zurückkehren. Die [technische Abnahme](../TESTING.md#datenschutz-und-löschweg) wiederholen.
- [ ] Mit eingerichtetem Betreiberzugang den [Löschweg](VEROEFFENTLICHUNG.md#anfragen-kontakt-und-fristen) einschliesslich Sicherungen und Wiederherstellung erproben. Die private Warteschlange regelmässig prüfen. Der Antrag allein entfernt keine Einträge.

### Separater Freigabevermerk

Am 16. Dezember 2026 hat der Betreiber die Texte für Build & Race auf Deutsch und Englisch zur Verwendung mit dem Projektimpressum freigegeben. Diese Freigabe betrifft die Datenschutzhinweise. Sie belegt weder eine unabhängige Rechtsprüfung noch die tatsächliche Konfiguration von Netzdachs oder die Abnahme der Einbettung durch CrazyGames. Angaben zu Aufbewahrungszielen und belegten Fristen bleiben getrennt.

Für jede weitere Fassung die Freigabe zurücksetzen und die betroffenen Punkte erneut prüfen. Privat festhalten, wer welche Revision, Texte, Sprachen, Zielmärkte und Portalversion wann geprüft hat. Prüffundstellen und erneuten Prüftermin ergänzen. Nach der Betreiberfreigabe `approved` auf `true` setzen und beide Seiten und Dialoge kontrollieren.
