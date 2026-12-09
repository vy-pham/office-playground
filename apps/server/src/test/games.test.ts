import {
  BAU_CUA_BET_MS,
  BAU_CUA_RESULT_MS,
  BAU_CUA_SHAKE_MS,
  BAU_CUA_START,
  type BauCuaView,
  type DuelView,
  GAME_TABLES,
  type GameView,
} from '@playground/shared';
import { describe, expect, it } from 'vitest';
import { GameTables } from '../realtime/games';

const table = (game: string) => {
  const t = GAME_TABLES.find((x) => x.game === game);
  if (!t) throw new Error(`no ${game} table`);
  return t.id;
};
const an = { id: 'an', name: 'An' };
const binh = { id: 'binh', name: 'Bình' };

function setup(random = () => 0) {
  let now = Date.parse('2026-12-09T08:00:00Z');
  const games = new GameTables(() => now, random, 'games');
  return {
    games,
    later: (ms: number) => {
      now += ms;
    },
  };
}
const view = (out: unknown) => {
  if (!out || typeof out !== 'object' || !('view' in out)) throw new Error(JSON.stringify(out));
  return (out as { view: GameView }).view;
};

describe('game tables', () => {
  it('there are four tables in the play yard and none elsewhere', () => {
    expect(
      setup()
        .games.views()
        .map((v) => v.game)
        .sort(),
    ).toEqual(['baucua', 'caro', 'ganh', 'oanquan']);
    expect(new GameTables(Date.now, Math.random, 'courtyard').views()).toEqual([]);
  });

  it('two players sit, take turns, and the first to five wins', () => {
    const { games } = setup();
    const id = table('caro');
    view(games.act(an, id, { op: 'sit', side: 0 }));
    // A side is one person; you cannot take both.
    expect(games.act(binh, id, { op: 'sit', side: 0 })).toEqual({ error: 'SEAT_TAKEN' });
    expect(games.act(an, id, { op: 'sit', side: 1 })).toEqual({ error: 'SEAT_TAKEN' });
    // No moves before the other seat is taken.
    expect(games.act(an, id, { op: 'caro', cell: 0 })).toEqual({ error: 'NOT_YOUR_TURN' });
    view(games.act(binh, id, { op: 'sit', side: 1 }));
    expect(games.act(binh, id, { op: 'caro', cell: 0 })).toEqual({ error: 'NOT_YOUR_TURN' });
    let v: DuelView | null = null;
    for (let i = 0; i < 5; i++) {
      v = view(games.act(an, id, { op: 'caro', cell: i })) as DuelView;
      if (i < 4) {
        expect(games.act(binh, id, { op: 'caro', cell: i })).toEqual({ error: 'BAD_MOVE' });
        view(games.act(binh, id, { op: 'caro', cell: 30 + i }));
      }
    }
    expect(v?.winner).toBe(0);
    expect(games.act(binh, id, { op: 'caro', cell: 60 })).toEqual({ error: 'NOT_YOUR_TURN' });
    // Either player starts a new game.
    const fresh = view(games.act(binh, id, { op: 'restart' })) as DuelView;
    expect(fresh).toMatchObject({ winner: null, moves: 0, turn: 0 });
  });

  it('getting up in the middle of a game hands it to the other player', () => {
    const { games } = setup();
    const id = table('oanquan');
    view(games.act(an, id, { op: 'sit', side: 0 }));
    view(games.act(binh, id, { op: 'sit', side: 1 }));
    view(games.act(an, id, { op: 'oanquan', cell: 5, dir: 1 }));
    expect(games.act(binh, id, { op: 'restart' })).toEqual({ error: 'NOT_READY' });
    const [left] = games.leave('an') as DuelView[];
    expect(left).toMatchObject({ winner: 1, forfeit: true });
    expect(left?.seats[0]).toBeNull();
  });

  it('bầu cua: stakes come off your points, the bowl is lifted, hits pay', () => {
    // Every die shows face 0 (cọp).
    const { games, later } = setup(() => 0);
    const id = table('baucua');
    let v = view(games.act(an, id, { op: 'bet', face: 0, amount: 10 })) as BauCuaView;
    expect(v.endsAt).not.toBeNull();
    v = view(games.act(binh, id, { op: 'bet', face: 3, amount: 20 })) as BauCuaView;
    expect(v.points.find((p) => p.id === 'an')?.points).toBe(BAU_CUA_START - 10);
    // Up to 50 on a face; more than you have left is refused.
    const big = view(games.act(an, id, { op: 'bet', face: 1, amount: 50 })) as BauCuaView;
    expect(big.bets.find((b) => b.id === 'an')?.stakes).toEqual([10, 50, 0, 0, 0, 0]);
    expect(games.act(an, id, { op: 'bet', face: 2, amount: 50 })).toEqual({ error: 'NO_POINTS' });
    // Changed your mind: take it off again.
    view(games.act(an, id, { op: 'bet', face: 1, amount: 0 }));

    later(BAU_CUA_BET_MS);
    expect((games.tick()[0] as BauCuaView).phase).toBe('shaking');
    expect(games.act(an, id, { op: 'bet', face: 0, amount: 5 })).toEqual({ error: 'BETS_CLOSED' });
    later(BAU_CUA_SHAKE_MS);
    const result = games.tick()[0] as BauCuaView;
    expect(result.dice).toEqual([0, 0, 0]);
    // Three dice on cọp: 10 × 3 won (and the 10 back); Bình's 20 on cá is lost.
    expect(result.results).toEqual({ an: 30, binh: -20 });
    expect(result.points.map((p) => [p.id, p.points])).toEqual([
      ['an', BAU_CUA_START + 30],
      ['binh', BAU_CUA_START - 20],
    ]);
    later(BAU_CUA_RESULT_MS);
    expect((games.tick()[0] as BauCuaView).phase).toBe('betting');
  });
});
