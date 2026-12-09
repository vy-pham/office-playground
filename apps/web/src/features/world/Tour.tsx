import { MAIN_ROOM } from '@playground/shared';
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { useSession } from '../../stores/session';
import { useRoomsUi } from '../rooms/RoomsPanel';
import { useRoute } from '../rooms/route';
import { player } from './input';
import { usePresence } from './presence';
import { useUtilUi } from './utilUi';

/**
 * A first-visit walkthrough: a card that explains one thing at a time and moves on by
 * itself once you have tried it (walked a few steps, opened the chat, reacted…). Skippable;
 * done or skipped, it does not come back unless asked for again from the shortcuts panel.
 */

const STEPS = [
  'welcome',
  'move',
  'use',
  'chat',
  'react',
  'map',
  'rooms',
  'invite',
  'status',
] as const;
type Step = (typeof STEPS)[number];

const storageKey = (userId: string) => `playground.tour.${userId}`;
/** Stored once the tour is done. `done` was the first version, before the rooms steps. */
const SEEN = 'v2';
const OLD_SEEN = 'done';

export const useTour = create<{ step: number | null }>(() => ({ step: null }));

/** Starts the walkthrough again (from the shortcuts panel). */
export function restartTour() {
  useTour.setState({ step: 0 });
}

function finish() {
  const id = useSession.getState().user?.id;
  if (id) localStorage.setItem(storageKey(id), SEEN);
  useTour.setState({ step: null });
}

const next = () =>
  useTour.setState((s) =>
    s.step === null ? s : { step: s.step + 1 < STEPS.length ? s.step + 1 : null },
  );

/** Has the thing this step asks for been done? Checked a few times a second. */
function useAutoAdvance(step: Step | null) {
  const start = useRef<{ x: number; z: number } | null>(null);
  useEffect(() => {
    if (!step) return;
    start.current = { x: player.x, z: player.z };
    const selfId = usePresence.getState().selfId;
    const timer = setInterval(() => {
      const p = usePresence.getState();
      const done =
        (step === 'move' &&
          !!start.current &&
          Math.hypot(player.x - start.current.x, player.z - start.current.z) > 4) ||
        (step === 'use' && (!!player.emote || !!player.seat || !!player.holding)) ||
        (step === 'chat' && p.chatOpen) ||
        (step === 'react' && !!selfId && !!p.reactions[selfId]) ||
        (step === 'map' && useUtilUi.getState().map) ||
        (step === 'rooms' && useRoomsUi.getState().open === 'rooms') ||
        (step === 'invite' && useRoomsUi.getState().open === 'share');
      if (done) {
        clearInterval(timer);
        // A beat to see it worked before the next card.
        setTimeout(next, 900);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [step]);
}

const touchScreen = () =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** The walkthrough card; shows itself on the first visit of each account. */
export function Tour() {
  const t = useT();
  const index = useTour((s) => s.step);
  const userId = useSession((s) => s.user?.id);
  const online = usePresence((s) => s.status === 'online');
  // First visit (on this device): start once the world is up.
  useEffect(() => {
    if (!userId || !online) return;
    const seen = localStorage.getItem(storageKey(userId));
    if (seen !== SEEN && useTour.getState().step === null) {
      // Those who saw the first version only get the steps added since.
      const from = seen === OLD_SEEN ? STEPS.indexOf('rooms') : 0;
      const timer = setTimeout(() => useTour.setState({ step: from }), 1200);
      return () => clearTimeout(timer);
    }
  }, [userId, online]);
  const step = index === null ? null : (STEPS[index] ?? null);
  const inMain = useRoute((s) => s.room) === MAIN_ROOM;
  useAutoAdvance(step);
  useEffect(() => {
    if (index !== null && index >= STEPS.length) finish();
  }, [index]);
  if (step === null || index === null) return null;
  const last = index === STEPS.length - 1;
  const touch = touchScreen();
  const body = t(
    `tour.${step}.body${touch && (step === 'move' || step === 'use') ? 'Touch' : ''}` as MessageKey,
  );
  // Inviting needs a private room: from the main one it is only explained.
  const tryIt = step !== 'welcome' && step !== 'status' && !(step === 'invite' && inMain);
  return (
    <Glass
      className="pointer-events-auto w-full max-w-md animate-rise p-4"
      role="dialog"
      aria-label={t('tour.title')}
    >
      <div className="flex items-center gap-2">
        <p className="font-semibold">{t(`tour.${step}.title` as MessageKey)}</p>
        <span className="ml-auto text-muted-dark text-xs tabular-nums">
          {index + 1}/{STEPS.length}
        </span>
      </div>
      <p className="mt-1 text-sm leading-snug">{body}</p>
      <div className="mt-3 flex items-center gap-2">
        {tryIt && <span className="text-moss text-xs">{t('tour.tryIt')}</span>}
        <button
          type="button"
          onClick={finish}
          className="ml-auto h-9 rounded-full px-3 text-muted-dark text-sm hover:bg-ink/5"
        >
          {t('tour.skip')}
        </button>
        <button
          type="button"
          onClick={last ? finish : next}
          className="h-9 rounded-full bg-ink px-4 font-semibold text-cream text-sm hover:bg-ink-2"
        >
          {t(last ? 'tour.done' : 'tour.next')}
        </button>
      </div>
    </Glass>
  );
}
