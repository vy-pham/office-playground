import {
  type ActionError,
  COFFEE,
  COFFEE_DRIP_MS,
  type PlayerView,
  SIPS,
  TEA,
  TEA_CUPS_PER_POT,
  TEA_STEEP_MS,
  TEA_TABLES,
  TEAPOT_LIFETIME_MS,
  type TeapotView,
} from '@playground/shared';

/**
 * The tea house: pots of tea on the table, and the drinks in people's hands (kept on the
 * player views: `holding` says what it is, `cup` how much is left and when it is ready).
 * In memory, like the rest of the courtyard.
 */
export class TeaHouse {
  /** Table id → pot, with when it was brewed (to clear away cold ones). */
  private readonly pots = new Map<string, TeapotView & { brewedAt: number }>();

  constructor(private readonly now: () => number) {}

  /** Table id → pot. */
  state(): Record<string, TeapotView> {
    this.clearCold();
    return Object.fromEntries(
      [...this.pots].map(([id, { readyAt, cups }]) => [id, { readyAt, cups }]),
    );
  }

  /** Pots that went cold since the last call (to tell everyone they are gone). */
  clearCold(): string[] {
    const now = this.now();
    const gone: string[] = [];
    for (const [id, pot] of this.pots) {
      if (now - pot.brewedAt > TEAPOT_LIFETIME_MS) {
        this.pots.delete(id);
        gone.push(id);
      }
    }
    return gone;
  }

  /** A fresh pot for the table (there is one table; the stove serves it). */
  brewTea(player: PlayerView): { table: string; pot: TeapotView } | ActionError {
    const table = TEA_TABLES[0]?.id;
    if (!table) return 'GONE';
    if (player.holding) return 'HANDS_FULL';
    this.clearCold();
    if (this.pots.has(table)) return 'POT_FULL';
    const now = this.now();
    const pot = { readyAt: now + TEA_STEEP_MS, cups: TEA_CUPS_PER_POT };
    this.pots.set(table, { ...pot, brewedAt: now });
    return { table, pot };
  }

  /** A cup from the pot on `table`. Returns what is left in the pot (null: it is empty). */
  pourTea(player: PlayerView, table: string): TeapotView | null | ActionError {
    this.clearCold();
    const pot = this.pots.get(table);
    if (!pot) return 'POT_EMPTY';
    const now = this.now();
    if (now < pot.readyAt) return 'NOT_READY';
    if (player.holding) return 'HANDS_FULL';
    player.holding = TEA;
    player.cup = { kind: TEA, readyAt: now, sips: SIPS.tea };
    pot.cups -= 1;
    if (pot.cups <= 0) {
      this.pots.delete(table);
      return null;
    }
    return { readyAt: pot.readyAt, cups: pot.cups };
  }

  /** A phin over a glass: it drips for a while before it can be drunk. */
  brewCoffee(player: PlayerView): ActionError | undefined {
    if (player.holding) return 'HANDS_FULL';
    player.holding = COFFEE;
    player.cup = { kind: COFFEE, readyAt: this.now() + COFFEE_DRIP_MS, sips: SIPS.coffee };
  }

  /** One sip; the last one empties the cup. */
  drink(player: PlayerView): ActionError | undefined {
    const cup = player.cup;
    if (!cup || !player.holding) return 'GONE';
    if (this.now() < cup.readyAt) return 'NOT_READY';
    cup.sips -= 1;
    if (cup.sips <= 0) putDown(player);
  }
}

/** Sets the drink aside (or it is gone): hands free again. */
export function putDown(player: PlayerView) {
  player.holding = null;
  player.cup = null;
}
