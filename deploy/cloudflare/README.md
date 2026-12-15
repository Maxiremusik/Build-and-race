# Öffentliche Spieladresse

[playbuildandrace.com](https://playbuildandrace.com/) ist die Hauptadresse. Browser öffnen
den Multiplayer auf `wss://playbuildandrace.com/ws`. Spiel und Datenbank bleiben auf dem
bestehenden Server. Browserdaten wie Gastschlüssel und lokale Strecken sind an die
jeweilige Adresse gebunden und wechseln bei einer Weiterleitung nicht mit.

## Aktuelle Konfiguration

- Der A-Eintrag der Hauptdomain zeigt mit aktivem Cloudflare-Proxy auf denselben Server
  wie `race.maxiremusik.dev`. Der CNAME für `www` zeigt mit Proxy auf die Hauptdomain.
  HTTPS und WebSockets sind aktiviert.
- Cloudflare leitet `www.playbuildandrace.com` und `race.maxiremusik.dev` per 301 auf
  `https://playbuildandrace.com` um. Beide Regeln verwenden
  `concat("https://playbuildandrace.com", http.request.uri.path)` und behalten die
  Queryparameter bei. So bleiben Einladungslinks mit `?room=…` gültig.
- Bis der Server den neuen TLS-Namen akzeptiert, bedient der Worker
  `build-and-race-domain` die Route `playbuildandrace.com/*` mit
  [game-proxy.js](game-proxy.js) als ES-Modul. Er verbindet sich über HTTPS mit
  `race.maxiremusik.dev`. Der alte DNS-Eintrag und das dortige Zertifikat müssen
  währenddessen erhalten bleiben. Die genauere Route
  `playbuildandrace.com/.well-known/acme-challenge/*` hat keinen Worker.
- Die Regel für die alte Adresse lässt Zertifikatsprüfungen und markierte Anfragen
  des Workers durch. Der Header verhindert eine Schleife und hat keine
  Berechtigungsfunktion. Der genaue Filter lautet

```text
(http.host eq "race.maxiremusik.dev" and not any(http.request.headers["x-build-and-race-proxy"][*] eq "playbuildandrace.com") and not starts_with(http.request.uri.path, "/.well-known/acme-challenge/"))
```

## Auf direkte Verbindung zum Server umstellen

1. Am bestehenden Reverse Proxy zusätzlich `playbuildandrace.com` mit eigenem
   TLS-Zertifikat für dasselbe Spiel einrichten. Die bisherige Domain vorerst
   behalten. Den Host-Header und den WebSocket-Upgrade für `/ws` weiterreichen.
   Bei der unveränderten Compose-Konfiguration dieses Projekts in der vorhandenen
   `.env` beide Namen setzen und nur Caddy neu erstellen. Bei einem separaten
   Proxy dort den neuen Host ergänzen.

   ```dotenv
   DOMAIN="race.maxiremusik.dev, playbuildandrace.com"
   ```

   ```sh
   docker compose config --quiet
   docker compose up -d --no-deps caddy
   docker compose logs --tail=50 caddy
   ```

2. Bei lokal auf Port 443 gebundenem Proxy direkt auf dem Server prüfen, ob das
   öffentliche Zertifikat und die Antwort des Spielservers stimmen. Die Antwort
   von `/health` muss `{"ok":true}` sein.

   ```sh
   curl --fail --resolve playbuildandrace.com:443:127.0.0.1 https://playbuildandrace.com/health
   ```

3. Nach erfolgreicher Prüfung den SSL-Modus der neuen Zone auf **Full (strict)**
   setzen, die Worker-Route der Hauptdomain entfernen und die unten stehenden
   Prüfungen durchführen. Bei Fehlern die Worker-Route wieder aktivieren.
4. Nach erfolgreicher Umstellung die leere ACME-Route und den Worker entfernen.
   In der alten Zone den Filter auf `(http.host eq "race.maxiremusik.dev")`
   vereinfachen. Den proxied DNS-Eintrag für die Weiterleitung behalten.

## Prüfung nach Änderungen

```sh
curl --fail https://playbuildandrace.com/health
curl -I 'https://race.maxiremusik.dev/?room=TEST42'
curl -I 'https://www.playbuildandrace.com/?room=TEST42'
node --test tests/game-proxy.test.js
```

Beide Weiterleitungen müssen `https://playbuildandrace.com/?room=TEST42` als Ziel
liefern. Im Browser den Spielstart prüfen und bei einer Multiplayer-Verbindung
den erfolgreichen WebSocket-Handshake auf `/ws` kontrollieren.
