import {
  type ActionError,
  type AreaId,
  areaAt,
  BAU_CUA_BET_MS,
  BAU_CUA_FACES,
  BAU_CUA_MAX_STAKE,
  BAU_CUA_RESULT_MS,
  BAU_CUA_SHAKE_MS,
  BAU_CUA_START,
  BAU_CUA_TOP_UP,
  type BauCuaView,
  caroNew,
  caroPlay,
  type DuelView,
  GAME_TABLES,
  type GameOp,
  type GameSeat,
  type GameView,
  ganhNew,
  ganhPlay,
  oqNew,
  oqPlay,
} from '@playground/shared';

type Outcome = { view: GameView } | { error: ActionError } | null;

/**
 * The game tables of one area (only the play yard has any): who sits where, the boards, and
 * the bầu cua rounds. Every move is checked here; the client only shows the result.
 */
export class GameTables {
  private readonly duels = new Map<string, DuelView>();
  private readonly bauCua = new Map<string, BauCua>();

  constructor(now: () => number, random: () => number, area: AreaId) {
    for (const t of GAME_TABLES) {
      if (areaAt(t) !== area) continue;
      if (t.game === 'baucua') this.bauCua.set(t.id, new BauCua(t.id, now, random));
      else this.duels.set(t.id, freshDuel(t.id, t.game, [null, null]));
    }
  }

  views(): GameView[] {
    return [...this.duels.values(), ...[...this.bauCua.values()].map((b) => b.view())];
  }

  act(who: GameSeat, tableId: string, op: GameOp): Outcome {
    const duel = this.duels.get(tableId);
    if (duel) return this.duelAct(duel, who, op);
    const bc = this.bauCua.get(tableId);
    if (bc) {
      if (op.op !== 'bet') return { error: 'BAD_MOVE' };
      const error = bc.bet(who, op.face, op.amount);
      return error ? { error } : { view: bc.view() };
    }
    return { error: 'GONE' };
  }

  /** Someone left the area: they get up from every table (a game in progress is lost). */
  leave(id: string): GameView[] {
    const changed: GameView[] = [];
    for (const [tableId, d] of this.duels) {
      const side = d.seats.findIndex((s) => s?.id === id);
      if (side < 0) continue;
      const next = getUp(d, side as 0 | 1);
      this.duels.set(tableId, next);
      changed.push(next);
    }
    return changed;
  }

  /** Tết: a red envelope of play points, added to today's bầu cua points. */
  gift(who: GameSeat, points: number): GameView[] {
    return [...this.bauCua.values()].map((b) => {
      b.gift(who, points);
      return b.view();
    });
  }

  /** Bầu cua rounds move on with the clock. */
  tick(): GameView[] {
    const changed: GameView[] = [];
    for (const b of this.bauCua.values()) if (b.tick()) changed.push(b.view());
    return changed;
  }

  private duelAct(d: DuelView, who: GameSeat, op: GameOp): Outcome {
    const mine = d.seats.findIndex((s) => s?.id === who.id);
    switch (op.op) {
      case 'sit': {
        if (mine === op.side) return null;
        if (mine >= 0 || d.seats[op.side]) return { error: 'SEAT_TAKEN' };
        const seats = [...d.seats] as DuelView['seats'];
        seats[op.side] = { id: who.id, name: who.name };
        return this.set({ ...d, seats });
      }
      case 'leave':
        if (mine < 0) return null;
        return this.set(getUp(d, mine as 0 | 1));
      case 'restart':
        if (mine < 0) return { error: 'NOT_YOUR_TURN' };
        if (d.winner === null && d.moves > 0 && d.seats[0] && d.seats[1]) {
          return { error: 'NOT_READY' };
        }
        return this.set(freshDuel(d.id, d.game, d.seats));
      case 'bet':
        return { error: 'BAD_MOVE' };
      default: {
        if (op.op !== d.game) return { error: 'BAD_MOVE' };
        if (d.winner !== null || !d.seats[0] || !d.seats[1] || mine !== d.turn) {
          return { error: 'NOT_YOUR_TURN' };
        }
        const side = d.turn;
        const result =
          d.game === 'caro' && op.op === 'caro'
            ? caroPlay(d.state, side, op.cell)
            : d.game === 'oanquan' && op.op === 'oanquan'
              ? oqPlay(d.state, side, { cell: op.cell, dir: op.dir })
              : d.game === 'ganh' && op.op === 'ganh'
                ? ganhPlay(d.state, side, { from: op.from, to: op.to }, d.moves)
                : null;
        if (!result) return { error: 'BAD_MOVE' };
        return this.set({
          ...d,
          state: result.state,
          winner: result.winner,
          turn: (1 - side) as 0 | 1,
          moves: d.moves + 1,
        } as DuelView);
      }
    }
  }

  private set(d: DuelView): Outcome {
    this.duels.set(d.id, d);
    return { view: d };
  }
}

function freshDuel(id: string, game: DuelView['game'], seats: DuelView['seats']): DuelView {
  const base = { id, seats, turn: 0 as const, winner: null, forfeit: false, moves: 0 };
  switch (game) {
    case 'caro':
      return { ...base, game, state: caroNew() };
    case 'oanquan':
      return { ...base, game, state: oqNew() };
    case 'ganh':
      return { ...base, game, state: ganhNew() };
  }
}

/** `side` gets up; walking out of a game in progress hands it to the other player. */
function getUp(d: DuelView, side: 0 | 1): DuelView {
  const seats = [...d.seats] as DuelView['seats'];
  seats[side] = null;
  const other = (1 - side) as 0 | 1;
  const playing = d.winner === null && d.moves > 0 && !!d.seats[other];
  if (playing) return { ...d, seats, winner: other, forfeit: true };
  // Nobody left at a finished or untouched table: set it up again.
  if (!seats[other]) return freshDuel(d.id, d.game, seats);
  return { ...d, seats };
}

/**
 * Bầu cua cá cọp with play points. The server is the bank: stakes come off your points when
 * you place them; when the bowl is lifted each face pays its stake once per die showing it
 * (and the stake back), or the stake is lost.
 */
class BauCua {
  private phase: BauCuaView['phase'] = 'betting';
  private endsAt: number | null = null;
  private dice: number[] | null = null;
  private readonly bets = new Map<string, { name: string; stakes: number[] }>();
  private readonly points = new Map<string, { name: string; points: number; day: string }>();
  private results: Record<string, number> = {};

  constructor(
    private readonly id: string,
    private readonly now: () => number,
    private readonly random: () => number,
  ) {}

  private wallet(who: GameSeat) {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    let w = this.points.get(who.id);
    if (!w || w.day !== day) {
      w = { name: who.name, points: BAU_CUA_START, day };
      this.points.set(who.id, w);
    }
    w.name = who.name;
    return w;
  }

  gift(who: GameSeat, points: number) {
    this.wallet(who).points += points;
  }

  bet(who: GameSeat, face: number, amount: number): ActionError | null {
    if (this.phase !== 'betting') return 'BETS_CLOSED';
    const w = this.wallet(who);
    const bet = this.bets.get(who.id) ?? { name: who.name, stakes: BAU_CUA_FACES.map(() => 0) };
    const on = bet.stakes[face] ?? 0;
    if (amount === 0) {
      // Take the stake back off the face.
      w.points += on;
      bet.stakes[face] = 0;
    } else {
      // Broke with nothing on the table: a little something to keep playing.
      if (w.points <= 0 && bet.stakes.every((s) => s === 0)) w.points = BAU_CUA_TOP_UP;
      const add = Math.min(amount, BAU_CUA_MAX_STAKE - on);
      if (add <= 0 || w.points < add) return 'NO_POINTS';
      w.points -= add;
      bet.stakes[face] = on + add;
    }
    if (bet.stakes.some((s) => s > 0)) this.bets.set(who.id, bet);
    else this.bets.delete(who.id);
    // The first stake starts the countdown.
    if (this.endsAt === null && this.bets.size > 0) this.endsAt = this.now() + BAU_CUA_BET_MS;
    return null;
  }

  /** True when the round moved on. */
  tick(): boolean {
    if (this.endsAt === null || this.now() < this.endsAt) return false;
    const now = this.now();
    if (this.phase === 'betting') {
      if (this.bets.size === 0) {
        this.endsAt = null;
        return true;
      }
      this.phase = 'shaking';
      this.dice = null;
      this.endsAt = now + BAU_CUA_SHAKE_MS;
    } else if (this.phase === 'shaking') {
      const dice = [0, 1, 2].map(() => Math.floor(this.random() * BAU_CUA_FACES.length));
      this.dice = dice;
      this.results = {};
      for (const [id, bet] of this.bets) {
        const w = this.points.get(id);
        let net = 0;
        bet.stakes.forEach((stake, face) => {
          if (stake <= 0) return;
          const hits = dice.filter((d) => d === face).length;
          if (hits > 0) {
            net += stake * hits;
            if (w) w.points += stake * (hits + 1);
          } else net -= stake;
        });
        this.results[id] = net;
      }
      this.bets.clear();
      this.phase = 'result';
      this.endsAt = now + BAU_CUA_RESULT_MS;
    } else {
      this.phase = 'betting';
      this.endsAt = null;
    }
    return true;
  }

  view(): BauCuaView {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    return {
      id: this.id,
      game: 'baucua',
      phase: this.phase,
      endsAt: this.endsAt,
      dice: this.dice,
      bets: [...this.bets].map(([id, b]) => ({ id, name: b.name, stakes: b.stakes })),
      points: [...this.points]
        .filter(([, w]) => w.day === day)
        .map(([id, w]) => ({ id, name: w.name, points: w.points }))
        .sort((a, b) => b.points - a.points)
        .slice(0, 20),
      results: this.results,
    };
  }
}
