/**
 * Hiên trà: brew a pot of tea for the table, or a phin coffee for yourself, and drink it.
 *
 * A pot is brewed at the stove and set on the table; once it has steeped anyone can pour a
 * cup (seated at the table too). A phin coffee drips in your hands for a while before it
 * can be drunk. Each drink is a few sips; the server keeps the counts and the timers.
 */

/** `holding` values for a cup of tea and a glass of phin coffee. */
export const TEA = 'tea';
export const COFFEE = 'coffee';
export type DrinkKind = typeof TEA | typeof COFFEE;

export const isDrink = (holding: string | null | undefined): holding is DrinkKind =>
  holding === TEA || holding === COFFEE;

/** How long a fresh pot steeps before it can be poured (ms). */
export const TEA_STEEP_MS = 8_000;
/** Cups in a pot. */
export const TEA_CUPS_PER_POT = 6;
/** A pot nobody finishes goes cold and is cleared away after this long (ms). */
export const TEAPOT_LIFETIME_MS = 20 * 60_000;
/** How long the phin drips before the coffee is ready (ms). */
export const COFFEE_DRIP_MS = 20_000;
/** Sips in a cup. */
export const SIPS: Record<DrinkKind, number> = { tea: 3, coffee: 4 };

/** A pot of tea on a table. Times are epoch ms on the server's clock. */
export interface TeapotView {
  /** When it has steeped. */
  readyAt: number;
  /** Cups left to pour. */
  cups: number;
}

/** The drink in someone's hands. */
export interface CupView {
  kind: DrinkKind;
  /** When it can be drunk (a phin still dripping until then). */
  readyAt: number;
  sips: number;
}
