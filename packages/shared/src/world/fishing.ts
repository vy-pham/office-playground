import type { Vec2 } from './collision';
import { COURTYARD_PROPS, LAKE } from './courtyard';
import { distanceToWater } from './interactions';

/**
 * Fishing at the lotus lake: cast from a fishing spot, wait for a bite, then strike in time.
 *
 * The server picks the fish and when it bites; the bobber dips at `biteAt` for everyone.
 * Striking within the fish's window catches it (rarer fish give less time). Catches go in
 * your bag (stored), and can be let go back into the water. The board ranks the heaviest
 * catch per person and who caught most this week.
 */

export const FISH_KINDS = ['ro', 'diec', 'tre', 'chep', 'tram', 'koi', 'vang', 'chepVang'] as const;
export type FishKind = (typeof FISH_KINDS)[number];
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export const FISH_INFO: Record<
  FishKind,
  { rarity: Rarity; chance: number; minG: number; maxG: number; color: string }
> = {
  ro: { rarity: 'common', chance: 30, minG: 80, maxG: 450, color: '#7d8a6a' },
  diec: { rarity: 'common', chance: 24, minG: 100, maxG: 600, color: '#b5b8a6' },
  tre: { rarity: 'uncommon', chance: 12, minG: 200, maxG: 1800, color: '#4f4a45' },
  chep: { rarity: 'uncommon', chance: 15, minG: 500, maxG: 4000, color: '#a8874f' },
  tram: { rarity: 'rare', chance: 8, minG: 1200, maxG: 7000, color: '#6e7b5c' },
  koi: { rarity: 'rare', chance: 7, minG: 300, maxG: 3000, color: '#e8743b' },
  vang: { rarity: 'rare', chance: 3.5, minG: 50, maxG: 250, color: '#f2b233' },
  chepVang: { rarity: 'legendary', chance: 0.5, minG: 3000, maxG: 9000, color: '#f5c542' },
};

/** How long after the bite you have to strike (ms). */
export const BITE_WINDOW_MS: Record<Rarity, number> = {
  common: 1200,
  uncommon: 1000,
  rare: 800,
  legendary: 650,
};
/** Extra time allowed for the network (ms). */
export const STRIKE_SLACK_MS = 300;
/** A bite comes this long after casting (ms). */
export const BITE_DELAY_MS = { min: 3000, max: 10000 } as const;
/** Fish you can keep before letting some go. */
export const BAG_SIZE = 20;
/** How close to the water (m) you must be to let a fish go. */
export const RELEASE_REACH = 2.5;
/** How far out the bobber lands (m). */
export const CAST_DISTANCE = 2.6;

/** Someone's line in the water. */
export interface FishingView {
  spot: string;
  /** When the bobber dips (epoch ms, server clock). */
  biteAt: number;
  /** The bobber. */
  x: number;
  z: number;
}

/** A fish in a bag (or the one just caught / let go). */
export interface CatchView {
  id: string;
  species: FishKind;
  weightG: number;
  caughtAt: string;
}

export interface BagResponse {
  fish: CatchView[];
  size: number;
}

export interface LeaderboardResponse {
  /** Each person's heaviest catch, heaviest first. */
  heaviest: Array<{
    userId: string;
    name: string;
    species: FishKind;
    weightG: number;
    caughtAt: string;
  }>;
  /** Most fish caught in the last 7 days. */
  mostThisWeek: Array<{ userId: string; name: string; count: number }>;
}

/** A species by chance (`random` in [0, 1)). */
export function pickFish(random: () => number): FishKind {
  const total = FISH_KINDS.reduce((sum, k) => sum + FISH_INFO[k].chance, 0);
  let r = random() * total;
  for (const k of FISH_KINDS) {
    r -= FISH_INFO[k].chance;
    if (r < 0) return k;
  }
  return 'ro';
}

/** A weight for one of these (grams): small ones are common, big ones a story to tell. */
export function weighFish(kind: FishKind, random: () => number): number {
  const { minG, maxG } = FISH_INFO[kind];
  return Math.round(minG + (maxG - minG) * random() ** 2.2);
}

/** Where a line cast from `spot` lands. */
export const bobberAt = (spot: { x: number; z: number; facing: number }): Vec2 => ({
  x: spot.x + Math.sin(spot.facing) * CAST_DISTANCE,
  z: spot.z + Math.cos(spot.facing) * CAST_DISTANCE,
});

const lake = COURTYARD_PROPS.find((p) => p.kind === 'lake') ? LAKE : null;

/** How far `p` is from the lake's water (0 on it). */
export function distanceToLake(p: Vec2): number {
  if (!lake) return Number.POSITIVE_INFINITY;
  const dx = Math.max(lake.x - lake.w / 2 - p.x, 0, p.x - (lake.x + lake.w / 2));
  const dz = Math.max(lake.z - lake.d / 2 - p.z, 0, p.z - (lake.z + lake.d / 2));
  return Math.hypot(dx, dz);
}

/** Close enough to the lake or the courtyard pond to let a fish go. */
export const nearWater = (p: Vec2) =>
  Math.min(distanceToLake(p), distanceToWater(p)) <= RELEASE_REACH;

/** "2,3 kg" or "450 g". */
export function formatWeight(g: number, locale: 'vi' | 'en' = 'vi'): string {
  if (g < 1000) return `${g} g`;
  const kg = (g / 1000).toFixed(g < 10_000 ? 1 : 0);
  return `${locale === 'vi' ? kg.replace('.', ',') : kg} kg`;
}
