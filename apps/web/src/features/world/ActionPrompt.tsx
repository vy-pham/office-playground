import { ACTIONS, type ActionId } from '@playground/shared';
import { useEffect } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { input, useWorldUi } from './input';
import { actOnHeld, heldAction, interactWith } from './interact';
import { standUp, usePresence } from './presence';

/**
 * What you can do with the thing in reach, as buttons with their keys:
 * F for the first action, 1–3 when there are several (trees).
 */
export function ActionPrompt() {
  const t = useT();
  const focus = useWorldUi((s) => s.focus);
  const seated = useWorldUi((s) => s.seated);
  const holding = useWorldUi((s) => s.holding);
  const catOnSeat = usePresence((s) => focus?.kind === 'seat' && !!s.catSeats[focus.id]);
  const lit = usePresence((s) => (focus?.kind === 'lantern' ? s.lit[focus.id] !== false : true));
  const seatTaken = usePresence(
    (s) => focus?.kind === 'seat' && Object.values(s.players).some((p) => p.seat === focus.id),
  );

  const actions: ActionId[] = focus && !seated ? ACTIONS[focus.kind] : [];
  const many = actions.length > 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!input.enabled || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) {
        return;
      }
      if (seated && e.code === 'KeyF') {
        standUp();
        return;
      }
      if (holding && e.code === 'KeyF') {
        actOnHeld();
        return;
      }
      if (!focus) return;
      const index = e.code === 'KeyF' ? 0 : ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      const action = actions[index];
      if (index >= 0 && action) interactWith(focus.id, action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, seated, holding, actions]);

  if (seated) {
    return (
      <Glass className="pointer-events-auto flex animate-rise items-center gap-1 rounded-full p-1.5">
        <ActionButton keyLabel="F" label={t('act.stand')} onClick={standUp} />
      </Glass>
    );
  }
  const held = holding ? heldAction() : null;
  if (held) {
    return (
      <Glass className="pointer-events-auto flex animate-rise items-center gap-1 rounded-full p-1.5">
        <span className="px-3 font-semibold text-sm">
          {t(
            held === 'throwStick'
              ? 'thing.stickHeld'
              : held === 'throwSeeds'
                ? 'thing.seedsHeld'
                : held === 'throwFishFood'
                  ? 'thing.fishFoodHeld'
                  : 'thing.catHeld',
          )}
        </span>
        <ActionButton keyLabel="F" label={t(`act.${held}` as MessageKey)} onClick={actOnHeld} />
      </Glass>
    );
  }
  if (!focus) return null;

  const label = (a: ActionId) =>
    a === 'toggle' ? t(lit ? 'act.lightOff' : 'act.lightOn') : t(`act.${a}` as MessageKey);

  return (
    <Glass className="pointer-events-auto flex animate-rise items-center gap-1 rounded-full p-1.5">
      <span className="px-3 font-semibold text-sm">{t(`thing.${focus.kind}` as MessageKey)}</span>
      {catOnSeat ? (
        <span className="px-3 text-muted-dark text-sm">{t('act.catOnSeat')}</span>
      ) : seatTaken ? (
        <span className="px-3 text-muted-dark text-sm">{t('act.seatTaken')}</span>
      ) : (
        actions.map((a, i) => (
          <ActionButton
            key={a}
            keyLabel={many ? String(i + 1) : 'F'}
            label={label(a)}
            onClick={() => interactWith(focus.id, a)}
          />
        ))
      )}
    </Glass>
  );
}

function ActionButton({
  keyLabel,
  label,
  onClick,
}: {
  keyLabel: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 items-center gap-2 rounded-full bg-ink px-3 font-semibold text-cream text-sm transition hover:bg-ink-2"
    >
      <kbd className="flex size-6 items-center justify-center rounded-md bg-cream/15 font-sans text-xs">
        {keyLabel}
      </kbd>
      {label}
    </button>
  );
}

/** A short note about what just happened ("You picked up a leaf"). */
export function Toast() {
  const t = useT();
  const toast = usePresence((s) => s.toast);
  if (!toast) return null;
  return (
    <Glass key={toast.n} className="animate-rise px-5 py-2.5 text-sm" role="status">
      {t(`toast.${toast.key}` as MessageKey)}
    </Glass>
  );
}
