import { describe, expect, it } from 'vitest';
import { CARO_SIZE, caroNew, caroPlay } from './caro';
import { GANH_SIZE, type GanhState, ganhNew, ganhPlay, ganhStep } from './ganh';
import { type OqStep, oqNew, oqPlay } from './oanquan';

describe('cờ caro', () => {
  it('five in a row wins, a taken cell is refused', () => {
    let s = caroNew();
    for (let i = 0; i < 4; i++) {
      s = (caroPlay(s, 0, 7 * CARO_SIZE + i) ?? fail()).state;
      s = (caroPlay(s, 1, 9 * CARO_SIZE + i) ?? fail()).state;
    }
    expect(caroPlay(s, 0, 7 * CARO_SIZE)).toBeNull();
    const r = caroPlay(s, 0, 7 * CARO_SIZE + 4) ?? fail();
    expect(r.winner).toBe(0);
    expect(r.state.line).toHaveLength(5);
  });

  it('diagonals count too', () => {
    let s = caroNew();
    let r = null;
    for (let i = 0; i < 5; i++) {
      r = caroPlay(s, 1, (2 + i) * CARO_SIZE + (10 - i)) ?? fail();
      s = r.state;
    }
    expect(r?.winner).toBe(1);
  });
});

describe('ô ăn quan', () => {
  it('sows, picks up the next cell, and captures across an empty one', () => {
    // Cell 5 rightwards: 6..10 get a stone each, then 11 is picked up and sown round to 4;
    // 5 is empty, so the mandarin cell 6 (1 small + the big stone) is captured.
    const r = oqPlay(oqNew(), 0, { cell: 5, dir: 1 }) ?? fail();
    expect(r.winner).toBeNull();
    expect(r.state.score).toEqual([11, 0]);
    expect(r.state.big).toEqual([true, false]);
    expect(r.state.last?.captured).toEqual([6]);
    expect(r.state.cells).toEqual([1, 6, 6, 6, 6, 0, 0, 6, 6, 6, 6, 0]);
  });

  it('traces the move stone by stone, ending on the same board', () => {
    const steps: OqStep[] = [];
    const r = oqPlay(oqNew(), 0, { cell: 5, dir: 1 }, steps) ?? fail();
    expect(steps.map((x) => x.kind).join(',')).toBe(
      'pick,drop,drop,drop,drop,drop,pick,drop,drop,drop,drop,drop,capture',
    );
    // Replaying the steps on the old board gives the new one.
    const cells = oqNew().cells;
    for (const step of steps) {
      if (step.kind === 'pick' || step.kind === 'capture') cells[step.cell] = 0;
      if (step.kind === 'drop') cells[step.cell] = (cells[step.cell] ?? 0) + 1;
    }
    expect(cells).toEqual(r.state.cells);
  });

  it('only your own non-empty cells can be played', () => {
    expect(oqPlay(oqNew(), 0, { cell: 7, dir: 1 })).toBeNull();
    expect(oqPlay(oqNew(), 1, { cell: 0, dir: 1 })).toBeNull();
  });

  it('a mandarin cell next stops the turn; an empty gap then a stone stops it too', () => {
    const s = oqNew();
    s.cells = [0, 0, 1, 0, 0, 3, 0, 0, 0, 0, 0, 0];
    s.big = [true, false];
    // 2 leftwards: the stone lands in 1, and next is mandarin 0 (its big stone): stop.
    expect((oqPlay(s, 0, { cell: 2, dir: -1 }) ?? fail()).state.cells[1]).toBe(1);
    // 2 rightwards: into 3; 4 is empty and 5 has stones: captured.
    const r = oqPlay(s, 0, { cell: 2, dir: 1 }) ?? fail();
    expect(r.state.last?.captured).toEqual([5]);
    // Side 1's row is empty, so it puts out five of its own (borrowed) stones.
    expect(r.state.score).toEqual([3, -5]);
  });

  it('ends when both mandarins are gone; rows go to their owners', () => {
    const s = oqNew();
    s.cells = [0, 0, 0, 1, 0, 3, 0, 0, 0, 0, 0, 0];
    s.big = [true, false];
    // 3 leftwards: into 2; 1 is empty and mandarin 0 still has its big stone: captured.
    const end = oqPlay(s, 0, { cell: 3, dir: -1 }) ?? fail();
    expect(end.state.last?.captured).toEqual([0]);
    // 10 for the big stone, then the 1 + 3 left on side 0's row.
    expect(end.state.score).toEqual([14, 0]);
    expect(end.winner).toBe(0);
  });

  it('an empty row is refilled from the score before its turn', () => {
    const s = oqNew();
    s.cells = [3, 1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0];
    s.score = [0, 2];
    // Side 0 moves 1 → 2; next 3 empty, 4 empty: ends. Side 1's row is empty: refilled.
    const r = oqPlay(s, 0, { cell: 1, dir: 1 }) ?? fail();
    expect(r.state.refilled).toBe(1);
    expect(r.state.cells.slice(7)).toEqual([1, 1, 1, 1, 1]);
    expect(r.state.score[1]).toBe(-3);
  });
});

describe('cờ gánh', () => {
  const at = (r: number, c: number) => r * GANH_SIZE + c;
  const empty = (): GanhState => ({ cells: Array(GANH_SIZE * GANH_SIZE).fill(-1), last: null });

  it('starts with eight pieces each; diagonals only from even points', () => {
    const s = ganhNew();
    expect(s.cells.filter((v) => v === 0)).toHaveLength(8);
    expect(s.cells.filter((v) => v === 1)).toHaveLength(8);
    expect(ganhStep(at(0, 1), 1, 1)).toBeNull();
    expect(ganhStep(at(0, 0), 1, 1)).toBe(at(1, 1));
  });

  it('gánh turns both enemies either side of where you land', () => {
    const s = empty();
    s.cells[at(3, 2)] = 0;
    s.cells[at(2, 1)] = 1;
    s.cells[at(2, 3)] = 1;
    s.cells[at(0, 0)] = 1;
    const r = ganhPlay(s, 0, { from: at(3, 2), to: at(2, 2) }) ?? fail();
    expect(r.state.last?.turned.sort()).toEqual([at(2, 1), at(2, 3)].sort());
    expect(r.state.cells[at(2, 1)]).toBe(0);
    expect(r.winner).toBeNull();
  });

  it('chẹt turns an enemy squeezed against one of yours', () => {
    const s = empty();
    s.cells[at(0, 2)] = 0;
    s.cells[at(2, 2)] = 1;
    s.cells[at(3, 2)] = 0;
    s.cells[at(4, 4)] = 1;
    const r = ganhPlay(s, 0, { from: at(0, 2), to: at(1, 2) }) ?? fail();
    expect(r.state.last?.turned).toEqual([at(2, 2)]);
  });

  it('taking the last enemy piece wins; moves must follow a line to an empty point', () => {
    const s = empty();
    s.cells[at(3, 2)] = 0;
    s.cells[at(2, 1)] = 1;
    s.cells[at(2, 3)] = 1;
    expect(ganhPlay(s, 0, { from: at(3, 2), to: at(1, 2) })).toBeNull();
    expect(ganhPlay(s, 0, { from: at(3, 2), to: at(2, 1) })).toBeNull();
    expect((ganhPlay(s, 0, { from: at(3, 2), to: at(2, 2) }) ?? fail()).winner).toBe(0);
  });
});

function fail(): never {
  throw new Error('move refused');
}
