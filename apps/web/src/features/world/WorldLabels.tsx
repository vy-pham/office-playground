import {
  AREA_PROPS,
  type AreaId,
  areaAt,
  DESK_CHAIRS,
  FOCUS_TABLE,
  GAME_TABLES,
  GATE_INFO,
  REACTION_EMOJI,
  type Reaction,
  type StatusView,
  TEA_TABLES,
  type TeapotView,
  type VoiceState,
} from '@playground/shared';
import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { useSession } from '../../stores/session';
import { useDesks } from './desks';
import { clockLeft } from './focusTable';
import { WorldLabel } from './labels';
import { type Bubble, usePresence } from './presence';
import { STATUS_EMOJI } from './StatusPanel';
import { useVoice } from './voice';

/** Gate signs and name tags, positioned by <LabelProjector> inside the canvas. */
export function WorldLabels({ selfName, area }: { selfName: string; area: AreaId }) {
  const gates = AREA_PROPS[area].flatMap((p) => (p.kind === 'gate' && p.id !== 'main' ? [p] : []));
  const t = useT();
  const players = usePresence((s) => s.players);
  const bubbles = usePresence((s) => s.bubbles);
  const reactions = usePresence((s) => s.reactions);
  const selfId = usePresence((s) => s.selfId);
  const selfAway = usePresence((s) => s.selfAway);
  const selfStatus = useSession((s) => s.user?.status);
  const selfVoice = usePresence((s) => s.selfVoice);
  const speaking = useVoice((s) => s.speaking);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {gates.map((g) => (
        <WorldLabel key={g.id} id={`gate:${g.id}`} position={[g.x, 5.1, g.z]}>
          <div className="whitespace-nowrap rounded-2xl bg-paper/90 px-4 py-2 text-center text-ink shadow-lg shadow-ink/10">
            <p className="font-semibold">{t(`world.gate.${g.id}` as MessageKey)}</p>
            {!GATE_INFO[g.id].open && (
              <p className="text-muted-dark text-sm">{t('world.comingSoon')}</p>
            )}
          </div>
        </WorldLabel>
      ))}
      {TEA_TABLES.filter((table) => areaAt(table) === area).map((table) => (
        <TeapotLabel key={table.id} id={table.id} x={table.x} z={table.z} />
      ))}
      {GAME_TABLES.filter((table) => areaAt(table) === area).map((table) => (
        <GameLabel key={table.id} id={table.id} x={table.x} z={table.z} />
      ))}
      {area === 'office' && <DeskLabels />}
      {area === 'office' && <FocusLabel />}
      {Object.values(players).map((p) => (
        <WorldLabel key={p.id} id={`p:${p.id}`}>
          <NameTag
            name={p.name}
            bubble={bubbles[p.id]}
            reaction={reactions[p.id]}
            status={p.status}
            away={p.away}
            voice={p.voice}
            speaking={!!speaking[p.id]}
          />
        </WorldLabel>
      ))}
      {/* Last, so your own tag is drawn over anyone standing behind you. */}
      <WorldLabel id="self">
        <NameTag
          name={selfName}
          bubble={selfId ? bubbles[selfId] : undefined}
          reaction={selfId ? reactions[selfId] : undefined}
          status={selfStatus}
          away={selfAway}
          voice={selfVoice}
          speaking={!!selfId && !!speaking[selfId]}
          self
        />
      </WorldLabel>
    </div>
  );
}

/** Above the tea table: how many cups are left, or that it is still steeping. */
function TeapotLabel({ id, x, z }: { id: string; x: number; z: number }) {
  const t = useT();
  const pot: TeapotView | undefined = usePresence((s) => s.teapots[id]);
  const steeping = !!pot && pot.readyAt > Date.now();
  // Re-render once it has steeped.
  const [, setN] = useState(0);
  useEffect(() => {
    if (!pot || !steeping) return;
    const timer = setTimeout(() => setN((n) => n + 1), pot.readyAt - Date.now() + 50);
    return () => clearTimeout(timer);
  }, [pot, steeping]);
  if (!pot) return null;
  return (
    <WorldLabel id={`teapot:${id}`} position={[x, 1.45, z]}>
      <div className="whitespace-nowrap rounded-full bg-paper/90 px-3 py-1 font-semibold text-ink text-sm shadow">
        🍵 {steeping ? t('tea.labelSteeping') : t('tea.label', { n: pot.cups })}
      </div>
    </WorldLabel>
  );
}

/** Over each game table: the game, and who is playing or that a seat is free. */
function GameLabel({ id, x, z }: { id: string; x: number; z: number }) {
  const t = useT();
  const game = usePresence((s) => s.games[id]);
  if (!game) return null;
  let line: string;
  if (game.game === 'baucua') {
    line =
      game.phase === 'shaking'
        ? t('bc.shaking')
        : game.bets.length > 0
          ? `${game.bets.length} 👤`
          : t('bc.waiting');
  } else {
    const [a, b] = game.seats;
    line = a && b ? t('game.label.playing', { a: a.name, b: b.name }) : t('game.label.open');
  }
  return (
    <WorldLabel id={`game:${id}`} position={[x, 1.5, z]}>
      <div className="whitespace-nowrap rounded-2xl bg-paper/90 px-3 py-1 text-center text-ink shadow">
        <p className="font-semibold text-sm">{t(`game.${game.game}` as MessageKey)}</p>
        <p className="text-muted-dark text-xs">{line}</p>
      </div>
    </WorldLabel>
  );
}

function NameTag({
  name,
  bubble,
  reaction,
  self,
  status,
  away,
  voice = 'off',
  speaking,
}: {
  name: string;
  bubble?: Bubble;
  reaction?: { n: number; kind: Reaction };
  self?: boolean;
  status?: StatusView;
  away?: boolean;
  voice?: VoiceState;
  speaking?: boolean;
}) {
  // Away wins; "working" is the normal state and needs no badge.
  const badge = away
    ? STATUS_EMOJI.away
    : status && status.kind !== 'working'
      ? STATUS_EMOJI[status.kind]
      : null;
  return (
    <div className="relative mb-1 flex flex-col items-center">
      {reaction && (
        <span
          key={reaction.n}
          className="pointer-events-none absolute bottom-full left-1/2 mb-1 animate-react text-4xl drop-shadow"
        >
          {REACTION_EMOJI[reaction.kind]}
        </span>
      )}
      {bubble && (
        <div
          key={bubble.id}
          className="relative mb-2 w-max max-w-64 animate-rise break-words rounded-2xl bg-paper px-3.5 py-2 text-center text-ink text-sm leading-snug shadow-lg shadow-ink/15"
        >
          {bubble.text}
          <span className="-bottom-1.5 -translate-x-1/2 absolute left-1/2 size-3 rotate-45 bg-paper" />
        </div>
      )}
      <div
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 font-semibold text-sm shadow ${
          self ? 'bg-ink text-cream' : 'bg-paper/90 text-ink'
        } ${away ? 'opacity-60' : ''} ${speaking ? 'ring-2 ring-[#6fcf7a] ring-offset-1 ring-offset-transparent' : ''}`}
      >
        {badge && <span className="-ml-0.5 text-xs">{badge}</span>}
        {name}
        {voice !== 'off' && (
          <span className={`-mr-1 text-xs ${voice === 'muted' ? 'opacity-50 grayscale' : ''}`}>
            {voice === 'muted' ? '🔇' : '🎙️'}
          </span>
        )}
      </div>
    </div>
  );
}

/** The owner's name over each desk that has been taken. */
function DeskLabels() {
  const desks = useDesks((s) => s.desks);
  return (
    <>
      {Object.values(desks).map((d) => {
        const chair = DESK_CHAIRS[Number(d.id.slice(5))];
        if (!chair) return null;
        return (
          <WorldLabel key={d.id} id={d.id} position={[chair.x, 1.0, chair.z - 1.2]}>
            <div className="whitespace-nowrap rounded-md bg-[#c9a55a] px-2 py-0.5 font-semibold text-[#2a2622] text-xs shadow">
              {d.ownerName}
            </div>
          </WorldLabel>
        );
      })}
    </>
  );
}

/** Over the focus table: the shared pomodoro's phase and time left. */
function FocusLabel() {
  const t = useT();
  const focus = usePresence((s) => s.focus);
  const [, setN] = useState(0);
  const running = !!focus && focus.phase !== 'idle';
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setN((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return (
    <WorldLabel id="focustable" position={[FOCUS_TABLE.x, 3.4, FOCUS_TABLE.z - 0.6]}>
      <div
        className="whitespace-nowrap rounded-2xl bg-paper/90 px-4 py-2 text-center text-ink shadow-lg shadow-ink/10"
        data-testid="focus-label"
      >
        <p className="font-semibold">
          {focus?.phase === 'break' ? '☕' : '🍅'} {t('focus.table')}
        </p>
        <p className="text-muted-dark text-sm tabular-nums">
          {running && focus?.endsAt
            ? t(focus.phase === 'focus' ? 'focus.focusing' : 'focus.resting', {
                time: clockLeft(focus.endsAt),
                n: focus.round,
              })
            : t('focus.idle')}
        </p>
      </div>
    </WorldLabel>
  );
}
