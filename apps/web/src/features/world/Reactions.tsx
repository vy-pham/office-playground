import { REACTION_EMOJI, REACTIONS, type Reaction } from '@playground/shared';
import { useEffect } from 'react';
import { create } from 'zustand';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { react } from './presence';
import { typing } from './utilUi';

/** Whether the reaction picker is open (R, or the toolbar button). */
export const useReactionUi = create<{ open: boolean }>(() => ({ open: false }));
export const toggleReactions = () => useReactionUi.setState((s) => ({ open: !s.open }));
const closeReactions = () => useReactionUi.setState({ open: false });

function pick(kind: Reaction) {
  react(kind);
  closeReactions();
}

/**
 * R opens the picker; with it open, 1–6 react (ahead of the 1/2/3 of the action prompt)
 * and Esc closes it.
 */
export function useReactionHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e)) return;
      const open = useReactionUi.getState().open;
      if (e.code === 'KeyR') {
        toggleReactions();
        return;
      }
      if (!open) return;
      const n = Number(e.key);
      const kind = Number.isInteger(n) ? REACTIONS[n - 1] : undefined;
      if (kind) {
        e.stopImmediatePropagation();
        e.preventDefault();
        pick(kind);
      } else if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        closeReactions();
      }
    };
    // Capture: the picker's digits win over the action prompt's.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

/** The row of reactions above the toolbar. */
export function ReactionPicker() {
  const t = useT();
  const open = useReactionUi((s) => s.open);
  if (!open) return null;
  return (
    <Glass className="pointer-events-auto flex animate-rise items-center gap-1 rounded-full p-1.5">
      {REACTIONS.map((kind, i) => {
        const label = t(`react.${kind}` as MessageKey);
        return (
          <button
            key={kind}
            type="button"
            onClick={() => pick(kind)}
            title={`${label} (${i + 1})`}
            aria-label={label}
            className="relative flex size-11 items-center justify-center rounded-full text-2xl transition hover:scale-110 hover:bg-ink/5"
          >
            {REACTION_EMOJI[kind]}
            <span className="absolute right-1 bottom-0.5 hidden font-semibold text-[10px] text-muted-dark sm:block">
              {i + 1}
            </span>
          </button>
        );
      })}
    </Glass>
  );
}
