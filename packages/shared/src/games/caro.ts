/**
 * Cờ caro (gomoku): two players take turns putting a mark on a 15×15 board; five in a row
 * (across, down or diagonal) wins. A full board is a draw.
 */

export const CARO_SIZE = 15;

export interface CaroState {
  /** Row by row: -1 empty, 0 or 1 whose mark. */
  cells: number[];
  /** The last cell played (highlighted). */
  last: number | null;
  /** The winning five, once there is one. */
  line: number[] | null;
}

export const caroNew = (): CaroState => ({
  cells: Array(CARO_SIZE * CARO_SIZE).fill(-1),
  last: null,
  line: null,
});

export type CaroResult = { state: CaroState; winner: 0 | 1 | 'draw' | null };

/** Puts `side`'s mark on `cell`; null if the cell is taken or off the board. */
export function caroPlay(state: CaroState, side: 0 | 1, cell: number): CaroResult | null {
  if (!Number.isInteger(cell) || cell < 0 || cell >= state.cells.length) return null;
  if (state.cells[cell] !== -1 || state.line) return null;
  const cells = state.cells.slice();
  cells[cell] = side;
  const line = fiveFrom(cells, cell, side);
  const full = cells.every((c) => c !== -1);
  return {
    state: { cells, last: cell, line },
    winner: line ? side : full ? 'draw' : null,
  };
}

/** The run of five or more through `cell` (its first five), if any. */
function fiveFrom(cells: number[], cell: number, side: number): number[] | null {
  const r0 = Math.floor(cell / CARO_SIZE);
  const c0 = cell % CARO_SIZE;
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ] as const) {
    const run = [cell];
    for (const k of [1, -1]) {
      let r = r0 + dr * k;
      let c = c0 + dc * k;
      while (
        r >= 0 &&
        r < CARO_SIZE &&
        c >= 0 &&
        c < CARO_SIZE &&
        cells[r * CARO_SIZE + c] === side
      ) {
        run.push(r * CARO_SIZE + c);
        r += dr * k;
        c += dc * k;
      }
    }
    if (run.length >= 5) return run.sort((a, b) => a - b).slice(0, 5);
  }
  return null;
}
