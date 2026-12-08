import { MAIN_ROOM, roomPath } from '@playground/shared';
import { create } from 'zustand';
import { PUBLIC_URL } from '../../lib/config';

/**
 * Which room the address bar points at: `/` is the main courtyard, `/r/<id>` a room.
 * A shared link carries the invite code in the hash (`#k=…`), which never reaches servers
 * or Referer headers; it is used once and then removed from the address bar.
 */

interface Route {
  room: string;
  invite: string | null;
}

function parse(): Route {
  const match = window.location.pathname.match(/^\/r\/([^/]+)\/?$/);
  const room = match?.[1] ? decodeURIComponent(match[1]).toLowerCase() : MAIN_ROOM;
  const invite = new URLSearchParams(window.location.hash.slice(1)).get('k');
  return { room, invite: room === MAIN_ROOM ? null : invite };
}

export const useRoute = create<Route>(parse);

window.addEventListener('popstate', () => useRoute.setState(parse()));

/** Go to a room (adds a history entry, so Back returns to the previous room). */
export function navigate(room: string) {
  const path = roomPath(room);
  if (window.location.pathname !== path || window.location.hash) {
    window.history.pushState(null, '', path);
  }
  useRoute.setState({ room, invite: null });
}

/** Drops the invite code from the address bar once it has been used. */
export function forgetInvite() {
  const { room } = useRoute.getState();
  window.history.replaceState(null, '', roomPath(room));
  useRoute.setState({ invite: null });
}

/** The link to share: whoever opens it enters without the password. */
export const inviteLink = (room: string, invite: string) =>
  `${PUBLIC_URL}${roomPath(room, invite)}`;

/** Opens an app link (`/r/<id>#k=…`, from a deep link or a notification) as if typed. */
export function openPath(path: string) {
  window.history.pushState(null, '', path);
  useRoute.setState(parse());
}
