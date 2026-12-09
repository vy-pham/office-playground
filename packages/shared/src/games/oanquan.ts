/**
 * Ô ăn quan. Twelve cells in a ring: 0 and 6 are the two mandarin (quan) cells, each with one
 * big stone worth 10; 1–5 belong to side 0 (bottom row, left to right) and 7–11 to side 1
 * (top row, right to left), five small stones each.
 *
 * A turn: pick up one of your cells and sow one stone per cell in either direction. Then
 * look at the next cell:
 * - small stones in a villager cell: pick them up and keep sowing;
 * - a mandarin cell with anything in it: the turn ends;
 * - empty, with stones in the cell after: capture those (and keep capturing while the
 *   pattern empty-then-full repeats);
 * - empty twice: the turn ends.
 * When both mandarin cells are empty the game ends and each side takes what is left in its
 * own cells. A side with nothing on its row must put out five of its own stones first
 * (borrowing, as negative points, if it has fewer).
 */

export const OQ_CELLS = 12;
export const OQ_START = 5;
export const BIG_STONE = 10;
export const QUAN = [0, 6] as const;

export interface OanQuanState {
  /** Small stones in each cell. */
  cells: number[];
  /** Is the big stone still in mandarin cell 0 / 6? */
  big: [boolean, boolean];
  /** Points captured (small = 1, big = 10; negative after borrowing). */
  score: [number, number];
  /** The last move: where from, which way, and the cells it captured. */
  last: { cell: number; dir: 1 | -1; captured: number[] } | null;
  /** A side that had to put out stones before this turn (shown once). */
  refilled: 0 | 1 | null;
}

export const oqNew = (): OanQuanState => ({
  cells: Array.from({ length: OQ_CELLS }, (_, i) => (i === 0 || i === 6 ? 0 : OQ_START)),
  big: [true, true],
  score: [0, 0],
  last: null,
  refilled: null,
});

export const oqOwner = (cell: number): 0 | 1 | null =>
  cell >= 1 && cell <= 5 ? 0 : cell >= 7 && cell <= 11 ? 1 : null;
const isQuan = (cell: number) => cell === 0 || cell === 6;
const mod = (n: number) => ((n % OQ_CELLS) + OQ_CELLS) % OQ_CELLS;
const bigAt = (s: { big: [boolean, boolean] }, cell: number) =>
  cell === 0 ? s.big[0] : cell === 6 ? s.big[1] : false;
const count = (s: OanQuanState, cell: number) => s.cells[cell] ?? 0;
const filled = (s: OanQuanState, cell: number) => count(s, cell) > 0 || bigAt(s, cell);

export type OqMove = { cell: number; dir: 1 | -1 };

/**
 * One beat of a move, for replaying it stone by stone: the stones of a cell picked up, one
 * stone dropped into a cell, a cell captured, a row refilled, the rows emptied at the end.
 */
export type OqStep =
  | { kind: 'pick'; cell: number; n: number }
  | { kind: 'drop'; cell: number }
  | { kind: 'capture'; cell: number }
  | { kind: 'refill'; side: 0 | 1 }
  | { kind: 'collect' };
export type OqResult = { state: OanQuanState; winner: 0 | 1 | 'draw' | null };

/** Plays `side`'s move, then readies the board for the other side. Null if not allowed. */
export function oqPlay(
  state: OanQuanState,
  side: 0 | 1,
  move: OqMove,
  /** Filled with the move's steps, in order (to animate it). */
  trace?: OqStep[],
): OqResult | null {
  const { cell, dir } = move;
  if (oqOwner(cell) !== side || (dir !== 1 && dir !== -1)) return null;
  if (count(state, cell) <= 0) return null;
  const s: OanQuanState = {
    cells: state.cells.slice(),
    big: [...state.big] as [boolean, boolean],
    score: [...state.score] as [number, number],
    last: null,
    refilled: null,
  };
  const captured: number[] = [];
  let hand = count(s, cell);
  trace?.push({ kind: 'pick', cell, n: hand });
  s.cells[cell] = 0;
  let pos = cell;
  // Plenty for any real game; stops a bug from spinning forever.
  for (let guard = 0; guard < 500; guard++) {
    while (hand > 0) {
      pos = mod(pos + dir);
      s.cells[pos] = count(s, pos) + 1;
      trace?.push({ kind: 'drop', cell: pos });
      hand -= 1;
    }
    const next = mod(pos + dir);
    if (filled(s, next)) {
      if (isQuan(next)) break;
      hand = count(s, next);
      trace?.push({ kind: 'pick', cell: next, n: hand });
      s.cells[next] = 0;
      pos = next;
      continue;
    }
    // Empty: capture what lies beyond, as long as the pattern repeats.
    let gap = next;
    while (!filled(s, gap)) {
      const prize = mod(gap + dir);
      if (!filled(s, prize)) break;
      s.score[side] += count(s, prize) + (bigAt(s, prize) ? BIG_STONE : 0);
      s.cells[prize] = 0;
      if (prize === 0) s.big[0] = false;
      if (prize === 6) s.big[1] = false;
      captured.push(prize);
      trace?.push({ kind: 'capture', cell: prize });
      gap = mod(prize + dir);
    }
    break;
  }
  s.last = { cell, dir, captured };

  // Both mandarins taken: everyone keeps what is on their own row.
  if (!filled(s, 0) && !filled(s, 6)) {
    trace?.push({ kind: 'collect' });
    for (let i = 1; i < OQ_CELLS; i++) {
      const owner = oqOwner(i);
      if (owner === null) continue;
      s.score[owner] += count(s, i);
      s.cells[i] = 0;
    }
    const [a, b] = s.score;
    return { state: s, winner: a > b ? 0 : b > a ? 1 : 'draw' };
  }

  // The next side's row is empty: it puts out five of its stones (borrowing if short).
  const other = (1 - side) as 0 | 1;
  const row = other === 0 ? [1, 2, 3, 4, 5] : [7, 8, 9, 10, 11];
  if (row.every((i) => s.cells[i] === 0)) {
    for (const i of row) s.cells[i] = 1;
    s.score[other] -= row.length;
    s.refilled = other;
    trace?.push({ kind: 'refill', side: other });
  }
  return { state: s, winner: null };
}

/** Does `side` have a move (always, after a refill; kept for completeness). */
export const oqCanMove = (state: OanQuanState, side: 0 | 1) =>
  state.cells.some((n, i) => n > 0 && oqOwner(i) === side);
