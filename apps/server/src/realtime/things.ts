import {
  type AppleView,
  AREA_WORLDS,
  type AreaId,
  areaAt,
  type Interactable,
  isFree,
  LANTERNS,
  PLAYER_RADIUS,
  type WorldState,
} from '@playground/shared';

/** A tree drops at most one apple per this long. */
export const APPLE_COOLDOWN_MS = 20_000;
/** Apples nobody picks up rot away. */
export const APPLE_LIFETIME_MS = 10 * 60_000;
/** Never more than this many lying around. */
export const MAX_APPLES = 8;

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * The state of an area's things, in memory: which lanterns are lit, who sits where,
 * apples on the ground. Resets when the server restarts, which is fine for a garden.
 */
export class CourtyardThings {
  readonly lanterns: Map<string, boolean>;
  /** Seat id → user id. */
  readonly seats = new Map<string, string>();
  readonly apples = new Map<string, AppleView & { at: number }>();
  private readonly treeReadyAt = new Map<string, number>();
  private appleSeq = 0;

  constructor(
    private readonly now: () => number,
    private readonly random: () => number = Math.random,
    readonly area: AreaId = 'courtyard',
  ) {
    this.lanterns = new Map(LANTERNS.filter((l) => areaAt(l) === area).map((l) => [l.id, true]));
  }

  state(): Omit<WorldState, 'animals' | 'sticks' | 'feeds' | 'teapots' | 'games' | 'focus'> {
    this.expireApples();
    return {
      lanterns: Object.fromEntries(this.lanterns),
      apples: [...this.apples.values()].map(({ at: _, ...a }) => a),
    };
  }

  toggleLantern(id: string): boolean {
    const lit = !this.lanterns.get(id);
    this.lanterns.set(id, lit);
    return lit;
  }

  /** Frees whatever seat this user holds. */
  leaveSeat(userId: string) {
    for (const [seat, who] of this.seats) if (who === userId) this.seats.delete(seat);
  }

  /** A kick: maybe an apple falls, somewhere walkable near the trunk. */
  shakeTree(tree: Interactable): AppleView | undefined {
    const now = this.now();
    this.expireApples();
    if ((this.treeReadyAt.get(tree.id) ?? 0) > now || this.apples.size >= MAX_APPLES) return;
    for (let i = 0; i < 12; i++) {
      const angle = this.random() * Math.PI * 2;
      const d = tree.r + 0.7 + this.random() * 1.0;
      const p = { x: tree.x + Math.cos(angle) * d, z: tree.z + Math.sin(angle) * d };
      if (!isFree(p, PLAYER_RADIUS, AREA_WORLDS[this.area])) continue;
      this.appleSeq += 1;
      const apple = { id: `apple:${this.appleSeq}`, tree: tree.id, x: round(p.x), z: round(p.z) };
      this.apples.set(apple.id, { ...apple, at: now });
      this.treeReadyAt.set(tree.id, now + APPLE_COOLDOWN_MS);
      return apple;
    }
  }

  /** Removes and returns the apple, or undefined if someone got there first. */
  takeApple(id: string): AppleView | undefined {
    this.expireApples();
    const apple = this.apples.get(id);
    if (!apple) return;
    this.apples.delete(id);
    const { at: _, ...view } = apple;
    return view;
  }

  private expireApples() {
    const now = this.now();
    for (const [id, a] of this.apples) if (now - a.at > APPLE_LIFETIME_MS) this.apples.delete(id);
  }
}
