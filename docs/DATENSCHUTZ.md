# Datenschutzhinweise für Website und Portal

**Betreiberfreigabe für beide Sprachfassungen aus [#85](https://github.com/Maxiremusik/Build-and-race/issues/85) steht aus.** Vor dem öffentlichen Einsatz die folgenden Punkte privat prüfen und die Entscheidung separat festhalten. Den Entwurf nur auf einer geschützten Vorabinstanz abnehmen.

## Was der Build liefert

- `/datenschutz` und `/datenschutz?lang=en` funktionieren ohne Anmeldung, JavaScript und WebGL. Website und Spiel verwenden die [gleichen Texte](../server/privacy.js). Die Kontaktdaten stammen aus dem [Impressum](../DEPLOYMENT.md#impressum-vor-dem-öffentlichen-start) der Installation.
- Die Website öffnet die Hinweise in einem eigenen Tab. Im Portal öffnet sich ein Dialog über der aktuellen Ansicht. Er lädt erst auf Wunsch `/api/datenschutz` in der Spielsprache, ohne Gastberechtigung, Cookies oder Referrer. Er enthält keine externen Links und löst weder Freigabe noch Veröffentlichung aus. Escape oder **Schliessen** führt zurück. In einem laufenden Online-Rennen läuft die Serverzeit weiter.
- Der [Abgleich der Speicherzugriffe](SPEICHERZUGRIFFE.md) umfasst lokale Spielstände, freiwillige Bedienhilfen, Gastzugang, Kontowechsel, SDK-Start und optionalen Abgleich. Die [Veröffentlichungsprüfung](VEROEFFENTLICHUNG.md) beschreibt Raumbeitritt, Ranglisten, Replays, Kurse, Stimmen, Meldungen und das Löschen in SQLite. Die technischen Löschkriterien sind von den noch zu bestätigenden Betriebsfristen getrennt.
- Die [versionierte Kopie der Portalregeln](https://github.com/cosmicrafts/Adventures-Bevy/blob/dc7303d59eb438165d4ba6d789eec92bc011035f/crazygames.md#L312-L317) empfiehlt einen einfachen Hinweis und nennt die Darstellung im Spiel. Der Zugriff auf die [Originaldokumentation](https://docs.crazygames.com/) war in der Testumgebung gesperrt. Die aktuell geltenden Regeln und die echte Portalvorschau sind noch zu prüfen.

## Öffentliche Ergänzungen der Installation

`DATENSCHUTZ_JSON` ist eine Servervariable wie `IMPRESSUM_JSON`. Der Inhalt wird als Text **öffentlich** ausgeliefert, auch bei `approved: false`. Nur zur Anzeige bestimmte Angaben einsetzen. Keine internen Notizen, Verträge, Schlüssel, Anfragen oder Prüfnachweise einfügen. Keine persönlichen Angaben in Git oder Tickets übernehmen.

Ohne die Variable erscheint ein Entwurf mit dem Abschnitt **Offene Angaben**. Für die Vorabprüfung ein JSON-Objekt mit `approved` als booleschem Wert und je einem Objekt `de` und `en` anlegen. Jedes Sprachobjekt braucht genau diese sechs nicht leeren Textfelder.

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
