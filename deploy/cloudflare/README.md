# Öffentliche Spieladresse

[playbuildandrace.com](https://playbuildandrace.com/) ist die Hauptadresse. Browser öffnen
den Multiplayer auf `wss://playbuildandrace.com/ws`. Spiel und Datenbank bleiben auf dem
bestehenden Server. Browserdaten wie Gastschlüssel und lokale Strecken sind an die
jeweilige Adresse gebunden und wechseln bei einer Weiterleitung nicht mit.

## Cloudflare und Spielserver

Der A-Eintrag für `playbuildandrace.com` zeigt über den Cloudflare-Proxy auf den
Spielserver. Cloudflare verbindet sich direkt per HTTPS mit ihm und prüft sein
Zertifikat mit **Full (strict)**. Der Server bedient den Hostnamen
`playbuildandrace.com` und leitet den ursprünglichen Host und das WebSocket-Upgrade
für `/ws` an das Spiel weiter. Für diese Verbindung ist kein Worker erforderlich.

Für `/crazygames` und `/crazygames/` die [vom Spielserver gesetzte CSP](../../DEPLOYMENT.md#einbettung-unter-crazygames) bis zur öffentlichen Antwort durchreichen. Zusätzliche Header-Regeln für `X-Frame-Options` und `frame-ancestors` auf diesen beiden Pfaden ausschliessen. Die Hauptseite behält ihren Einbettungsschutz. Die HTML-Einstiege müssen revalidiert werden. Für die Portalroute keine zusätzlichen Skripte am Proxy einschleusen.

## Weiterleitungen

Für beide Adressen muss der Cloudflare-Proxy aktiviert bleiben. `www` hat einen
CNAME auf die Hauptdomain. `race.maxiremusik.dev` behält seinen A-Eintrag.
In der jeweiligen Zone führt eine Weiterleitungsregel mit Status 301 zu
`concat("https://playbuildandrace.com", http.request.uri.path)`. Die Option
**Preserve query string** hält Raumcodes und andere Parameter im Link.

| Zone | Filter |
| --- | --- |
| `playbuildandrace.com` | `(http.host eq "www.playbuildandrace.com")` |
| `maxiremusik.dev` | `(http.host eq "race.maxiremusik.dev" and not starts_with(http.request.uri.path, "/.well-known/acme-challenge/"))` |

Die Ausnahme für den alten Host lässt HTTP-01-Prüfungen zur Zertifikatserneuerung
durch. Die Weiterleitung benötigt keine speziellen Request-Header.

## Prüfung nach Änderungen

```sh
node --env-file=.env scripts/check-portal.mjs https://playbuildandrace.com
curl --fail https://playbuildandrace.com/health
curl -I 'https://race.maxiremusik.dev/?room=TEST42'
curl -I 'https://www.playbuildandrace.com/health?room=TEST42'
```

Die erste Prüfung mit der Konfiguration des Releases ausführen und die ausgegebenen Ursprünge abgleichen. Der Healthcheck muss `{"ok":true}` liefern. Die beiden Weiterleitungen müssen
Status 301 liefern und die Pfade `/` bzw. `/health` sowie `?room=TEST42` auf
`https://playbuildandrace.com` beibehalten. Im Browser den Spielstart und den
WebSocket-Handshake auf `/ws` prüfen.

Wenn der Reverse Proxy auf dem Server lokal an Port 443 lauscht und ein öffentlich
vertrauenswürdiges Zertifikat verwendet, lässt sich dort die TLS-Verbindung ohne
Cloudflare testen.

```sh
curl --fail --resolve playbuildandrace.com:443:127.0.0.1 https://playbuildandrace.com/health
```
