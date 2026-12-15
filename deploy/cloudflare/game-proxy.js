// Temporary route on playbuildandrace.com/* until the server accepts its TLS name.
const publicOrigin = 'https://playbuildandrace.com';
const serverOrigin = 'https://race.maxiremusik.dev';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.origin !== publicOrigin) return new Response(null, { status: 404 });

    // A WebSocket must pass the same origin check as on the game server.
    const origin = request.headers.get('Origin');
    if (request.headers.has('Upgrade') && origin !== null && origin !== publicOrigin) {
      return new Response(null, { status: 403 });
    }

    url.hostname = new URL(serverOrigin).hostname;
    const upstream = new Request(url, request);
    upstream.headers.delete('Host');
    if (origin === publicOrigin) upstream.headers.set('Origin', serverOrigin);
    // Routing marker for the old host's redirect rule, never an access credential.
    upstream.headers.set('X-Build-And-Race-Proxy', 'playbuildandrace.com');
    const response = await fetch(upstream, { redirect: 'manual' });
    // Do not send players into a redirect loop if the Cloudflare rule changes.
    if (response.status >= 300 && response.status < 400 && response.headers.has('Location')) {
      const target = new URL(response.headers.get('Location'), url);
      if (target.origin === publicOrigin && target.pathname === url.pathname && target.search === url.search) {
        return new Response('Game server redirect loop', {
          status: 502,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
    }
    // Preserve the streaming response and any WebSocket upgrade unchanged.
    return response;
  },
};
