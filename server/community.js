import { PUBLICATION_VERSION } from '../shared/publication.js';
import { LIMITS, validateTrack } from '../shared/tiles.js';
import { COURSES } from '../shared/courses.js';
import { validDriverName } from '../shared/rules.js';
import { layoutId } from './ranked-layout.js';
import { bearerKey, jsonEndpoint, problem, readJson } from './json-api.js';

const collection = '/api/community/tracks';

export function roomTrack(store, choice, limits, owner) {
  if (choice.communityId === undefined) {
    if (choice.track === undefined) return;
    const valid = validateTrack(choice.track, limits);
    if (!valid.ok) throw problem(400, valid.error);
    return store.publicTrack(layoutId(choice.track), choice.track, owner);
  }
  if (!Number.isSafeInteger(choice.communityId) || choice.settings?.mapId !== 'custom' || choice.track !== undefined)
    throw problem(400, 'Ungültige Community-Auswahl.');
  const entry = store.communityTrack(choice.communityId, null);
  if (!entry) throw problem(404, 'Community-Strecke nicht gefunden.');
  return entry.track;
}

export function suggestCourse(store, room, playerId, key) {
  if (!room.listed || room.game.phase !== 'lobby')
    return { ok: false, error: 'Streckenwünsche sind in offenen öffentlichen Lobbys möglich.' };
  const player = room.game.players.find(p => p.id === playerId);
  if (key === '') {
    delete player.suggestion;
    return { ok: true };
  }
  const id = typeof key === 'string' && /^community-([1-9]\d{0,14})$/.exec(key);
  const name = id ? store.communityName(Number(id[1])) : COURSES.find(course => course.id === key)?.name;
  if (!name) return { ok: false, error: 'Strecke nicht gefunden.' };
  player.suggestion = { key, name };
  return { ok: true };
}

export function createCommunity(store, limits, listRooms, moderate, onPublish) {
  // Every publication must also fit a standard solo game on another device.
  const publishLimits = {
    maxTiles: Math.min(limits.maxTiles, LIMITS.maxTiles),
    maxMoving: Math.min(limits.maxMoving, LIMITS.maxMoving),
  };
  return jsonEndpoint('Community', req => req.method === 'POST', async (req, url) => {
    if (['/api/community/reports', '/api/community/erasure', '/api/community/moderation'].includes(url.pathname))
      return moderate(req, url);
    const key = bearerKey(req);
    if (url.pathname === '/api/community/guest' && req.method === 'POST') {
      const body = await readJson(req, 128);
      if (body?.publication !== PUBLICATION_VERSION) throw problem(403, 'Freigabe erforderlich.');
      return { guestKey: store.identify(key).key };
    }
    if (url.pathname === '/api/community/rooms' && req.method === 'GET')
      return { rooms: listRooms() };
    if (url.pathname === collection) {
      if (req.method === 'GET') {
        const offset = Number(url.searchParams.get('offset') ?? 0);
        if (!Number.isSafeInteger(offset) || offset < 0) throw problem(400, 'Ungültige Katalogseite.');
        return store.communityPage(offset, store.ownerOf(key));
      }
      if (req.method === 'POST') {
        const body = await readJson(req, 512 * 1024);
        const valid = validateTrack(body?.track, publishLimits);
        if (!valid.ok) throw problem(400, valid.error);
        const author = body.author;
        if (!validDriverName(author))
          throw problem(400, 'Bitte einen Fahrernamen mit bis zu 24 Zeichen angeben.');
        if (body.publication !== PUBLICATION_VERSION) throw problem(403, 'Freigabe erforderlich.');
        const guest = store.identify(key);
        const layout = layoutId(body.track);
        const entry = store.publishTrack(guest.owner, layout, author.trim(), body.track);
        onPublish({ ...entry, layout, owner: guest.owner });
        return { ...entry, guestKey: guest.key };
      }
    } else if (url.pathname !== '/api/community/rooms') {
      const match = /^\/api\/community\/tracks\/([1-9]\d{0,15})(\/vote)?$/.exec(url.pathname);
      if (!match) throw problem(404, 'Community-Strecke nicht gefunden.');
      const id = Number(match[1]);
      if (!match[2] && req.method === 'GET') {
        const entry = store.communityTrack(id, store.ownerOf(key));
        if (!entry) throw problem(404, 'Community-Strecke nicht gefunden.');
        return entry;
      }
      if (match[2] && req.method === 'POST') {
        const { vote } = await readJson(req, 1024) ?? {};
        if (![1, 0, -1].includes(vote)) throw problem(400, 'Unbekannte Bewertung.');
        if (!store.communityName(id)) throw problem(404, 'Community-Strecke nicht gefunden.');
        const guest = store.identify(key);
        return { ...store.vote(id, guest.owner, vote), guestKey: guest.key };
      }
    }
    throw problem(405, 'HTTP-Methode nicht unterstützt.');
  }, store.ownerOf);
}
