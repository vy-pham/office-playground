import { type DeskDecor, type DesksResponse, type DeskView, deskOfSeat } from '@playground/shared';
import { useEffect } from 'react';
import { create } from 'zustand';
import { api, useSession } from '../../stores/session';
import { player, useWorldUi } from './input';
import { usePresence } from './presence';
import { saveStatus } from './StatusPanel';

/** The desks taken in the current room's office, and whether the desk panel is open. */
export const useDesks = create<{
  room: string | null;
  /** By desk id; free desks are missing. */
  desks: Record<string, DeskView>;
  /** The desk whose panel is open. */
  open: string | null;
  busy: boolean;
  error: unknown;
}>(() => ({ room: null, desks: {}, open: null, busy: false, error: null }));

const store = (room: string, res: DesksResponse) =>
  useDesks.setState({
    room,
    desks: Object.fromEntries(res.desks.map((d) => [d.id, d])),
    error: null,
  });

let loading = 0;
export async function loadDesks(room: string) {
  const n = ++loading;
  try {
    const res = await api.request<DesksResponse>(`/rooms/${room}/desks`);
    if (n === loading) store(room, res);
  } catch (error) {
    if (n === loading) useDesks.setState({ room, desks: {}, error });
  }
}

export const openDesk = (desk: string) => useDesks.setState({ open: desk, error: null });
export const closeDesk = () => useDesks.setState({ open: null });

/** Runs a desk request, keeping the panel's busy flag and error. */
async function run(room: string, path: string, method: 'PUT' | 'DELETE', body?: unknown) {
  useDesks.setState({ busy: true, error: null });
  try {
    store(room, await api.request<DesksResponse>(`/rooms/${room}/desks/${path}`, method, body));
  } catch (error) {
    useDesks.setState({ error });
  } finally {
    useDesks.setState({ busy: false });
  }
}

export const claimDesk = (room: string, desk: string) => run(room, desk, 'PUT');
export const releaseDesk = (room: string, desk: string) => run(room, desk, 'DELETE');
export const setDeskDecor = (room: string, desk: string, decor: DeskDecor[]) =>
  run(room, `${desk}/decor`, 'PUT', { decor });

/** The desk the local player owns in this room, if any. */
export const myDesk = (): DeskView | undefined => {
  const me = useSession.getState().user?.id;
  return Object.values(useDesks.getState().desks).find((d) => d.ownerId === me);
};

/**
 * Keeps the office's desks loaded while you are in it (and again whenever they change),
 * and sitting down at your own desk puts you back to "working" after a break or a meeting.
 */
export function useDesksSync(room: string) {
  const area = usePresence((s) => s.area);
  const version = usePresence((s) => s.desksVersion);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the desks change
  useEffect(() => {
    if (area === 'office') void loadDesks(room);
    else closeDesk();
  }, [room, area, version]);

  const seat = useWorldUi((s) => (s.seated ? s.focus?.id : null));
  useEffect(() => {
    const desk = deskOfSeat(seat ?? player.seat);
    if (!desk) {
      closeDesk();
      return;
    }
    const user = useSession.getState().user;
    const mine = useDesks.getState().desks[desk]?.ownerId === user?.id;
    const kind = user?.status.kind;
    if (mine && (kind === 'break' || kind === 'meeting')) void saveStatus('working', null, null);
  }, [seat]);
}
