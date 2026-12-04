import {
  type ActionError,
  BITE_DELAY_MS,
  BITE_WINDOW_MS,
  bobberAt,
  type CatchView,
  FISH_INFO,
  type FishingSpot,
  type FishKind,
  type PlayerView,
  pickFish,
  STRIKE_SLACK_MS,
  weighFish,
} from '@playground/shared';

/** Where catches are kept (the database; tests may pass their own). */
export interface FishStore {
  bagCount(userId: string): Promise<number>;
  add(userId: string, species: FishKind, weightG: number): Promise<CatchView>;
  release(userId: string, id: string): Promise<CatchView | null>;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Moving further than this from where you cast reels the line in. */
export const LINE_SLACK_M = 0.3;

/**
 * Lines in the lake. What is on the hook stays here, on the server: the player view only
 * shows the bobber and when it dips.
 */
export class Angling {
  private readonly lines = new Map<
    string,
    { species: FishKind; biteAt: number; window: number; from: { x: number; z: number } }
  >();

  constructor(
    private readonly now: () => number,
    private readonly random: () => number = Math.random,
  ) {}

  /** Line in the water from `spot`. */
  cast(player: PlayerView, spot: FishingSpot) {
    const species = pickFish(this.random);
    const delay = BITE_DELAY_MS.min + this.random() * (BITE_DELAY_MS.max - BITE_DELAY_MS.min);
    const biteAt = Math.round(this.now() + delay);
    this.lines.set(player.id, {
      species,
      biteAt,
      window: BITE_WINDOW_MS[FISH_INFO[species].rarity],
      from: { x: player.x, z: player.z },
    });
    const bobber = bobberAt(spot);
    player.fishing = { spot: spot.id, biteAt, x: round(bobber.x), z: round(bobber.z) };
  }

  /** Strike: the fish on the line, or why not. The line comes out either way. */
  strike(player: PlayerView): { species: FishKind; weightG: number } | ActionError {
    const line = this.lines.get(player.id);
    this.stop(player);
    if (!line) return 'GONE';
    const now = this.now();
    if (now < line.biteAt) return 'TOO_EARLY';
    if (now > line.biteAt + line.window + STRIKE_SLACK_MS) return 'GOT_AWAY';
    return { species: line.species, weightG: weighFish(line.species, this.random) };
  }

  stop(player: PlayerView) {
    this.lines.delete(player.id);
    player.fishing = null;
  }

  /** Walked away from the spot: the line comes in. */
  movedAway(player: PlayerView): boolean {
    const line = this.lines.get(player.id);
    if (!line) return false;
    return Math.hypot(player.x - line.from.x, player.z - line.from.z) > LINE_SLACK_M;
  }

  /** Lines whose fish got away unnoticed (ids). */
  missed(): string[] {
    const now = this.now();
    const gone: string[] = [];
    for (const [id, line] of this.lines) {
      if (now > line.biteAt + line.window + STRIKE_SLACK_MS) gone.push(id);
    }
    return gone;
  }

  forget(userId: string) {
    this.lines.delete(userId);
  }
}
