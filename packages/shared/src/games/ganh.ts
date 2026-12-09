/**
 * Cờ gánh. A 5×5 grid of points joined across, down and — from every point whose row + column
 * is even — diagonally. Each side has 8 pieces: side 0 along the bottom row, both ends of the
 * row above and the right end of the middle row; side 1 mirrors it at the top.
 *
 * A turn moves one piece one step along a line to an empty point. Then, around that point:
 * - gánh: two enemy pieces on either side of it in a line both turn into yours;
 * - chẹt: an enemy piece next to it with one of yours right behind turns into yours.
 * Whoever loses all their pieces, or cannot move, loses. 150 moves without that is a draw.
 */

export const GANH_SIZE = 5;
export const GANH_MAX_MOVES = 150;

export interface GanhState {
  /** Row by row (row 0 at the top): -1 empty, 0 or 1. */
  cells: number[];
  /** The last move, and the pieces it turned. */
  last: { from: number; to: number; turned: number[] } | null;
}

export function ganhNew(): GanhState {
  const cells = Array(GANH_SIZE * GANH_SIZE).fill(-1);
  const put = (r: number, c: number, side: number) => {
    cells[r * GANH_SIZE + c] = side;
  };
  for (let c = 0; c < GANH_SIZE; c++) {
    put(4, c, 0);
    put(0, c, 1);
  }
  put(3, 0, 0);
  put(3, 4, 0);
  put(2, 4, 0);
  put(1, 0, 1);
  put(1, 4, 1);
  put(2, 0, 1);
  return { cells, last: null };
}

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;

const inside = (r: number, c: number) => r >= 0 && r < GANH_SIZE && c >= 0 && c < GANH_SIZE;

/** The point one step from `p` in direction `d`, if a line joins them. */
export function ganhStep(p: number, dr: number, dc: number): number | null {
  const r = Math.floor(p / GANH_SIZE);
  const c = p % GANH_SIZE;
  if (dr !== 0 && dc !== 0 && (r + c) % 2 !== 0) return null;
  const nr = r + dr;
  const nc = c + dc;
  return inside(nr, nc) ? nr * GANH_SIZE + nc : null;
}

/** Points joined to `p` by a line. */
export const ganhNeighbours = (p: number) =>
  DIRS.flatMap(([dr, dc]) => {
    const q = ganhStep(p, dr, dc);
    return q === null ? [] : [q];
  });

export const ganhCanMove = (state: GanhState, side: 0 | 1) =>
  state.cells.some((v, p) => v === side && ganhNeighbours(p).some((q) => state.cells[q] === -1));

export type GanhMove = { from: number; to: number };
export type GanhResult = { state: GanhState; winner: 0 | 1 | 'draw' | null };

export function ganhPlay(
  state: GanhState,
  side: 0 | 1,
  move: GanhMove,
  moves = 0,
): GanhResult | null {
  const { from, to } = move;
  if (state.cells[from] !== side || state.cells[to] !== -1) return null;
  if (!ganhNeighbours(from).includes(to)) return null;
  const cells = state.cells.slice();
  cells[from] = -1;
  cells[to] = side;
  const enemy = 1 - side;
  const turned = new Set<number>();
  // Gánh: enemies on both sides of the point, along a line through it.
  for (const [dr, dc] of DIRS.filter((_, i) => i % 2 === 0)) {
    const a = ganhStep(to, dr, dc);
    const b = ganhStep(to, -dr, -dc);
    if (a !== null && b !== null && cells[a] === enemy && cells[b] === enemy) {
      turned.add(a);
      turned.add(b);
    }
  }
  // Chẹt: an enemy next to it with one of ours right behind.
  for (const [dr, dc] of DIRS) {
    const q = ganhStep(to, dr, dc);
    if (q === null || cells[q] !== enemy) continue;
    const r = ganhStep(q, dr, dc);
    if (r !== null && cells[r] === side) turned.add(q);
  }
  for (const p of turned) cells[p] = side;
  const next: GanhState = { cells, last: { from, to, turned: [...turned] } };
  const enemyLeft = cells.some((v) => v === enemy);
  if (!enemyLeft || !ganhCanMove(next, enemy as 0 | 1)) return { state: next, winner: side };
  return { state: next, winner: moves + 1 >= GANH_MAX_MOVES ? 'draw' : null };
}
