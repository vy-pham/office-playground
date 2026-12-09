import { isMeetingSeat } from '@playground/shared';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import { useSession } from '../../stores/session';
import { useWorldUi } from './input';
import { usePresence } from './presence';
import { saveStatus } from './StatusPanel';
import { stopSharing, useVoice } from './voice';

/** The big view of the shared screen. */
export const useMeetingUi = create<{ big: boolean }>(() => ({ big: false }));
export const toggleBigScreen = () => useMeetingUi.setState((s) => ({ big: !s.big }));

/**
 * Sitting at the meeting table: status "in a meeting" (back to "working" on getting up, if
 * the table set it), and sharing stops when you get up.
 */
export function useMeetingSync() {
  const atTable = useWorldUi((s) => s.seated && isMeetingSeat(s.focus?.id));
  const setByTable = useRef(false);
  useEffect(() => {
    const kind = useSession.getState().user?.status.kind;
    if (atTable) {
      if (kind !== 'meeting') {
        setByTable.current = true;
        void saveStatus('meeting', null, null);
      }
      return;
    }
    if (useVoice.getState().sharing) void stopSharing();
    if (setByTable.current) {
      setByTable.current = false;
      if (kind === 'meeting') void saveStatus('working', null, null);
    }
  }, [atTable]);

  // Nothing shared any more: close the big view.
  const screen = useVoice((s) => s.screen);
  useEffect(() => {
    if (!screen) useMeetingUi.setState({ big: false });
  }, [screen]);
}

/** In the office while a screen is shared: who shares, and a button to watch it big. */
export function ScreenBanner() {
  const t = useT();
  const screen = useVoice((s) => s.screen);
  const sharing = useVoice((s) => s.sharing);
  const area = usePresence((s) => s.area);
  const name = usePresence((s) => (screen ? s.players[screen.id]?.name : undefined));
  const big = useMeetingUi((s) => s.big);
  if (!screen || area !== 'office') return null;
  return (
    <Glass className="pointer-events-auto flex animate-rise items-center gap-2 rounded-full p-1.5 pl-4 text-sm">
      <span>📺 {sharing ? t('meeting.youShare') : t('meeting.shares', { name: name ?? '…' })}</span>
      <button
        type="button"
        onClick={toggleBigScreen}
        className="h-9 rounded-full bg-ink px-3 font-semibold text-cream transition hover:bg-ink-2"
      >
        {t(big ? 'meeting.small' : 'meeting.big')}
      </button>
    </Glass>
  );
}

/** The shared screen, big, over the world (the same video the 3D screen shows). */
export function BigScreen() {
  const t = useT();
  const screen = useVoice((s) => s.screen);
  const big = useMeetingUi((s) => s.big);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!big || !screen || !el) return;
    const video = screen.video;
    video.className = 'h-full w-full rounded-2xl bg-black object-contain';
    el.append(video);
    void video.play().catch(() => undefined);
    return () => video.remove();
  }, [big, screen]);
  if (!big || !screen) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-ink/70 p-4 sm:p-10">
      <div ref={box} className="aspect-video max-h-[80vh] w-full max-w-6xl" />
      <button
        type="button"
        onClick={toggleBigScreen}
        className="h-10 rounded-full bg-paper px-5 font-semibold text-ink text-sm"
      >
        {t('meeting.small')}
      </button>
    </div>
  );
}
