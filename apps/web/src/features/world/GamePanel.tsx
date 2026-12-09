import { BAU_CUA_FACES, type BauCuaView, CARO_SIZE, type DuelView } from '@playground/shared';
import { type ReactNode, useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { GanhBoard, OanQuanBoard } from './GameBoards';
import { gameOp, usePresence } from './presence';
import { closeGame, useUtilUi } from './utilUi';

const RED = '#c2412d';
const BLUE = '#2f6fa8';
const FACE_ICONS: Record<string, string> = {
  cop: '🐯',
  bau: '🎃',
  ga: '🐓',
  ca: '🐟',
  cua: '🦀',
  tom: '🦐',
};

/** The board of the game table you walked up to: watch, sit down, play. */
export function GamePanel() {
  const t = useT();
  const id = useUtilUi((s) => s.game);
  const view = usePresence((s) => (id ? s.games[id] : undefined));
  const selfId = usePresence((s) => s.selfId);
  // Left the play yard (or the table is gone): nothing to show.
  useEffect(() => {
    if (id && !view) closeGame();
  }, [id, view]);
  if (!id || !view) return null;
  return (
    <Glass className="pointer-events-auto max-h-[70vh] w-full animate-rise overflow-y-auto p-3 sm:w-[30rem]">
      <div className="mb-2 flex items-center gap-2 pl-2">
        <h2 className="font-semibold">{t(`game.${view.game}` as MessageKey)}</h2>
        <button
          type="button"
          onClick={closeGame}
          aria-label={t('util.close')}
          className="ml-auto flex size-9 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
        >
          ✕
        </button>
      </div>
      {view.game === 'baucua' ? (
        <BauCua view={view} selfId={selfId} />
      ) : (
        <Duel view={view} selfId={selfId} />
      )}
    </Glass>
  );
}

// ── Two-player games ───────────────────────────────────────────────────────────

function Duel({ view, selfId }: { view: DuelView; selfId: string | null }) {
  const t = useT();
  const mine = view.seats.findIndex((s) => s?.id === selfId);
  const side = mine === 0 || mine === 1 ? mine : null;
  const myTurn =
    side !== null && view.winner === null && !!view.seats[1 - side] && view.turn === side;
  const op = (o: Parameters<typeof gameOp>[1]) => gameOp(view.id, o);
  const name = (s: 0 | 1) => view.seats[s]?.name ?? '';

  let status: ReactNode;
  if (view.winner === 'draw') status = t('game.draw');
  else if (view.winner !== null) {
    status = view.winner === side ? t('game.youWon') : t('game.won', { name: name(view.winner) });
    if (view.forfeit)
      status = (
        <>
          {status} · {t('game.forfeit', { name: name((1 - view.winner) as 0 | 1) || '…' })}
        </>
      );
  } else if (!view.seats[0] || !view.seats[1]) status = t('game.waiting');
  else status = myTurn ? t('game.yourTurn') : t('game.turnOf', { name: name(view.turn) });

  return (
    <div className="space-y-3 px-1">
      <div className="grid grid-cols-2 gap-2">
        {([0, 1] as const).map((s) => (
          <div
            key={s}
            className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm ${
              view.winner === null && view.turn === s && view.seats[0] && view.seats[1]
                ? 'border-moss bg-moss/10'
                : 'border-ink/10'
            }`}
          >
            <span
              className="size-3 shrink-0 rounded-full"
              style={{ background: s === 0 ? RED : BLUE }}
            />
            <div className="min-w-0">
              <p className="text-muted-dark text-xs">
                {t(`game.side.${view.game}.${s}` as MessageKey)}
              </p>
              {view.seats[s] ? (
                <p className="truncate font-semibold">{view.seats[s]?.name}</p>
              ) : side === null ? (
                <button
                  type="button"
                  onClick={() => op({ op: 'sit', side: s })}
                  className="font-semibold text-moss hover:underline"
                >
                  {t('game.sit')}
                </button>
              ) : (
                <p className="text-muted-dark">{t('game.free')}</p>
              )}
            </div>
            {view.game === 'oanquan' && (
              <span className="ml-auto font-semibold tabular-nums">
                {t('oq.points', { n: view.state.score[s] })}
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="text-center font-semibold" role="status">
        {status}
      </p>
      {view.game === 'caro' && <CaroBoard view={view} myTurn={myTurn} side={side} />}
      {view.game === 'oanquan' && <OanQuanBoard view={view} myTurn={myTurn} side={side} />}
      {view.game === 'ganh' && <GanhBoard view={view} myTurn={myTurn} side={side} />}
      <p className="text-muted-dark text-xs leading-snug">
        {side === null ? `${t('game.watching')} ` : ''}
        {t(`game.rules.${view.game}` as MessageKey)}
      </p>
      {side !== null && (
        <div className="flex justify-end gap-2">
          {(view.winner !== null || view.moves === 0 || !view.seats[1 - side]) && (
            <button
              type="button"
              onClick={() => op({ op: 'restart' })}
              className="h-9 rounded-full bg-ink px-4 font-semibold text-cream text-sm hover:bg-ink-2"
            >
              {t('game.restart')}
            </button>
          )}
          <button
            type="button"
            onClick={() => op({ op: 'leave' })}
            className="h-9 rounded-full border border-ink/15 px-4 font-semibold text-sm hover:bg-ink/5"
          >
            {t('game.leave')}
          </button>
        </div>
      )}
    </div>
  );
}

type BoardProps<G extends DuelView['game']> = {
  view: Extract<DuelView, { game: G }>;
  myTurn: boolean;
  side: 0 | 1 | null;
};

function CaroBoard({ view, myTurn }: BoardProps<'caro'>) {
  const { cells, last, line } = view.state;
  const win = new Set(line ?? []);
  return (
    <div
      className="mx-auto grid w-fit gap-px rounded-lg bg-[#c9b88f] p-px"
      style={{ gridTemplateColumns: `repeat(${CARO_SIZE}, 1.4rem)` }}
    >
      {cells.map((c, i) => (
        <button
          // biome-ignore lint/suspicious/noArrayIndexKey: board cells
          key={i}
          type="button"
          disabled={!myTurn || c !== -1}
          onClick={() => gameOp(view.id, { op: 'caro', cell: i })}
          aria-label={`${Math.floor(i / CARO_SIZE) + 1}-${(i % CARO_SIZE) + 1}`}
          className={`flex size-[1.4rem] items-center justify-center font-bold text-sm leading-none ${
            win.has(i) ? 'bg-lantern/60' : i === last ? 'bg-[#fff6d8]' : 'bg-[#f4ead0]'
          } ${myTurn && c === -1 ? 'hover:bg-white' : ''}`}
          style={{ color: c === 0 ? RED : BLUE }}
        >
          {c === 0 ? '✕' : c === 1 ? '○' : ''}
        </button>
      ))}
    </div>
  );
}

// ── Bầu cua cá cọp ────────────────────────────────────────────────────────────

const STAKES = [1, 5, 10];

function BauCua({ view, selfId }: { view: BauCuaView; selfId: string | null }) {
  const t = useT();
  const [stake, setStake] = useState(5);
  // Count down while a phase is timed.
  const [, setN] = useState(0);
  useEffect(() => {
    if (view.endsAt === null) return;
    const id = setInterval(() => setN((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [view.endsAt]);
  const mine = view.bets.find((b) => b.id === selfId)?.stakes ?? BAU_CUA_FACES.map(() => 0);
  const total = BAU_CUA_FACES.map((_, f) =>
    view.bets.reduce((sum, b) => sum + (b.stakes[f] ?? 0), 0),
  );
  const points = view.points.find((p) => p.id === selfId)?.points;
  const result = selfId ? view.results[selfId] : undefined;
  const left = view.endsAt === null ? 0 : Math.max(0, Math.ceil((view.endsAt - Date.now()) / 1000));
  const betting = view.phase === 'betting';
  const bet = (face: number, amount: number) => gameOp(view.id, { op: 'bet', face, amount });

  return (
    <div className="space-y-3 px-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{t('bc.yourPoints', { n: points ?? 100 })}</span>
        <span className="flex items-center gap-1">
          {t('bc.stake')}
          {STAKES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStake(s)}
              className={`h-8 min-w-8 rounded-full px-2 font-semibold ${stake === s ? 'bg-ink text-cream' : 'border border-ink/15 hover:bg-ink/5'}`}
            >
              {s}
            </button>
          ))}
        </span>
      </div>
      <p className="text-center font-semibold" role="status">
        {view.phase === 'shaking'
          ? t('bc.shaking')
          : view.phase === 'result'
            ? t('bc.result')
            : view.endsAt
              ? t('bc.closesIn', { s: left })
              : t('bc.waiting')}
      </p>
      {view.dice && (
        <div className="flex justify-center gap-2 text-4xl">
          {view.dice.map((d, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: three dice
            <span key={i} className="rounded-xl bg-white px-2 py-1 shadow">
              {FACE_ICONS[BAU_CUA_FACES[d] ?? 'cop']}
            </span>
          ))}
        </div>
      )}
      {view.phase === 'result' && result !== undefined && (
        <p className="text-center text-sm">
          {result > 0
            ? t('bc.youWon', { n: result })
            : result < 0
              ? t('bc.youLost', { n: -result })
              : t('bc.even')}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {BAU_CUA_FACES.map((face, f) => {
          const hit = view.phase === 'result' && view.dice?.includes(f);
          return (
            <div key={face} className="relative">
              <button
                type="button"
                disabled={!betting}
                onClick={() => bet(f, stake)}
                className={`flex w-full flex-col items-center rounded-2xl border-2 py-2 transition ${
                  hit ? 'border-lantern bg-lantern/20' : 'border-ink/10 bg-white/60'
                } ${betting ? 'hover:border-moss' : 'opacity-80'}`}
              >
                <span className="text-3xl">{FACE_ICONS[face]}</span>
                <span className="font-semibold text-sm">{t(`bc.face.${face}` as MessageKey)}</span>
                <span className="text-muted-dark text-xs tabular-nums">
                  {mine[f] ? `${mine[f]} / ${total[f]}` : total[f] ? `· ${total[f]}` : ' '}
                </span>
              </button>
              {betting && (mine[f] ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => bet(f, 0)}
                  className="absolute top-1 right-1 rounded-full bg-ink/70 px-1.5 text-[10px] text-cream"
                >
                  {t('bc.clear')}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {view.points.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold text-sm">{t('bc.today')}</h3>
          <ol className="space-y-0.5 text-sm">
            {view.points.slice(0, 8).map((p, i) => (
              <li key={p.id} className="flex gap-2">
                <span className="w-5 text-muted-dark tabular-nums">{i + 1}.</span>
                <span
                  className={`flex-1 truncate ${p.id === selfId ? 'font-semibold text-moss' : ''}`}
                >
                  {p.name}
                </span>
                {view.results[p.id] !== undefined && view.phase === 'result' && (
                  <span className={(view.results[p.id] ?? 0) >= 0 ? 'text-moss' : 'text-[#b8433a]'}>
                    {(view.results[p.id] ?? 0) >= 0 ? '+' : ''}
                    {view.results[p.id]}
                  </span>
                )}
                <span className="w-12 text-right tabular-nums">{p.points}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="text-muted-dark text-xs">{t('bc.note')}</p>
    </div>
  );
}
