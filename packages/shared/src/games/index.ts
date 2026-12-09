import { z } from 'zod';
import { CARO_SIZE, type CaroState } from './caro';
import { GANH_SIZE, type GanhState } from './ganh';
import { type OanQuanState, OQ_CELLS } from './oanquan';

export * from './caro';
export * from './ganh';
export * from './oanquan';

/** The folk games at the tables in the play yard. */
export const GAME_KINDS = ['oanquan', 'caro', 'ganh', 'baucua'] as const;
export type GameKind = (typeof GAME_KINDS)[number];
/** Two players taking turns. */
export type DuelKind = Exclude<GameKind, 'baucua'>;

/** Bầu cua cá cọp: the six faces of each die, in order. */
export const BAU_CUA_FACES = ['cop', 'bau', 'ga', 'ca', 'cua', 'tom'] as const;
export type BauCuaFace = (typeof BAU_CUA_FACES)[number];
/** Play points (not money): what everyone starts each day with, and a top-up when broke. */
export const BAU_CUA_START = 100;
export const BAU_CUA_TOP_UP = 20;
/** Most points on one face in a round. */
export const BAU_CUA_MAX_STAKE = 50;
/** Bets stay open this long after the first one, then the bowl is lifted. */
export const BAU_CUA_BET_MS = 15_000;
export const BAU_CUA_SHAKE_MS = 2_000;
export const BAU_CUA_RESULT_MS = 6_000;

export interface GameSeat {
  id: string;
  name: string;
}

interface DuelBase {
  id: string;
  /** Side 0 and side 1 (null: free to sit). */
  seats: [GameSeat | null, GameSeat | null];
  /** Whose move it is. */
  turn: 0 | 1;
  /** Over: who won, or a draw. */
  winner: 0 | 1 | 'draw' | null;
  /** Won because the other player left. */
  forfeit: boolean;
  moves: number;
}

export type DuelView =
  | (DuelBase & { game: 'caro'; state: CaroState })
  | (DuelBase & { game: 'oanquan'; state: OanQuanState })
  | (DuelBase & { game: 'ganh'; state: GanhState });

export interface BauCuaView {
  id: string;
  game: 'baucua';
  /** Taking bets, bowl being shaken, or dice showing. */
  phase: 'betting' | 'shaking' | 'result';
  /** When the current phase ends (null: waiting for the first bet). */
  endsAt: number | null;
  /** The three dice (face indices) once lifted. */
  dice: number[] | null;
  /** Everyone's stakes this round, per face. */
  bets: Array<GameSeat & { stakes: number[] }>;
  /** Today's points of everyone who has played, best first. */
  points: Array<GameSeat & { points: number }>;
  /** Won (+) or lost (−) last round, by player id. */
  results: Record<string, number>;
}

export type GameView = DuelView | BauCuaView;

/** What a player does at a game table. */
export const GameOpSchema = z.discriminatedUnion('op', [
  /** Take a free side (duels). */
  z.object({ op: z.literal('sit'), side: z.union([z.literal(0), z.literal(1)]) }),
  /** Get up (a game in progress is lost). */
  z.object({ op: z.literal('leave') }),
  /** Start again once a game is over (either player). */
  z.object({ op: z.literal('restart') }),
  z.object({
    op: z.literal('caro'),
    cell: z
      .number()
      .int()
      .min(0)
      .max(CARO_SIZE * CARO_SIZE - 1),
  }),
  z.object({
    op: z.literal('oanquan'),
    cell: z
      .number()
      .int()
      .min(0)
      .max(OQ_CELLS - 1),
    dir: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({
    op: z.literal('ganh'),
    from: z
      .number()
      .int()
      .min(0)
      .max(GANH_SIZE * GANH_SIZE - 1),
    to: z
      .number()
      .int()
      .min(0)
      .max(GANH_SIZE * GANH_SIZE - 1),
  }),
  /** Bầu cua: add points on a face (or take them all off with `amount` 0). */
  z.object({
    op: z.literal('bet'),
    face: z
      .number()
      .int()
      .min(0)
      .max(BAU_CUA_FACES.length - 1),
    amount: z.number().int().min(0).max(BAU_CUA_MAX_STAKE),
  }),
]);
export type GameOp = z.infer<typeof GameOpSchema>;
