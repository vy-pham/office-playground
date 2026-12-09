import {
  type DuelView,
  GANH_SIZE,
  ganhNeighbours,
  type OanQuanState,
  type OqStep,
  oqOwner,
  oqPlay,
} from '@playground/shared';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { gameOp } from './presence';

const RED = '#c2412d';
const BLUE = '#2f6fa8';

type BoardProps<G extends DuelView['game']> = {
  view: Extract<DuelView, { game: G }>;
  myTurn: boolean;
  side: 0 | 1 | null;
};

/** The view as it was before the latest move (to animate from), and who made that move. */
function usePrevious<T>(view: { moves: number; turn: 0 | 1 }, state: T) {
  const prev = useRef<{ moves: number; turn: 0 | 1; state: T } | null>(null);
  const before = prev.current;
  useEffect(() => {
    prev.current = { moves: view.moves, turn: view.turn, state };
  }, [view.moves, view.turn, state]);
  // Exactly one move later: that is the one to replay. Anything else just shows up.
  return before && view.moves === before.moves + 1 ? before : null;
}

// ── Ô ăn quan ──────────────────────────────────────────────────────────────────

/** How long each beat of a move takes on screen (ms). */
const BEAT: Record<OqStep['kind'], number> = {
  pick: 420,
  drop: 240,
  capture: 650,
  refill: 500,
  collect: 500,
};

interface Shown {
  cells: number[];
  big: [boolean, boolean];
  /** The cell being sown into or picked up from, and the stones still in hand. */
  at: number | null;
  hand: number;
  /** The cell that just got a stone (it drops in), and cells just captured. */
  dropped: number | null;
  taken: number[];
}

const still = (s: OanQuanState): Shown => ({
  cells: s.cells,
  big: s.big,
  at: null,
  hand: 0,
  dropped: null,
  taken: [],
});

/** Replays the latest move stone by stone, then settles on the real board. */
function useSowing(view: Extract<DuelView, { game: 'oanquan' }>): Shown & { busy: boolean } {
  const before = usePrevious(view, view.state);
  const [shown, setShown] = useState<Shown | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: one replay per move
  useEffect(() => {
    const last = view.state.last;
    if (!before || !last) {
      setShown(null);
      return;
    }
    const steps: OqStep[] = [];
    if (!oqPlay(before.state, before.turn, { cell: last.cell, dir: last.dir }, steps)) {
      setShown(null);
      return;
    }
    const s: Shown = { ...still(before.state), cells: before.state.cells.slice() };
    s.big = [...before.state.big] as [boolean, boolean];
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const step = steps[i++];
      if (!step || step.kind === 'refill' || step.kind === 'collect') {
        // The end of the move (refills and the final count are shown as they are).
        setShown(null);
        return;
      }
      s.dropped = null;
      s.taken = [];
      if (step.kind === 'pick') {
        s.hand = step.n;
        s.cells[step.cell] = 0;
        s.at = step.cell;
      } else if (step.kind === 'drop') {
        s.cells[step.cell] = (s.cells[step.cell] ?? 0) + 1;
        s.hand = Math.max(0, s.hand - 1);
        s.at = step.cell;
        s.dropped = step.cell;
      } else {
        s.cells[step.cell] = 0;
        if (step.cell === 0) s.big[0] = false;
        if (step.cell === 6) s.big[1] = false;
        s.at = null;
        s.taken = [step.cell];
      }
      setShown({ ...s, cells: s.cells.slice(), big: [...s.big] as [boolean, boolean] });
      timer = setTimeout(next, BEAT[step.kind]);
    };
    next();
    return () => clearTimeout(timer);
  }, [view.moves]);
  return shown ? { ...shown, busy: true } : { ...still(view.state), busy: false };
}

const PEBBLE_COLORS = ['#e9e2d2', '#cfc6b4', '#bfb3a0', '#f4efe4', '#a9a39a'];
const MAX_DRAWN = 18;

/** A cell's stones, scattered in a little heap; the newest one drops in. */
function Pebbles({ n, dropIn }: { n: number; dropIn: boolean }) {
  return (
    <>
      {Array.from({ length: Math.min(n, MAX_DRAWN) }, (_, k) => {
        const angle = k * 2.39996;
        const r = 4 * Math.sqrt(k + 0.4);
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: stones are interchangeable
            key={k}
            className={`absolute size-2 rounded-full shadow-[inset_-1px_-1px_0_rgba(0,0,0,0.25)] ${
              dropIn && k === Math.min(n, MAX_DRAWN) - 1 ? 'animate-drop' : ''
            }`}
            style={{
              left: `calc(50% + ${Math.cos(angle) * r}px - 4px)`,
              top: `calc(50% + ${Math.sin(angle) * r}px - 4px)`,
              background: PEBBLE_COLORS[(k * 7) % PEBBLE_COLORS.length],
            }}
          />
        );
      })}
    </>
  );
}

export function OanQuanBoard({ view, myTurn, side }: BoardProps<'oanquan'>) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  const shown = useSowing(view);
  const { last, refilled } = view.state;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on each move
  useEffect(() => setPicked(null), [view.moves]);
  const captured = new Set(shown.busy ? shown.taken : (last?.captured ?? []));
  const cell = (i: number) => {
    const quan = i === 0 || i === 6;
    const n = shown.cells[i] ?? 0;
    const mineToPlay = myTurn && !shown.busy && oqOwner(i) === side && n > 0;
    const bigStone = i === 0 ? shown.big[0] : i === 6 ? shown.big[1] : false;
    return (
      <button
        key={i}
        type="button"
        disabled={!mineToPlay}
        onClick={() => setPicked(i)}
        aria-label={`${i}: ${n}`}
        className={`relative overflow-hidden border border-[#9c8457] transition-colors ${
          quan ? 'row-span-2 w-14 rounded-full sm:w-16' : 'size-12 sm:size-14'
        } ${
          picked === i || shown.at === i
            ? 'bg-moss/30'
            : captured.has(i)
              ? 'bg-lantern/50'
              : 'bg-[#efe2c0]'
        } ${mineToPlay ? 'cursor-pointer hover:bg-moss/20' : ''}`}
      >
        {bigStone && (
          <span
            className="absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5c564e] shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.35)]"
            style={{ marginTop: n > 0 ? -16 : 0 }}
          />
        )}
        <Pebbles n={n} dropIn={shown.dropped === i} />
        <span
          className={`absolute font-semibold text-ink/70 text-xs tabular-nums ${
            quan ? 'top-2 left-1/2 -translate-x-1/2' : 'top-0.5 left-1.5'
          }`}
        >
          {n}
        </span>
        {shown.at === i && shown.hand > 0 && (
          <span className="absolute right-0.5 bottom-0.5 rounded-full bg-ink px-1.5 text-[10px] text-cream">
            ✋{shown.hand}
          </span>
        )}
        {!shown.busy && last?.cell === i && (
          <span className="absolute top-0.5 right-1.5 text-[10px] text-moss">●</span>
        )}
      </button>
    );
  };
  // Bottom row runs 1→5 left to right; the top row 11→7. "Right" is +1 below, −1 above.
  const go = (right: boolean) => {
    if (picked === null) return;
    const bottom = picked <= 5;
    gameOp(view.id, { op: 'oanquan', cell: picked, dir: right === bottom ? 1 : -1 });
    setPicked(null);
  };
  const button = 'h-9 rounded-full bg-ink px-4 font-semibold text-cream text-sm';
  return (
    <div className="space-y-2">
      <div className="mx-auto grid w-fit max-w-full grid-flow-col grid-rows-2 gap-0.5 rounded-[2.5rem] bg-[#9c8457] p-1">
        {cell(0)}
        {[11, 1, 10, 2, 9, 3, 8, 4, 7, 5].map(cell)}
        {cell(6)}
      </div>
      {picked !== null && (
        <div className="flex items-center justify-center gap-2">
          <span className="text-sm">{t('oq.which')}</span>
          <button type="button" onClick={() => go(false)} className={button}>
            {t('oq.left')}
          </button>
          <button type="button" onClick={() => go(true)} className={button}>
            {t('oq.right')}
          </button>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="h-9 rounded-full px-3 text-muted-dark text-sm hover:bg-ink/5"
          >
            {t('oq.cancel')}
          </button>
        </div>
      )}
      {!shown.busy && last && last.captured.length > 0 && (
        <p className="text-center text-muted-dark text-sm">
          {t('oq.captured', { n: last.captured.length })}
        </p>
      )}
      {!shown.busy && refilled !== null && (
        <p className="text-center text-muted-dark text-sm">
          {t('oq.refilled', { name: view.seats[refilled]?.name ?? '' })}
        </p>
      )}
    </div>
  );
}

// ── Cờ gánh ────────────────────────────────────────────────────────────────────

const SLIDE_MS = 450;

export function GanhBoard({ view, myTurn, side }: BoardProps<'ganh'>) {
  const t = useT();
  const [from, setFrom] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on each move
  useEffect(() => setFrom(null), [view.moves]);
  const before = usePrevious(view, view.state);
  // The last move slides along its line; turned pieces change colour when it lands.
  const [slide, setSlide] = useState<{
    cells: number[];
    from: number;
    to: number;
    k: number;
  } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: one slide per move
  useEffect(() => {
    const last = view.state.last;
    if (!before || !last) return;
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / SLIDE_MS);
      if (k >= 1) {
        setSlide(null);
        return;
      }
      setSlide({ cells: before.state.cells, from: last.from, to: last.to, k });
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [view.moves]);

  const cells = view.state.cells;
  const { last } = view.state;
  const S = 260;
  const pad = 22;
  const step = (S - 2 * pad) / (GANH_SIZE - 1);
  const xy = (p: number) =>
    [pad + (p % GANH_SIZE) * step, pad + Math.floor(p / GANH_SIZE) * step] as const;
  const targets = new Set(from === null ? [] : ganhNeighbours(from).filter((q) => cells[q] === -1));
  const turned = new Set(slide ? [] : (last?.turned ?? []));
  const lines: Array<[number, number]> = [];
  for (let p = 0; p < GANH_SIZE * GANH_SIZE; p++) {
    for (const q of ganhNeighbours(p)) if (q > p) lines.push([p, q]);
  }
  const click = (p: number) => {
    if (!myTurn || slide) return;
    if (cells[p] === side) setFrom(p);
    else if (from !== null && targets.has(p)) {
      gameOp(view.id, { op: 'ganh', from, to: p });
      setFrom(null);
    }
  };
  // While sliding, the board is the one from before the move, minus the moving piece.
  const board = slide ? slide.cells : cells;
  const mover = slide ? (slide.cells[slide.from] ?? -1) : -1;
  const ease = (k: number) => k * k * (3 - 2 * k);
  let moving: readonly [number, number] | null = null;
  if (slide) {
    const [x1, y1] = xy(slide.from);
    const [x2, y2] = xy(slide.to);
    const e = ease(slide.k);
    moving = [x1 + (x2 - x1) * e, y1 + (y2 - y1) * e];
  }
  const color = (c: number) => (c === 0 ? RED : BLUE);
  return (
    <div className="space-y-1">
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="mx-auto block w-64 rounded-xl bg-[#efe2c0]"
        role="img"
      >
        <title>{t('game.ganh')}</title>
        {lines.map(([p, q]) => {
          const [x1, y1] = xy(p);
          const [x2, y2] = xy(q);
          const active =
            slide && ((p === slide.from && q === slide.to) || (q === slide.from && p === slide.to));
          return (
            <line
              key={`${p}-${q}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={active ? '#6b8f4e' : '#8d7b5a'}
              strokeWidth={active ? 4 : 1.5}
            />
          );
        })}
        {board.map((c0, p) => {
          const [x, y] = xy(p);
          const c = slide && p === slide.from ? -1 : c0;
          const target = targets.has(p);
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: board point
            // biome-ignore lint/suspicious/noArrayIndexKey: board points
            <g key={p} onClick={() => click(p)} className={myTurn ? 'cursor-pointer' : ''}>
              <circle cx={x} cy={y} r={16} fill="transparent" />
              {target && <circle cx={x} cy={y} r={8} fill="#6b8f4e" opacity={0.6} />}
              {c !== -1 && (
                <circle
                  cx={x}
                  cy={y}
                  r={13}
                  style={{ fill: color(c), transition: 'fill 0.45s ease' }}
                  stroke={
                    from === p
                      ? '#f2c14e'
                      : turned.has(p) || (!slide && last?.to === p)
                        ? '#fff'
                        : 'none'
                  }
                  strokeWidth={3}
                />
              )}
            </g>
          );
        })}
        {moving && mover !== -1 && (
          <circle
            cx={moving[0]}
            cy={moving[1]}
            r={13}
            fill={color(mover)}
            stroke="#fff"
            strokeWidth={3}
          />
        )}
      </svg>
      {!slide && last && last.turned.length > 0 && (
        <p className="text-center text-muted-dark text-sm">
          {t('ganh.turned', { n: last.turned.length })}
        </p>
      )}
    </div>
  );
}
