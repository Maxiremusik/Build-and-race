# Eigenes Hosting unter Linux

Die öffentliche Instanz läuft auf [playbuildandrace.com](https://playbuildandrace.com/).
Die [Cloudflare-Konfiguration](deploy/cloudflare/README.md) gilt für diese Instanz.
Für eine eigene Installation genügen die folgenden Schritte.

## Impressum vor dem öffentlichen Start

### Technische Einrichtung

Der Server liefert `/impressum` als eigenständige HTML-Seite ohne JavaScript, Anmeldung oder WebGL. Die Routen `/api/impressum` und `/impressum.json` (Solo) liefern dieselben öffentlichen Textfelder für den Dialog im Spiel. Alle Antworten sind öffentlich und verwenden `Cache-Control: no-store`. Die Datei [impressum.public.json](server/impressum.public.json) enthält die für dieses Projekt freigegebenen öffentlichen Angaben zu Anbieter, Land und E-Mail. Der Server übernimmt keine Daten aus Git-Profilen, Commits oder Spielkonten.

**Postanschrift für Build & Race ergänzen**

1. Die vollständige, zur Veröffentlichung bestimmte Anschrift einschliesslich Land in der privaten `.env` auf dem Server hinterlegen. Das folgende Beispiel ist fiktiv.
   ```dotenv
   IMPRESSUM_ADDRESS='Testweg 0, 00000 Beispielstadt, Musterland'
   ```
2. Die Datei aus Git heraushalten. Der Wert wird nach dem Neustart im Impressum, im Spiel und über die API öffentlich sichtbar. Ohne Anschrift zeigt der Server das Land und einen Hinweis auf die fehlende Postanschrift an.
3. Bei Compose `docker compose up -d --build --force-recreate game` ausführen. Ohne Compose die Variable an den Node-Prozess übergeben, etwa mit `node --env-file=.env build/server/index.js`.
4. Den Direktabruf von `/impressum` sowie den Dialog unter `/crazygames` kontrollieren.

**Andere Betreiber und zusätzliche Felder**

Für eigene Installationen in der privaten `.env` die Variable `IMPRESSUM_JSON` als einzeiliges JSON-Objekt in einfachen Anführungszeichen setzen. Diese Variable ersetzt sämtliche mitgelieferten Angaben einschliesslich `IMPRESSUM_ADDRESS`. Zeilenumbrüche in Texten als `\n` schreiben. Für Entwicklung und Tests nur [synthetische Werte](tests/support/impressum.json) verwenden.

Das technische Minimum für das JSON-Objekt sind die drei nicht leeren Textfelder `provider`, `address` und `contact`. Die [Checkliste](docs/IMPRESSUM-CHECKLISTE.md) erläutert die weiteren Felder. Leere optionale Felder entfallen. Bei ungültigem JSON, unbekannten Feldern oder fehlenden Mindestangaben im Objekt bricht der Start ab.

### Freigabe durch den Betreiber

**Vor dem öffentlichen Start** die [Checkliste](docs/IMPRESSUM-CHECKLISTE.md) privat kopieren und abarbeiten. Auf einer geschützten Vorabinstanz beide Ansichten und die API mit den geprüften Pflichtangaben abgleichen und den Kontakt testen. Bei fehlenden echten Angaben, Platzhaltern oder ausstehender Freigabe den Start stoppen. Ein erfolgreicher Serverstart oder Test ist keine rechtliche Freigabe. Welche Angaben gelten, hängt unter anderem von Sitz, Rechtsform, Tätigkeit und Zielmärkten ab.

## Datenschutz vor dem öffentlichen Start

Für **Build & Race** enthält der Build die [vom Betreiber freigegebenen Texte auf Deutsch und Englisch](server/datenschutz.public.json). Bei mitgeliefertem Impressum die vollständige Anschrift in `IMPRESSUM_ADDRESS` setzen und `IMPRESSUM_JSON` sowie `DATENSCHUTZ_JSON` leer lassen. Ein bereits eingetragener eigener Datenschutztext hat Vorrang, auch wenn er noch den Status `approved: false` hat. Beim Update prüfen, welche Fassung tatsächlich ausgeliefert wird.

Bei **eigenem Impressum** über `IMPRESSUM_JSON` braucht die Installation ihre eigenen [Ergänzungen in beiden Sprachen](docs/DATENSCHUTZ.md#öffentliche-ergänzungen-der-installation) in `DATENSCHUTZ_JSON`. Fehlen diese, die Freigabe der verwendeten Texte oder die Postanschrift, erscheint der Entwurfshinweis. Für die Bearbeitung von Löschanträgen den [Betreiberzugang](docs/VEROEFFENTLICHUNG.md#betreiberzugang-und-bearbeitung) einrichten.

**Beim Wechsel von einer älteren Version** die bestehende Konfiguration prüfen. Seit [#108](https://github.com/Maxiremusik/Build-and-race/pull/108) ist die Freigabe über ein vollständiges `DATENSCHUTZ_JSON` mit `"approved": true` möglich. Bis einschliesslich [#110](https://github.com/Maxiremusik/Build-and-race/pull/110) war dieser Weg auch für das Projekt erforderlich. Ein einzelnes Freigabefeld genügt dafür nicht. Eine ältere eigene Fassung erst nach dem Abgleich mit den aktuell eingesetzten Diensten ersetzen.

Nach dem [Update](#sicherung-wiederherstellung-und-updates) auf `/datenschutz` und `/datenschutz?lang=en` den Abschnitt mit den Rechtsgrundlagen öffnen. Den Stand der Texte, den Kontakt und die Anzeige im Spiel kontrollieren. Die Freigabe erfolgt über die Serverkonfiguration. Im Verwaltungsportal gibt es dafür keinen Schalter.

Bei der Abnahme die [tatsächlichen Aufbewahrungszeiten](docs/DATENSCHUTZ.md#löschfristen-im-betrieb), [Empfänger und Länder](docs/DATENSCHUTZ.md#internationale-datenwege) sowie den [Kinderschutz je Zielgebiet](docs/DATENSCHUTZ.md#kinderschutz-beim-internationalen-angebot) getrennt prüfen. Die Freigabe ändert nur die Kennzeichnung des Textes. Sie aktiviert weder eine Backup-Rotation noch eine Löschregel im Postfach oder bei einem Dienstleister.

`/datenschutz`, `/datenschutz/`, `/datenschutz.json` und `/api/datenschutz` zum gleichen Node-Prozess durchreichen. Sprachparameter `?lang=en` und `Cache-Control: no-store` auch am Proxy und CDN erhalten. Nach jedem Update die öffentliche HTML-Antwort und den Dialog im Portal in beiden Sprachen prüfen.

## Voraussetzungen und Upload

Für die Standardinstallation braucht der Server Linux mit Docker Engine, dem Compose-v2-Plugin, einer öffentlichen Domain und persistentem Plattenspeicher. DNS-A- und gegebenenfalls AAAA-Einträge zeigen auf die Maschine. Die Firewall und gegebenenfalls der Router müssen TCP 80 und TCP 443 an Caddy weiterleiten. UDP 443 erlaubt zusätzlich HTTP/3. Der Spielcontainer veröffentlicht seinen Port 3000 nur im internen Compose-Netz. Der Multiplayer läuft als dauerhafter Node-Prozess mit WebSocket-Verbindungen.

Das heruntergeladene Archiv zum Beispiel mit SFTP nach `/srv` übertragen, entpacken und in das Verzeichnis mit der Datei `docker-compose.yml` wechseln. Die Ordner `dist/` und `build/` aus dem Archiv gehören zur Installation. Das Dockerfile verwendet diese mitgelieferten Produktionsdateien. Für den ersten Start müssen die öffentlichen Containerimages aus dem Registry geladen werden können.

```bash
cp .env.example .env
nano .env
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

In `.env` den Wert von `DOMAIN` auf den eigenen DNS-Namen setzen, etwa `rennen.example.org`. Caddy holt und erneuert das öffentliche TLS-Zertifikat. Die Spieler öffnen danach `https://rennen.example.org/`. HTTP wird auf HTTPS umgeleitet. Der Client leitet die Adresse für `/ws` aus der eigenen URL ab. Caddy leitet den WebSocket-Upgrade und den ursprünglichen Host weiter. Über „Multiplayer“ erstellt ein Gast einen Raum, ein zweiter Gast nutzt den Raumcode oder Einladungslink. Öffentlich erstellte Räume erscheinen vor dem Start mit Streckenname und Belegung in der Lobbyliste.

Ein lokaler Durchlauf mit `DOMAIN=localhost` nutzt Caddys lokale CA. Für einen privaten Test kann deren öffentliches Wurzelzertifikat ausgelesen und gezielt in der Testanwendung vertraut werden. Auf einem iPad verweist „localhost“ auf das iPad selbst. Ein öffentlich vertrauenswürdiger Name erleichtert die gemeinsame Nutzung.

```bash
docker compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > caddy-test-root.crt
curl --cacert caddy-test-root.crt https://localhost/health
```

## Google-Suche nach dem Deployment prüfen

Der Node-Server erzeugt Canonical, `VideoGame`-Daten, `/robots.txt` und `/sitemap.xml` zur Laufzeit aus `DOMAIN`. Den öffentlichen DNS-Namen ohne Protokoll, Port oder Pfad eintragen. Compose übergibt denselben Wert an Caddy und das Spiel. Ohne Compose und ohne gesetztes `DOMAIN` verwendet Node `playbuildandrace.com`. Nach einer Änderung den Prozess mit der neuen Konfiguration starten. Für die öffentliche Website den Node-Server hinter HTTPS verwenden. Das Verzeichnis `dist/` allein enthält die dynamischen Angaben und HTTP-Header nicht.

Nur die deutsche Startseite `/` ohne Parameter steht in der Sitemap. Beide CrazyGames-Pfade, Spielaufrufe mit Abfrageparametern (einschliesslich `?room=…`), `/index.html`, APIs und Betriebsdaten erhalten `X-Robots-Tag: noindex`. Den Abruf durch Suchmaschinen zulassen, damit sie den Header lesen können. Proxy und CDN müssen den Header weiterreichen und Antworten mit und ohne Parameter getrennt behandeln. `noindex` schützt keine Daten. Zugriffskontrollen und die Sperre für `/metrics` am Proxy bleiben erforderlich.

1. Nach dem Rollout die öffentliche Adresse prüfen. Die Startseite muss HTTP 200 liefern, einen absoluten HTTPS-Canonical auf sich selbst enthalten und indexierbar sein. Quelltext und gerenderte Seite auf Titel, Beschreibung, eine Hauptüberschrift und sichtbaren Spieltext vergleichen. Die URL im [Schema.org-Validator](https://validator.schema.org/) prüfen. Die Sitemap muss genau die Startseite nennen. Am Portal und am Testlink den `noindex`-Header kontrollieren. Ein unbekannter Pfad muss 404 liefern.
2. Als Betreiber in der [Google Search Console](https://search.google.com/search-console/) die Domain-Property wählen oder hinzufügen und den Inhabernachweis per DNS-TXT beim DNS-Anbieter abschliessen. Zugangsdaten und Bestätigungswerte ausserhalb des Repositorys verwalten.
3. Unter **Sitemaps** die vollständige HTTPS-Adresse von `/sitemap.xml` einreichen. Den Abrufstatus und die Zahl der erkannten URLs kontrollieren.
4. In **URL-Prüfung** die vollständige Startadresse mit abschliessendem Slash eingeben. **Live-URL testen**, gerendertes HTML und Screenshot prüfen und bei Bedarf die Indexierung beantragen. Nach dem nächsten Crawl den Indexierungsstatus und die von Google gewählte kanonische URL prüfen. Für die Portalpfade und einen Testlink den Ausschluss prüfen. Keine echten privaten Einladungen einreichen.
5. Sobald Daten vorliegen, unter **Leistung → Suchergebnisse** nach der Startseite filtern. Impressionen und Klicks für den Spielnamen und Suchanfragen zu Browserrennspielen und Streckeneditoren über gleich lange Zeiträume vergleichen. Bei Ausfällen **Seitenindexierung** und URL-Prüfung erneut aufrufen. Google entscheidet über Aufnahme und Darstellung.

[Google Search Central – Startleitfaden zur Suchmaschinenoptimierung](https://developers.google.com/search/docs/fundamentals/seo-starter-guide?hl=de)

## Einbettung unter /crazygames

Caddy liefert die Website und den Portal-Einstieg über denselben Host aus. Die Website unter `/` und `/index.html` erlaubt nur Frames derselben Herkunft. Für `/crazygames` und `/crazygames/` setzt Node eine eigene Content Security Policy (CSP) ohne `X-Frame-Options`. Ohne Konfiguration dürfen nur Seiten desselben Ursprungs einbetten. Der direkte Aufruf bleibt möglich.

1. Im Developer Portal als externe Spieladresse `https://playbuildandrace.com/crazygames` verwenden. Wer einen eigenen Host verwendet, passt nur den Hostnamen an. Die [offizielle Frame-Kette](https://docs.crazygames.com/resources/html5/sitelock/) und die tatsächliche Vorschau prüfen.
2. In der für CrazyGames vorgesehenen Installation `CRAZYGAMES_FRAME_ANCESTORS=crazygames` setzen. Das ergibt `frame-ancestors 'self' *.crazygames.com capacitor://*.crazygames.com`. Für isolierte Tests sind weiterhin durch Kommas getrennte vollständige HTTPS-Ursprünge ohne Pfad möglich. Nur das benannte Profil erlaubt die beiden festen Wildcards.
3. Nach einer Änderung mit `docker compose up -d --wait` die Konfiguration übernehmen. An weiteren Proxys und bei Cloudflare auf den beiden Portalpfaden zusätzliche Frame-Sperren entfernen. Mehrere CSP-Header gelten gleichzeitig. Die Header der Hauptseite beibehalten. HTML und Dateien mit gleichbleibendem Namen wie das Logo müssen revalidiert werden. Nur die JS- und CSS-Dateien mit Inhaltshash erhalten ein Jahr Cachezeit.
4. Vom Prüfcomputer aus mit der Konfiguration und den Dateien desselben Releases die **endgültige öffentliche Adresse** testen. Der folgende Aufruf mit Node 24 oder 26 liest nur Daten. Er prüft TLS, GET und HEAD mit und ohne Schrägstrich, Einladungsparameter, CSP, Frame-Header, Cache, `/health` und die öffentliche Sperre von `/metrics`. Eine Weiterleitung an der kanonischen Spieladresse gilt als Fehler.

```bash
CRAZYGAMES_FRAME_ANCESTORS=crazygames node scripts/check-portal.mjs https://playbuildandrace.com --release
```

Mit `--release` prüft der Befehl zusätzlich das offizielle Frame-Profil, die Dateinamen des JS- und CSS-Einstiegs aus `dist/index.html`, den vollständigen Inhalt von `dist/licenses.txt` und den bekannten externen Link. Er vergleicht Impressum und Datenschutz auf Deutsch und Englisch mit den Antworten für beide Spielmodi, einschliesslich der HTML-Varianten mit Schrägstrich. Er meldet abweichende Versionen, eingefügte Skripte und bekannte Entwurfspassagen ohne Kontaktwerte auszugeben.

Für `playbuildandrace.com` vergleicht er den Inhalt beider Sprachfassungen zusätzlich mit dem ausgelieferten Serverbuild aus `build/`. Dabei verwendet er als Kontakt das öffentliche Impressum. Eine ältere, als freigegeben markierte Installation kann vom Projekt abweichen. In diesem Fall den Serverstand und eine allfällige Überschreibung in `DATENSCHUTZ_JSON` prüfen. Auf anderen Hosts können eigenständige Betreibertexte zum Einsatz kommen. Die tatsächliche Richtigkeit des Kontakts, die Freigabe und die Rechte nach der [Checkliste](docs/CRAZYGAMES.md) separat bestätigen. Für lokale Testhosts mit einer eigenen Elternseite `--release` weglassen.

Die ausgegebene `frame-ancestors`-Liste mit der bestätigten Liste vergleichen. Anschliessend im echten Vorschau- und Portal-Frame den Spielstart und eine Lobby mit zwei Gästen prüfen. Eine fremde Kontrollseite muss am Frame-Schutz scheitern. Die [lokale Abnahme](TESTING.md#portal-und-wiederherstellung) verwendet eigene Testadressen. Eine Freigabe durch CrazyGames bleibt separat zu bestätigen.

### Ressourcen und Verbindungen

Vor der Freigabe die [Speicherzugriffe und offenen Betreiberprüfungen](docs/SPEICHERZUGRIFFE.md) mit den aktiven Proxy-, Protokoll- und Portaleinstellungen abgleichen. Im Spiel sind dauerhafte Bedienhilfen und SDK-Spielstandabgleich zunächst aus. Das Portal initialisiert das SDK bereits beim Einstieg. Die tatsächlichen Zugriffe beim Start und nach Änderungen der Plattformwahl in der vorgesehenen Vorschau separat prüfen.

Der Portal-Einstieg lädt zusätzlich zu den lokalen Skripten, Stylesheets und Schriften nur das [CrazyGames HTML5-SDK v3](https://sdk.crazygames.com/crazygames-sdk-v3.js) als externes Skript. Client und Server verwenden dieselbe URL aus `shared/platform.js`. API und WebSockets bleiben auf den Spielursprung beschränkt. Beide Spielprofile beschränken Skripte und Ressourcen auf notwendige Quellen. Das Portal erlaubt zwei feste Stilblöcke des SDK per Hash. Nach Änderungen am externen Skript im Portal die Sicherheitsmeldungen und die Displayränder prüfen. Die CSP erlaubt zusätzlich den Hash der frühen Ladefehleranzeige, Stilattribute der Oberfläche und eingebettete Bildvorschauen. Nach einer Änderung des Inline-Skripts in `index.html` den SHA-256-Wert in `server/http.js` mit dem neu gebauten HTML abgleichen. Der Test in `tests/game-entry.test.js` kontrolliert diesen Wert.

Ein erlaubter Elternursprung erhält ausschliesslich die Erlaubnis zum Einbetten. Der Browser sendet beim Upgrade den Ursprung des **Spieldokuments**. Der Client bezieht API, Upload und Replays über `https://rennen.example.org/api/…` und die Lobby über `wss://rennen.example.org/ws`. Die Basis der Spieldateien, der Frame und Parameter wie `api` oder `ws` ändern diese Ziele nicht. Caddy übergibt `Host`, setzt `X-Forwarded-Proto` und unterstützt den Upgrade auf WebSocket. Bei eigenen Proxys diese Angaben verlässlich setzen, eingehende Forwarding-Header überschreiben und den Node-Port intern halten. Im Netzwerkprotokoll des Browsers muss der Upgrade unter `/ws` mit Status 101 gelingen.

Diese Installation nutzt einen gemeinsamen Ursprung und braucht keine CORS-Freigaben. Bei einer späteren Trennung der API sind eine vertrauenswürdige Serverkonfiguration und eigene Tests erforderlich. Nur die Spielursprünge für die benötigten API-Pfade, GET, POST, OPTIONS und die Header `Content-Type` (JSON) und `Authorization` zulassen. WSS-Ziel, CSP und Origin-Prüfung dann ebenfalls auf die konkreten Adressen begrenzen.

Sperrt ein Browser den Speicher im Frame, hält der Client Gastkennung und Raumticket während der laufenden Verbindung und ihrer Wiederverbindung im Arbeitsspeicher. Nach einem Neuladen ist die Zuordnung ohne Browserspeicher nicht gesichert. Eigene Strecken vor dem Schliessen als JSON exportieren. Veröffentlichungen und serverseitig bestätigte Zeiten liegen in SQLite.

## Spielserverzugriffe

`GAME_BACKEND` bestimmt beim Laden des Dokuments, welche Onlinefunktionen der Client verwendet. In Compose den Wert in `.env` setzen und mit `docker compose up -d --wait` übernehmen. Ohne Compose beispielsweise `GAME_BACKEND=web-only npm start` verwenden.

| Wert | Website `/` | Portal `/crazygames` |
| --- | --- | --- |
| `online` (Standard) | Online und solo | Online und solo |
| `web-only` | Online und solo | Nur solo |
| `solo` | Nur solo | Nur solo |

Der Solo-Client lädt die öffentlichen Hinweise im Portal über `/datenschutz.json` und `/impressum.json` vom Spielursprung ohne Gastkennung. Die Einstellung gilt für neu geladene Clients. Bereits offene Spiele und die Erreichbarkeit der Serverendpunkte bleiben unverändert. Für statische Auslieferung lässt sich die Einstellung bei `npm run build` festlegen. Eine beim Build gesetzte Einschränkung bleibt auch beim Serverstart bestehen. Für reguläre Auslieferungen den Standardbuild benutzen und die Umgebung beim Start setzen.

Meldet das SDK [Offlinebetrieb](https://docs.crazygames.com/resources/crazygames-app/), bleibt der eingebettete Client ebenfalls lokal. Der Client blendet alle Spielserverfunktionen aus und öffnet weder `/api/` noch `/ws`. SDK-Tonsteuerung und separat freigegebene Fortschrittsspeicherung bleiben unabhängig. Bei einer reinen Solo-Freigabe im Portal nur die lokalen Funktionen ankündigen. Nach Wiederaktivierung die [Einladungen prüfen](TESTING.md#sdk-und-offene-portalabnahme).

## Laufender Betrieb

### Meta Quest 3 über den Browser

Die Quest 3 verwendet dieselbe Spiel-Domain und denselben WebSocket-Endpunkt wie die anderen Geräte. Die HTTPS-Adresse direkt im Meta Quest Browser öffnen. Das Zertifikat muss auf der Brille gültig und vertrauenswürdig sein. Eine unverschlüsselte LAN-Adresse wie `http://192.168.1.20:3000` genügt für die immersive Sitzung nicht. `localhost` in der Brille bezeichnet die Brille selbst. Die mitgelieferte Caddy-Konfiguration deckt HTTPS und WSS unter einem öffentlichen DNS-Namen ab.

Im Race Hub erscheint **In VR fahren**, sobald der Browser Unterstützung für `immersive-vr` meldet. Die Freigabe am Headset bestätigen. Bei abgelehnter Freigabe kannst du die Website-Berechtigungen im Quest Browser prüfen und erneut starten. [Meta WebXR-Überblick](https://developers.meta.com/vr/documentation/web/webxr-overview/) · [Browserberechtigungen für WebXR](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Permissions_and_security)

Die VR-Sitzung fragt Handtracking als optionale WebXR-Funktion an. Die Quest liefert die erkannten Handgelenke und Fingerpositionen an den Browser. Das Spiel verarbeitet sie auf dem Gerät. Über die Spielverbindung gehen dieselben Fahrbefehle wie bei Controllern. Für Handtracking fallen keine zusätzlichen Serverdienste oder Downloads an. [WebXR Hand Input](https://www.w3.org/TR/webxr-hand-input-1/) · [Handtracking im Meta Quest Browser](https://developers.meta.com/vr/documentation/web/webxr-hands/)

```bash
docker compose logs --tail=100 game caddy
docker compose logs -f game
docker compose ps
docker compose restart game
docker compose exec -T game node -e "fetch('http://127.0.0.1:3000/metrics').then(r=>r.json()).then(console.log)"
```

Der Healthcheck prüft den HTTP-Server unter `/health`. Die Restart-Policy `unless-stopped` startet beendete Prozesse automatisch und respektiert ein bewusstes Stoppen. Ein fehlgeschlagener Healthcheck kennzeichnet den Container als „unhealthy“ und liefert eine Diagnose. Compose wartet beim Hochfahren auf den gesunden Spielserver. Caddy persistiert Zertifikate und Kontoinformationen im Volume `caddy_data`.

Für `/admin` vor dem öffentlichen Start `MODERATION_TOKEN` und `ADMIN_MODERATOR_KEY` als separate Geheimnisse setzen. Für die Löschberechtigung zusätzlich `ADMIN_ERASURE_KEY` hinterlegen. Anmeldung, Berechtigungen und Abmeldung gemäss [Betriebsanleitung](docs/VEROEFFENTLICHUNG.md#betreiberzugang-und-bearbeitung) prüfen. Ohne gültigen Schlüssel bleibt die Betreiber-API gesperrt. Meldungen und Anfragen werden weiterhin gespeichert. Client und Server gemeinsam aktualisieren, da alte Clients keine Freigabeversion übermitteln.

SQLite legt Dateistruktur und Schema beim Start im Volume `DATA_VOLUME` an. Schema 8 übernimmt die Versionen 4, 6 und 7 sowie beide Vorabvarianten von Schema 5. Neue Profil- und Stimmenverweise dienen nur der Moderation. Vor dem ersten Start die Datenbank sichern. Bestehende Strecken werden einmalig geprüft. AutoMod speichert Treffer nur für den Ersteller und die Betreiber sichtbar. Die Wortlisten sind im Serverbuild enthalten. Es ist kein externer Dienst erforderlich. Das Backup umfasst Meldungen, Freigaben und Sperren. Für ein Downgrade die passende Sicherung einspielen. Ein abgeschlossener Durchgang speichert pro Teilnehmer das Ergebnis und die unveränderliche Rennstrecke unter einem Hash des zufälligen Gastschlüssels. Spielstände laufender Onlineräume liegen im Arbeitsspeicher. Ein Prozessneustart beendet diese Partien. Bei WebSocket-Unterbrechungen innerhalb eines laufenden Prozesses binden der Gastschlüssel und das Raumticket den Teilnehmer wieder an seinen Platz. Fehlt nach einem Tabwechsel das Ticket, kann derselbe Gast mit seinem Schlüssel und dem Raumcode einen getrennten Platz zurückholen. Er erhält ein neues Ticket. Das bisherige verfällt. Einen noch verbundenen Platz kann ein zweiter Tab ohne Ticket nicht übernehmen. Ein leerer Raum verfällt standardmässig nach 300 Sekunden. Das Löschen der Browserdaten entfernt den Gastschlüssel und lokale Strecken, Einstellungen, Bestzeiten sowie Ghosts. Eigene Strecken lassen sich vorab als JSON exportieren.

Die `.env.example` erläutert die Serverlimits und Messparameter. `MAX_ROOMS` begrenzt die gleichzeitig angelegten Räume. `MAX_TILES` und `MAX_MOVING` begrenzen eigene Strecken für Onlinepartien. Die Grenzen gelten auch beim Veröffentlichen. Der Host wählt in der Lobby aus der lokalen Bibliothek und dem Community-Katalog. Die Serversimulation validiert und verteilt die Geometrie an alle Fahrer. Die Standardwerte sind 500 beziehungsweise 20. Das Netzwerk verteilt standardmässig 20 Positionsupdates pro Sekunde, die Simulation berechnet 60 feste Schritte pro Sekunde. `SIM_HZ` steuert das Aufwachen des Schedulers und `SNAPSHOT_HZ` die Updatefrequenz.

### Automatische Gastlöschung ab Schema 8

Beim ersten Start mit diesem Build beginnt für bestehende Gastprofile eine Frist von 24 Kalendermonaten. Die [automatische Bereinigung](docs/DATENSCHUTZ.md#inaktive-gastprofile) läuft direkt im Spielserver, auch im Solo-Betrieb und ohne Betreiberanmeldung. Sie verwendet dieselbe Datenbank wie die manuelle Löschung. Bei aktiver Nutzung erneuert sich der Termin. Nach einem Neustart bleiben vorhandene Termine erhalten.

Vor dem Update die Serverzeit prüfen und die Migration in einem getrennten Volume testen. Eine zu weit vorgestellte Uhr kann eine verfrühte Löschung auslösen. Bei einem eigenen `DATENSCHUTZ_JSON` die bisherigen Texte zu Gastprofilen, Hoster, Protokollen und Support mit der aktuellen Vorlage abgleichen. Die Variable ersetzt die projektspezifischen Angaben vollständig. Nach dem Start die [Kontrollabfrage](docs/DATENSCHUTZ.md#inaktive-gastprofile) und die Hinweise in beiden Sprachen prüfen.

### Limits am Reverse Proxy

Die Community- und die Ranglisten-API zählen getrennt pro Minute je 48 Schreib- und 360 Lesezugriffe je bestätigtem Gast. Anonyme Anfragen teilen sich dieses Kontingent je Adresse. Das gemeinsame Adresslimit beträgt das Achtfache. Hinter einem Proxy ohne Adressweitergabe teilen dadurch alle Nutzer das Adresslimit und anonyme Leser ihr Kontingent. Vor einer öffentlichen Freigabe insbesondere die Lobbyliste unter erwarteter Last prüfen.

`TRUSTED_PROXY_IP` ist standardmässig leer. Nur bei fester, exklusiver Adresse des direkt verbundenen Caddy, der fremde Angaben ersetzt, dessen einzelne IP eintragen. Der Spielprozess darf dann nur über diesen vertrauenswürdigen Proxy erreichbar sein. Node übernimmt ausschliesslich einen einzelnen gültigen `X-Forwarded-For`-Wert von genau dieser Gegenstelle. Bei wechselnden Containeradressen oder ungeprüften Proxyketten leer lassen. [Messung und Wiederanlauf](TESTING.md#last-hinter-caddy).

### Ausfälle erkennen

Einen externen Monitor jede Minute `https://DOMAIN/health` abrufen lassen. Bei zwei aufeinanderfolgenden Fehlern, ungültigem TLS oder einer anderen Antwort als HTTP 200 mit `{"ok":true}` den Bereitschaftsdienst alarmieren. Ein interner Monitor liest `/metrics` im Compose-Netz. Steigende `persistenceErrors`, anhaltend steigende `droppedTicks` und ein ausbleibender Healthcheck erfordern eine Prüfung. Die einfache HTTP-Probe erkennt keine fehlerhaften Datenbankschreibvorgänge.

Auf dem Docker-Host freien Platz und Inodes für das SQLite-Volume samt WAL, Docker-Logs und Sicherungen überwachen, etwa mit `df -h` und `df -i`. Bei weniger als 20 % Reserve warnen und die Kapazität vor dem nächsten Backup prüfen. Auch das Alter des letzten erfolgreichen Backups überwachen. Bei Ausfall zuerst Status, Logs und Speicherplatz prüfen. Ein dauerhaft ungesunder, noch laufender Container braucht nach der Fehlerbehebung einen gezielten Neustart. Danach Healthcheck, WSS und eine gespeicherte Strecke prüfen.

## Sicherung, Wiederherstellung und Updates

Für jedes Release `dist/` und `build/` in einem sauberen Checkout mit demselben `npm ci` und `npm run build` erzeugen. Die CI vergleicht die ausgelieferten Dateien unter Node 26. Node 24 ab 24.13 wird zusätzlich getestet. Das Dockerfile verwendet Node 26 und übernimmt beide Verzeichnisse in ein Image. Vor dem Wechsel die laufenden Partien beenden lassen und ein Backup erstellen. Für einen Release-Build den Git-Commit als `REVISION` übergeben. Das Docker-Label und der lokale Tag kennzeichnen denselben Stand.

```bash
export REVISION="$(git rev-parse HEAD)"
docker compose build game
docker compose up -d --wait
docker image tag "$(docker compose images -q game)" "build-and-race:$REVISION"
```

Release-Kennung, Konfiguration und passendes Backup zusammen aufbewahren. Für eine Rückkehr den vorherigen kompletten Release mit seinem passenden Datenstand in einem neuen Volume starten.


Die folgenden Befehle erzeugen ein konsistentes kaltes Backup. Zuvor alle laufenden Partien beenden lassen. Auch die Konfiguration und den Volumenamen separat sichern. Bei `docker compose down` bleiben die benannten Volumes erhalten. Die Option `-v` löscht sie.

```bash
umask 077
mkdir -p backups
docker compose stop game
docker compose run --rm -T --no-deps game tar -C /app/data -czf - . > backups/build-race-data.tar.gz
docker compose start game
tar -tzf backups/build-race-data.tar.gz
```

Sicherungen verschlüsselt ausserhalb des Servers aufbewahren. Das Archiv hat kein automatisches Ablaufdatum. Für den Betrieb bei Netzdachs die Sicherungen des Hosters und etwaige manuelle Archive getrennt erfassen. Snapshots, ältere Dateiversionen und ausgelagerte Kopien einschliessen. Die in der [Moderationsanleitung](docs/VEROEFFENTLICHUNG.md#entscheidungsnachweis-und-sicherungen) vorgesehenen 30 Tage erst nach Prüfung der aktiven Rotation als tatsächliche Frist angeben.

Die Wiederherstellung regelmässig in einem isolierten Compose-Projekt mit eigenem Volumenamen und separaten Ports erproben. Beim Test die veröffentlichte Strecke, Stimme, Bestzeit und vollständige Aufzeichnung vor und nach dem Restore vergleichen. Die Browserabnahme übt dies mit eigens erzeugten Testdaten. Vor einer echten Wiederfreigabe seit der Sicherung ausgeführte Löschungen und Sperren nachziehen und ihre Wirksamkeit prüfen. Die knappen Entscheidungsnachweise allein reichen für die Zuordnung nicht aus.

Für die Wiederherstellung ein neues, leeres Volume über `DATA_VOLUME` wählen, beispielsweise `build-race-restored-20261119`. Im folgenden Befehlsablauf liest der Editor die existierende `.env`. Den alten Volumenamen für eine mögliche Rückkehr aufbewahren.

```bash
docker compose stop game
nano .env
docker compose run --rm -T --no-deps game tar -C /app/data -xzf - < backups/build-race-data.tar.gz
docker compose up -d
docker compose ps
```

Wer auch Caddys ACME-Konto, Zertifikate oder die lokale CA auf einen neuen Host mitnehmen möchte, kann das Caddy-Datenvolume beim gestoppten Proxy sichern. Das Archiv enthält private Schlüssel und braucht einen entsprechend geschützten Speicherort.

```bash
umask 077
docker compose stop caddy
docker compose run --rm -T --no-deps --entrypoint tar caddy -C /data -czf - . > backups/caddy-data.tar.gz
docker compose start caddy
```

Auf dem Zielhost vor dem ersten Start in ein frisches Caddy-Datenvolume zurückspielen, anschliessend wie oben starten. Die Caddy-Konfiguration selbst liegt im mitgelieferten `Caddyfile`.

```bash
docker compose run --rm -T --no-deps --entrypoint tar caddy -C /data -xzf - < backups/caddy-data.tar.gz
```

Für ein Update zuerst ein Backup erstellen, dann den neuen Release-Inhalt in das bestehende Projektverzeichnis legen. `.env`, Backup-Dateien und Compose-Projektname bleiben erhalten. Anschliessend `docker compose pull caddy`, `docker compose build --pull game` und `docker compose up -d` ausführen. Version des Archivs und letztes Backup zusammen aufheben, damit bei einem Versionswechsel auch das dazugehörige Schema wiederhergestellt werden kann.

Beim Update auf 2.7.1 das vorhandene Datenvolume weiterverwenden und das Spiel in offenen Tabs neu laden. Der Server liest die bestätigten Zeiten aller bisherigen Physikstände aus derselben SQLite-Datenbank. Einträge und Gastzuordnungen bleiben erhalten. Pro Streckenlayout erscheint jeder Gast mit seiner schnellsten regulären Zeit. Frühere Fahrten mit Fahrzeugkontakt bleiben samt Replays in SQLite archiviert. Sie sind nur in der Moderation abrufbar und lassen sich dort entfernen. Von 2.6.1 aus ergänzt der erste Start auch die Replay-Tabelle aus Schema 3. Für bisherige Bestzeiten genügt der gespeicherte Zeitwert.

Über die Spiel-Domain sind Gastname, Platz, Bestzeit sowie verfügbare Zwischenzeiten und Fahrspuren öffentlich abrufbar. Die Gastkennung bleibt privat. Beim Löschen der Browserdaten bleibt der öffentliche Eintrag bestehen, während der Browser künftig als neuer Gast fährt. Namen können mehrfach vorkommen. Das bestehende SQLite-Backup sichert auch die aufgezeichneten Bestfahrten.

Caddy leitet `/api/leaderboard`, `/api/leaderboard/query`, `/api/leaderboard/replay/<id>` und `/ws` auf denselben Node-Prozess. Ein zusätzlicher eigener Proxy muss JSON-Anfragen bis 2,5 MiB durchlassen, damit längere Solofahrten geprüft werden können. Pro Prozess prüfen höchstens zwei Worker gleichzeitig eine Fahrt, bis zu zwölf weitere warten. Eine Prüfung ist auf 45 Sekunden begrenzt. Die Kapazität für mehrere Räume bei gleichzeitig vielen Soloprüfungen wurde nicht vermessen.

## Entwicklung und Betrieb ohne Docker

Voraussetzung ist Node.js 26 oder Node.js 24 ab 24.13, einschliesslich `node:sqlite`. Die lokale Entwicklung startet Vite und den Spielserver gemeinsam. Im LAN lässt sich die von Vite ausgegebene Netzwerkadresse auf einem zweiten Rechner öffnen. Vite leitet `/ws`, `/api` und den Healthcheck an den Entwicklungsserver auf Port 3001 weiter.

```bash
npm ci
npm run dev
```

Nach Quelltextänderungen die Produktionsartefakte neu erzeugen. Tests mit Netzwerkzugriff auf das lokale Loopback-Interface ausführen.

```bash
npm test
npm run build
```

Das ausgelieferte Archiv enthält den fertigen Client und einen Server-Build mit seiner WebSocket-Laufzeitbibliothek unter `build/vendor/ws`. Der direkte Start braucht Node und die Dateien aus dem Archiv. Die Datei `.env` wird in diesem Beispiel durch Nodes `--env-file` geladen.

```bash
cp .env.example .env
node --env-file=.env build/server/index.js
```

Der Rechner erreicht das Spiel unter `http://127.0.0.1:3000/`. Für dauerhaften Betrieb ohne Container das Projekt etwa in `/srv/build-race` ablegen. Einen lokalen Dienstnutzer `buildrace` mit Leserechten am Projekt und Schreibrechten am Datenverzeichnis einrichten. Die folgende systemd-Unit in `/etc/systemd/system/build-race.service` speichern und den Node-Pfad an `command -v node` anpassen.

```ini
[Unit]
Description=Build & Race
After=network.target

[Service]
WorkingDirectory=/srv/build-race
User=buildrace
ExecStart=/usr/bin/node --env-file=/srv/build-race/.env /srv/build-race/build/server/index.js
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

`sudo systemctl daemon-reload` und `sudo systemctl enable --now build-race` aktivieren den Dienst. Mit `journalctl -u build-race -f` folgen die Logs. Für HTTPS Caddy als Systemdienst installieren. Im gelieferten Caddyfile für diesen Betrieb den Platzhalter `{$DOMAIN:localhost}` durch die öffentliche Domain ersetzen. Der Standard-Upstream ist bereits `127.0.0.1:3000`. Den Inhalt als Site in die lokale Caddy-Konfiguration übernehmen, `caddy validate --config /etc/caddy/Caddyfile` ausführen und den Caddy-Dienst neu laden.

## Kapazität und Messung

Der [Kurztest mit Caddy](TESTING.md#last-hinter-caddy) erreichte drei gleichzeitige Räume mit je acht Fahrern auf Loopback. Für einen neuen Host zunächst mit einem Raum messen und dann kontrolliert erhöhen. Der Standard `MAX_ROOMS=32` begrenzt die Raumerstellung. Die nachhaltige Kapazität hängt von Strecken, Hardware und Last ab.

Als **Schätzung** für einen privaten Raum mit bis zu acht Spielern sind 1 vCPU, 512 MiB RAM, 1 GiB freier Plattenspeicher zusätzlich zu OS und Docker sowie etwa 5 Mbit/s verfügbarer Upload ein Startpunkt. Für mehrere gleichzeitige Räume müssen Bandbreite, Snapshotkosten, Physik- und Speicherbedarf unter realer Last erneut gemessen werden. `MAX_ROOMS=32` ist eine Schutzgrenze und keine zugesicherte Kapazität.

**Messung mit Version 2.6.** Bei acht automatisierten WebSocket-Fahrern und 20 Zustandsupdates/s betrug die ausgehende Nutzlast für den Raum rund 227 kB/s. Server und Prüffahrer verbrauchten im gemeinsamen Node-Prozess auf einem geteilten Xeon Platinum 8573C etwa 5,4 bis 6,3 % eines Kerns. Am Laufende waren 76 bis 86 MiB RSS belegt. Die Host-Schätzung oben umfasst zusätzlich Reserven für Betriebssystem, TLS und die Prüfung von Solo-Zeiten. [Läufe auf Palm Sprint und Summit Run](TESTING.md)

**Frühere Messung mit Version 2.3 auf Summit Run.** Acht automatisierte WebSocket-Fahrer fuhren die vollständige 2.411-m-Strecke mit 60 Physikschritten/s und 20 Zustandsupdates/s. Sie erreichten das Ziel in 118,654 bis 119,053 Sekunden. Der 122,23 Sekunden lange Lauf auf einem geteilten Linux-x86_64-System mit Node 24.22.1 erfasste 26.061.684 Byte ausgehende und 2.695.596 Byte eingehende WebSocket-Nutzdaten. Das entspricht rund 213 kB/s Upload und 22 kB/s Download für den ganzen Raum. Server und acht Testclients verbrauchten zusammen 5,76 CPU-Sekunden. Am Messpunkt belegte der Node-Prozess 64,4 MiB RSS. Die mittlere Schrittzeit betrug 0,30 ms, der Spitzenwert 27,44 ms. Alle geplanten Simulationsschritte wurden ausgeführt.

Nach dem Setup mit npm misst `node scripts/course-network-acceptance.js caldera-rift` den aktuellen Serienkurs. Der Lauf öffnet einen privaten Server auf Loopback und fährt mit normalen Netzwerk-Eingaben, aktivierter Checkpointprüfung und acht getrennten Teilnehmerplätzen. TLS- und Protokolloverhead, WAN-Latenz und Dauerlast über viele parallele Räume brauchen eigene Messungen.

Nur über eine direkte Loopback-Verbindung im Spielcontainer liefert `/metrics` kumulative Nutzdaten, CPU-Zeit, RSS, Schrittzahl, mittlere und maximale Schrittdauer und ausgelassene Ticks. Der Proxy hält diese Route intern. Für Intervallmessungen zwei aufeinanderfolgende Stichproben verwenden. Die Differenz von `txBytes` geteilt durch die Messdauer ergibt den ausgehenden Nutzdatendurchsatz in Byte/s.

## Hosting nach der Installation prüfen

Das Skript erstellt für den Betreiber eine neue private Testpartie mit zwei automatischen Fahrern, wählt eine eigene kurze Strecke, fährt nach dem Countdown bis ins Ziel und schreibt den neuen Gastschlüssel in eine lokale Testdatei. Die Datei muss neu sein. Der zweite Aufruf meldet sich mit derselben Gastkennung an und prüft die persistente Zuordnung. Einen eigenen Testserver verwenden oder einen Neustart mit den aktiven Spielern abstimmen. Node 24 wird hierfür auf dem prüfenden Rechner benötigt.

```bash
node scripts/check-deployment.mjs race https://rennen.example.org /tmp/build-race-hosting-test.json
docker compose restart game
docker compose ps
node scripts/check-deployment.mjs restore https://rennen.example.org /tmp/build-race-hosting-test.json
```

Bei `DOMAIN=localhost` die oben exportierte öffentliche Test-CA über `NODE_EXTRA_CA_CERTS=/pfad/caddy-test-root.crt` für den jeweiligen Node-Aufruf verwenden. Beim zweiten Aufruf muss der Healthcheck bereits grün sein.

## Referenzen

Die Caddy-Konfiguration, Bedingungen für die Ausstellung von Zertifikaten, Compose-Startbedingungen und SQLite-API wurden mit der offiziellen Dokumentation abgeglichen.

- [Caddy reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)
- [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)
- [Docker Compose Services](https://docs.docker.com/reference/compose-file/services/)
- [Node 24 SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)
