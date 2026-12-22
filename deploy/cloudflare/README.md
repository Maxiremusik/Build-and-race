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

Die [vom Spielserver gesetzten Sicherheitsheader](../../DEPLOYMENT.md#website-prüfen) unverändert ausliefern. HTML muss bei jedem Aufruf revalidiert werden.

`/impressum` und `/datenschutz` müssen auch mit deaktiviertem JavaScript die Kontaktangaben ausliefern. Für ihre HTML-Antworten `Cache-Control: no-store, no-transform` erhalten. [Cloudflare dokumentiert](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/), dass dies die Umschreibung von E-Mail-Adressen für die Antwort verhindert. Nach der Bereitstellung beide Sprachen und Varianten mit Schrägstrich prüfen. Bei weiterhin verschleiertem Kontakt die Transformation für diese Routen ausnehmen.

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
node scripts/check-site.mjs https://playbuildandrace.com
curl --fail https://playbuildandrace.com/health
curl -I 'https://race.maxiremusik.dev/?room=TEST42'
curl -I 'https://www.playbuildandrace.com/health?room=TEST42'
```

Die erste Prüfung aus dem Release-Verzeichnis ausführen und den Einbettungsschutz kontrollieren. Der Healthcheck muss `{"ok":true}` liefern. Die beiden Weiterleitungen müssen
Status 301 liefern und die Pfade `/` bzw. `/health` sowie `?room=TEST42` auf
`https://playbuildandrace.com` beibehalten. Im Browser den Spielstart und den
WebSocket-Handshake auf `/ws` prüfen.

Wenn der Reverse Proxy auf dem Server lokal an Port 443 lauscht und ein öffentlich
vertrauenswürdiges Zertifikat verwendet, lässt sich dort die TLS-Verbindung ohne
Cloudflare testen.

```sh
curl --fail --resolve playbuildandrace.com:443:127.0.0.1 https://playbuildandrace.com/health
```
