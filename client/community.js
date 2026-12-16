import { errorText, tr } from './i18n.js';
import { guestRequest, publicRequest } from './guest-api.js';
import { PUBLICATION_VERSION } from '../shared/publication.js';
import { requirePublication } from './publication.js';
import { driver } from './driver.js';
import { icon } from './icons';

const path = 'community/tracks';
const write = (url, body, signal) => guestRequest(url, body, signal, true);
export const fetchPublicRooms = signal => publicRequest('community/rooms', signal);
export function invalidateCommunity() { firstPage = null; }
let firstPage;

export async function communityEntry(id, signal) {
  const { track, ...community } = await guestRequest(path + '/' + encodeURIComponent(id), undefined, signal);
  return { track, community };
}

export async function publishTrack(track, author, signal) {
  if (await requirePublication(author) !== driver) throw Error('Fahrerprofil gewechselt.');
  const { guestKey, ...publication } = await write(path, { track, author, publication: PUBLICATION_VERSION }, signal);
  firstPage = null;
  return publication;
}

async function rateTrack(id, vote, signal) {
  const result = await write(path + '/' + encodeURIComponent(id) + '/vote', { vote }, signal);
  firstPage = null;
  return result;
}

// Load only catalogue summaries. Fetch geometry when a driver actually selects a track.
export function mountCommunityPages(controls, append, forSelect = false, signal) {
  let offset = 0;
  const seen = new Set();
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'linkbtn';
  controls.replaceChildren(status, more);
  async function load() {
    more.hidden = true;
    status.textContent = tr('Community-Strecken werden geladen …');
    let request;
    try {
      // Only share simultaneous requests within the same profile. A completed
      // page can be stale after a review, a rename or a change of credentials.
      if (offset === 0 && firstPage?.owner === driver && firstPage.signal === signal)
        request = firstPage.request;
      if (!request) {
        request = guestRequest(path + '?offset=' + offset, undefined, signal);
        if (offset === 0) firstPage = { owner: driver, request, signal };
      }
      const page = await request;
      if (request === firstPage?.request) firstPage = null;
      if (!status.isConnected || signal?.aborted) return;
      const fresh = page.tracks.filter(item => !seen.has(item.id));
      fresh.forEach(item => seen.add(item.id));
      append(fresh, page.nextOffset !== null);
      status.textContent = seen.size || forSelect ? '' : tr('Noch keine veröffentlichten Strecken.');
      offset = page.nextOffset;
      more.textContent = tr('Weitere Community-Strecken laden');
      more.hidden = offset === null;
    } catch {
      if (request === firstPage?.request) firstPage = null;
      if (!status.isConnected || signal?.aborted) return;
      status.textContent = tr('Community-Strecken sind gerade nicht erreichbar.');
      more.textContent = tr('Erneut laden');
      more.hidden = false;
    }
  }
  more.onclick = load;
  void load();
}

export function mountCommunitySelect(select, controls, signal) {
  const group = select.querySelector('[data-community-options]');
  mountCommunityPages(controls, items => {
    const selected = select.value;
    for (const item of items) {
      if (item.hidden) continue;
      const value = 'community-' + item.id;
      const label = item.name + ' · ' + item.likes + (item.likes === 1 ? ' Like' : ' Likes');
      const existing = [...group.children].find(option => option.value === value);
      const option = existing || new Option(label, value);
      option.textContent = label;
      group.append(option);
    }
    select.value = selected;
  }, true, signal);
}

export function mountRating(group, publication, onChange, signal) {
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const votes = [[1, 'like', tr('Gefällt mir')], [-1, 'dislike', tr('Gefällt mir nicht')]];
  const buttons = votes.map(([value, glyph, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.dataset.act = glyph;
    function render() {
      const count = value === 1 ? publication.likes : publication.dislikes;
      button.innerHTML = icon(glyph, 16) + count;
      button.title = label + ' (' + count + ')';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(publication.vote === value));
    }
    button.onclick = async () => {
      buttons.forEach(item => item.button.disabled = true);
      status.textContent = '';
      try {
        const { likes, dislikes, vote } = await rateTrack(publication.id, publication.vote === value ? 0 : value, signal);
        Object.assign(publication, { likes, dislikes, vote });
        buttons.forEach(item => item.render());
        onChange?.();
      } catch (error) { status.textContent = errorText(error.message); }
      finally { buttons.forEach(item => item.button.disabled = false); }
    };
    render();
    group.append(button);
    return { button, render };
  });
  group.after(status);
}
