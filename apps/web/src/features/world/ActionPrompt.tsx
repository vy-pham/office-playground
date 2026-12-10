import {
  ACTIONS,
  AQUARIUMS,
  deskOfSeat,
  GAME_TABLES,
  groupSeats,
  inReach,
  isDrink,
  isFocusSeat,
  isMeetingSeat,
  seatGroup,
  seatKind,
  TEA_TABLES,
  type TeapotView,
} from '@playground/shared';
import { type ReactNode, useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { useSession } from '../../stores/session';
import { openDesk, useDesks } from './desks';
import { clockLeft } from './focusTable';
import { input, player, useWorldUi } from './input';
import { actOnHeld, heldAction, interactWith, putDownDrink } from './interact';
import { toggleBigScreen } from './meeting';
import { act, standUp, usePresence } from './presence';
import { joinVoice, shareScreen, stopSharing, useVoice } from './voice';

type Key = 'F' | '1' | '2' | '3';
interface Choice {
  key: Key;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}
const KEY_CODES: Record<string, Key> = { KeyF: 'F', Digit1: '1', Digit2: '2', Digit3: '3' };

/** Re-renders every `ms` while `active` (for countdowns). */
function useTicking(active: boolean, ms = 500) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [active, ms]);
}

const secondsUntil = (at: number, now: number) => Math.max(1, Math.ceil((at - now) / 1000));

/**
 * What you can do right now, as buttons with their keys: with the thing in reach (F for the
 * first action, 1–3 when there are several), with what is in your hands, or from a seat.
 */
export function ActionPrompt({ room }: { room: string }) {
  const t = useT();
  const voiceOn = useVoice((s) => s.enabled);
  const voiceState = useVoice((s) => s.state);
  const sharing = useVoice((s) => s.sharing);
  const shared = useVoice((s) => !!s.screen);
  const focus = useWorldUi((s) => s.focus);
  const seated = useWorldUi((s) => s.seated);
  const holding = useWorldUi((s) => s.holding);
  const cup = usePresence((s) => s.cup);
  const fishing = usePresence((s) => s.fishing);
  const teapots = usePresence((s) => s.teapots);
  const catOnSeat = usePresence((s) => focus?.kind === 'seat' && !!s.catSeats[focus.id]);
  const lit = usePresence((s) => (focus?.kind === 'lantern' ? s.lit[focus.id] !== false : true));
  // The fish in this tank are still at their flakes.
  const tankFed = usePresence((s) => {
    if (focus?.kind !== 'aquarium') return false;
    const tank = AQUARIUMS.find((a) => a.id === focus.id);
    return !!tank && s.feeds.some((f) => f.kind === 'tank' && f.x === tank.x && f.z === tank.z);
  });
  // A desk chair: whose desk it is.
  const desk = focus?.kind === 'seat' ? deskOfSeat(focus.id) : null;
  const deskOwner = useDesks((s) => (desk ? s.desks[desk] : undefined));
  const selfId = useSession((s) => s.user?.id);
  const othersDesk = !!deskOwner && deskOwner.ownerId !== selfId;
  // Tubs and beds are shared: someone already in means asking them; full means no room.
  const group = focus?.kind === 'seat' ? seatGroup(focus.id) : null;
  const sharedKind = focus?.kind === 'seat' ? seatKind(focus.id) : null;
  const groupIn = usePresence((s) =>
    group ? Object.values(s.players).filter((p) => seatGroup(p.seat) === group).length : 0,
  );
  const groupFull = !!group && groupIn >= groupSeats(group).length;
  const seatTaken = usePresence(
    (s) =>
      focus?.kind === 'seat' && !group && Object.values(s.players).some((p) => p.seat === focus.id),
  );
  const mySeat = seated ? player.seat : null;
  const inShared = seatKind(mySeat);

  // The table within reach (standing at it, or sitting on its bench) and its pot.
  const table =
    focus?.kind === 'teatable'
      ? TEA_TABLES.find((x) => x.id === focus.id)
      : seated
        ? TEA_TABLES.find((x) => inReach(player, x))
        : undefined;
  const pot: TeapotView | undefined = table ? teapots[table.id] : undefined;
  const focusChair = focus?.kind === 'seat' && isFocusSeat(focus.id);
  const meetingChair = focus?.kind === 'seat' && isMeetingSeat(focus.id);
  const pomodoro = usePresence((s) => s.focus);
  useTicking(seated && focusChair && !!pomodoro?.endsAt, 1000);
  const drink = isDrink(holding) ? cup : null;
  const now = Date.now();
  useTicking((!!drink && drink.readyAt > now) || (!!pot && pot.readyAt > now));
  // Watch closely for the bite while a line is out.
  useTicking(!!fishing && fishing.biteAt > now - 3000, 100);
  const dripping = !!drink && drink.readyAt > now;
  const steeping = !!pot && pot.readyAt > now;

  let title: ReactNode = null;
  let note: string | null = null;
  const choices: Choice[] = [];
  const held = holding ? heldAction() : null;

  if (drink) {
    title = dripping
      ? t('tea.dripping', { s: secondsUntil(drink.readyAt, now) })
      : t(drink.kind === 'tea' ? 'tea.teaHeld' : 'tea.coffeeHeld', { n: drink.sips });
  } else if (held) {
    title = t(
      held === 'throwStick'
        ? 'thing.stickHeld'
        : held === 'throwSeeds'
          ? 'thing.seedsHeld'
          : held === 'throwFishFood'
            ? 'thing.fishFoodHeld'
            : held === 'throwBread'
              ? 'thing.breadHeld'
              : 'thing.catHeld',
    );
  }
  const heldChoices = (keys: [Key, Key]) => {
    if (!held) return;
    choices.push({
      key: keys[0],
      label: t(`act.${held}` as MessageKey),
      onClick: actOnHeld,
      disabled: dripping,
    });
    if (drink) choices.push({ key: keys[1], label: t('act.dropCup'), onClick: putDownDrink });
  };
  const pourChoice = (key: Key) => {
    if (!table) return;
    if (!pot) note = t('tea.empty');
    else if (steeping) note = t('tea.steeping', { s: secondsUntil(pot.readyAt, now) });
    else {
      note = t('tea.cups', { n: pot.cups });
      choices.push({
        key,
        label: t('act.pourTea'),
        onClick: () => interactWith(table.id, 'pourTea'),
      });
    }
  };

  if (fishing) {
    const bite = now >= fishing.biteAt;
    title = bite ? (
      <span className="animate-pulse text-lantern">{t('fish.bite')}</span>
    ) : (
      t('fish.waiting')
    );
    choices.push({ key: 'F', label: t('act.strike'), onClick: () => act('line', 'strike') });
    choices.push({
      key: '2',
      label: t('act.stopFishing'),
      onClick: () => act('line', 'stopFishing'),
    });
  } else if (seated && (inShared === 'bath' || inShared === 'bed')) {
    title = t(inShared === 'bath' ? 'spa.inTub' : 'spa.inBed');
    choices.push({
      key: 'F',
      label: t(inShared === 'bath' ? 'spa.getOut' : 'spa.getUp'),
      onClick: standUp,
    });
  } else if (seated) {
    choices.push({ key: 'F', label: t('act.stand'), onClick: standUp });
    if (held) heldChoices(['1', '2']);
    else if (meetingChair) {
      title = t('meeting.room');
      if (!voiceOn) note = t('meeting.noCall');
      else if (voiceState === 'off' || voiceState === 'connecting') {
        choices.push({
          key: '1',
          label: t('meeting.join'),
          onClick: () => void joinVoice(room),
          disabled: voiceState === 'connecting',
        });
      } else {
        choices.push({
          key: '1',
          label: t(sharing ? 'meeting.stopShare' : 'meeting.share'),
          onClick: () => void (sharing ? stopSharing() : shareScreen()),
        });
        if (shared) choices.push({ key: '2', label: t('meeting.big'), onClick: toggleBigScreen });
      }
    } else if (focusChair && pomodoro?.endsAt) {
      title = t(pomodoro.phase === 'break' ? 'focus.resting' : 'focus.focusing', {
        time: clockLeft(pomodoro.endsAt, now),
        n: pomodoro.round,
      });
    } else if (desk) {
      choices.push({
        key: '1',
        label: t(deskOwner ? 'act.myDesk' : 'act.claimDesk'),
        onClick: () => openDesk(desk),
      });
    } else pourChoice('1');
  } else if (held) {
    heldChoices(['F', '2']);
  } else if (focus) {
    const table = focus.kind === 'gametable' && GAME_TABLES.find((g) => g.id === focus.id);
    title = table
      ? t(`game.${table.game}` as MessageKey)
      : desk
        ? deskOwner
          ? othersDesk
            ? t('desk.of', { name: deskOwner.ownerName })
            : t('desk.ofYou')
          : t('thing.desk')
        : focusChair
          ? t('focus.table')
          : meetingChair
            ? t('meeting.room')
            : sharedKind === 'bath'
              ? t('thing.tub')
              : sharedKind === 'bed'
                ? t('thing.bed')
                : t(`thing.${focus.kind}` as MessageKey);
    const actions = ACTIONS[focus.kind];
    const many = actions.length > 1;
    if (group && groupFull) note = t('spa.full');
    else if (group) {
      const bath = sharedKind === 'bath';
      choices.push({
        key: 'F',
        label: t(
          groupIn > 0 ? (bath ? 'spa.askBath' : 'spa.askBed') : bath ? 'spa.bathe' : 'spa.sleep',
        ),
        onClick: () => interactWith(focus.id, 'sit'),
      });
    } else if (othersDesk) note = t('desk.onlyOwner');
    else if (catOnSeat) note = t('act.catOnSeat');
    else if (seatTaken) note = t('act.seatTaken');
    else if (focus.kind === 'teatable') pourChoice('F');
    else if (tankFed) note = t('aquarium.eating');
    else if (focus.kind === 'teastove' && Object.keys(teapots).length > 0) {
      note = t('tea.potOnTable');
    } else {
      actions.forEach((a, i) => {
        choices.push({
          key: many ? (String(i + 1) as Key) : 'F',
          label:
            a === 'toggle' ? t(lit ? 'act.lightOff' : 'act.lightOn') : t(`act.${a}` as MessageKey),
          onClick: () => interactWith(focus.id, a),
        });
      });
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!input.enabled || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) {
        return;
      }
      const key = KEY_CODES[e.code];
      const choice = key && choices.find((c) => c.key === key);
      if (choice && !choice.disabled) choice.onClick();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!title && !note && choices.length === 0) return null;
  return (
    <Glass className="pointer-events-auto flex animate-rise items-center gap-1 rounded-full p-1.5">
      {title && <span className="px-3 font-semibold text-sm">{title}</span>}
      {note && <span className="px-3 text-muted-dark text-sm">{note}</span>}
      {choices.map((c) => (
        <ActionButton
          key={c.key}
          keyLabel={c.key}
          label={c.label}
          onClick={c.onClick}
          disabled={c.disabled}
        />
      ))}
    </Glass>
  );
}

function ActionButton({
  keyLabel,
  label,
  onClick,
  disabled,
}: {
  keyLabel: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-10 items-center gap-2 rounded-full bg-ink px-3 font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-40"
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
