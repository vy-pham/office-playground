import { type FocusView, isFocusSeat } from '@playground/shared';
import { useEffect, useRef } from 'react';
import { useSession } from '../../stores/session';
import { useWorldUi } from './input';
import { usePresence } from './presence';
import { saveStatus } from './StatusPanel';
import { playSound } from './sound';

/** "mm:ss" left until `endsAt`. */
export function clockLeft(endsAt: number, now = Date.now()) {
  const s = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const minutesLeft = (v: FocusView) =>
  v.endsAt ? Math.max(1, Math.ceil((v.endsAt - Date.now()) / 60_000)) : null;

/**
 * Sitting at the focus table puts you on its clock: "focus" during focus, "break" during the
 * break (each with the time left), a chime when it moves on. Getting up goes back to
 * "working" if the table set your status.
 */
export function useFocusSync() {
  const focus = usePresence((s) => s.focus);
  const atTable = useWorldUi((s) => s.seated && isFocusSeat(s.focus?.id));
  const setByTable = useRef(false);
  const lastPhase = useRef<string | null>(null);

  useEffect(() => {
    const kind = useSession.getState().user?.status.kind;
    if (!atTable || !focus || focus.phase === 'idle') {
      if (!atTable && setByTable.current) {
        setByTable.current = false;
        if (kind === 'focus' || kind === 'break') void saveStatus('working', null, null);
      }
      lastPhase.current = null;
      return;
    }
    const phase = `${focus.phase}:${focus.round}`;
    if (lastPhase.current === phase) return;
    if (lastPhase.current !== null) playSound('chime');
    lastPhase.current = phase;
    setByTable.current = true;
    void saveStatus(focus.phase, null, minutesLeft(focus));
  }, [atTable, focus]);
}
