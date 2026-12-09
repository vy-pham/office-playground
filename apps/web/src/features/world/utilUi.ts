import type { NoteView } from '@playground/shared';
import { create } from 'zustand';
import { api } from '../../stores/session';

/** Which utility panel is open (notice board, everyone's time, shortcuts), and the map. */
export type UtilPanel = 'notes' | 'clock' | 'help';

export const useUtilUi = create<{ panel: UtilPanel | null; map: boolean; game: string | null }>(
  () => ({
    panel: null,
    map: false,
    game: null,
  }),
);

/** The game table whose board is open (play yard). */
export const openGame = (table: string) => useUtilUi.setState({ game: table, panel: null });
export const closeGame = () => useUtilUi.setState({ game: null });

export const openUtil = (panel: UtilPanel) => useUtilUi.setState({ panel });
export const toggleUtil = (panel: UtilPanel) =>
  useUtilUi.setState((s) => ({ panel: s.panel === panel ? null : panel }));
export const closeUtil = () => useUtilUi.setState({ panel: null });
export const toggleMap = () => useUtilUi.setState((s) => ({ map: !s.map }));

/** The current room's notice board (the 3D board and the panel both show it). */
export const useNotes = create<{ room: string | null; notes: NoteView[]; error: unknown }>(() => ({
  room: null,
  notes: [],
  error: null,
}));

let loading = 0;
/** Fetches the room's notes (again). */
export async function loadNotes(room: string) {
  const n = ++loading;
  try {
    const res = await api.request<{ notes: NoteView[] }>(`/rooms/${room}/notes`);
    if (n === loading) useNotes.setState({ room, notes: res.notes, error: null });
  } catch (error) {
    if (n === loading) useNotes.setState({ room, notes: [], error });
  }
}

/** Is the keyboard busy typing somewhere? Then single-key shortcuts stay quiet. */
export const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable)
  );
};
