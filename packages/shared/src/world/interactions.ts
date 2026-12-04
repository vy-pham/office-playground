import type { Vec2 } from './collision';
import { COURTYARD_BOUNDS, COURTYARD_PROPS, type Prop } from './courtyard';

/**
 * Things in the courtyard you can use, derived from the layout so they always sit where the
 * scenery is drawn. The server checks every action against this data (range, seat taken);
 * the client uses it for prompts and click targets.
 */

export type InteractableKind =
  | 'seat'
  | 'lantern'
  | 'tree'
  | 'apple'
  | 'stick'
  | 'dog'
  | 'cat'
  | 'nest';

export const ACTION_IDS = [
  'sit',
  'toggle',
  'hug',
  'pickLeaf',
  'kick',
  'pickApple',
  'pickStick',
  'throwStick',
  'petDog',
  'pickCat',
  'shooCat',
  'putCat',
  'takeSeeds',
  'throwSeeds',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** What you can do to each kind of thing (throwing and putting down are about what you hold). */
export const ACTIONS: Record<InteractableKind, ActionId[]> = {
  seat: ['sit'],
  lantern: ['toggle'],
  tree: ['hug', 'pickLeaf', 'kick'],
  apple: ['pickApple'],
  stick: ['pickStick'],
  dog: ['petDog'],
  cat: ['pickCat', 'shooCat'],
  nest: ['takeSeeds'],
};

/** What is held for a `holding` value: a stick or cat id, or a handful of birdseed. */
export const SEEDS = 'seeds';

/** Things that move or come and go: matched by id prefix, not in the static list. */
export const isDynamicKind = (kind: InteractableKind) =>
  kind === 'apple' || kind === 'stick' || kind === 'dog' || kind === 'cat';

/** How close (m, from the thing's centre or trunk surface) the player must be to use it. */
export const REACH: Record<InteractableKind, number> = {
  seat: 1.3,
  lantern: 1.5,
  tree: 1.1,
  apple: 1.1,
  stick: 1.1,
  dog: 1.4,
  cat: 1.3,
  nest: 1.3,
};

export interface Interactable {
  id: string;
  kind: InteractableKind;
  x: number;
  z: number;
  /** Solid radius (tree trunks): reach is measured from its surface. */
  r: number;
}

export interface SeatSpot extends Interactable {
  kind: 'seat';
  /** The bench's index and the unit vector across it (one of the two sides it can face). */
  bench: number;
  normal: Vec2;
}

export interface AppleView {
  id: string;
  /** The tree it fell from. */
  tree: string;
  x: number;
  z: number;
}

type BenchProp = Extract<Prop, { kind: 'bench' }>;
type TreeProp = Extract<Prop, { kind: 'tree' }>;

const BENCHES = COURTYARD_PROPS.filter((p): p is BenchProp => p.kind === 'bench');

/** Two places on each bench, half a metre either side of the middle. */
export const SEATS: SeatSpot[] = BENCHES.flatMap((b, bench) => {
  const along = b.rot === 0 ? { x: 1, z: 0 } : { x: 0, z: 1 };
  const normal = b.rot === 0 ? { x: 0, z: 1 } : { x: 1, z: 0 };
  return [-0.5, 0.5].map((offset, slot) => ({
    id: `seat:${bench}:${slot}`,
    kind: 'seat' as const,
    x: b.x + along.x * offset,
    z: b.z + along.z * offset,
    r: 0,
    bench,
    normal,
  }));
});

export const LANTERNS: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'lantern' ? [p] : [],
).map((p, i) => ({ id: `lantern:${i}`, kind: 'lantern' as const, x: p.x, z: p.z, r: 0 }));

/** Only trees inside the walls can be reached; the forest outside is scenery. */
export const TREES: Array<Interactable & { scale: number }> = COURTYARD_PROPS.filter(
  (p): p is TreeProp =>
    p.kind === 'tree' &&
    p.x > COURTYARD_BOUNDS.minX &&
    p.x < COURTYARD_BOUNDS.maxX &&
    p.z > COURTYARD_BOUNDS.minZ &&
    p.z < COURTYARD_BOUNDS.maxZ,
).map((p, i) => ({
  id: `tree:${i}`,
  kind: 'tree' as const,
  x: p.x,
  z: p.z,
  r: 0.45 * p.scale,
  scale: p.scale,
}));

export const NESTS: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'nest' ? [p] : [],
).map((p, i) => ({ id: `nest:${i}`, kind: 'nest' as const, x: p.x, z: p.z, r: 0 }));

const STATIC: Interactable[] = [...SEATS, ...LANTERNS, ...TREES, ...NESTS];
const BY_ID = new Map(STATIC.map((i) => [i.id, i]));

export const interactableById = (id: string) => BY_ID.get(id);

/** Lantern id for a lantern prop's position (the scenery only knows positions). */
export const lanternIdAt = (x: number, z: number) =>
  LANTERNS.find((l) => l.x === x && l.z === z)?.id;
export const treeIdAt = (x: number, z: number) => TREES.find((t) => t.x === x && t.z === z)?.id;

/** Distance from `p` to the usable edge of `thing` (≤ 0 means touching). */
export const distanceTo = (p: Vec2, thing: Interactable) =>
  Math.hypot(p.x - thing.x, p.z - thing.z) - thing.r;

export const inReach = (p: Vec2, thing: Interactable, slack = 0) =>
  distanceTo(p, thing) <= REACH[thing.kind] + slack;

/**
 * The closest usable thing within reach of `p`. `extra` are the things that come and go
 * (apples, sticks, animals).
 */
export function nearestInteractable(p: Vec2, extra: Iterable<Interactable> = []) {
  let best: { thing: Interactable; d: number } | null = null;
  const consider = (thing: Interactable) => {
    const d = distanceTo(p, thing);
    if (d > REACH[thing.kind]) return;
    // Small things win ties: an apple at the foot of a tree, or the cat on a seat, is what
    // you meant.
    const big = thing.kind === 'seat' || thing.kind === 'lantern' || thing.kind === 'tree';
    const score = d - (big || thing.kind === 'nest' ? 0 : 0.6);
    if (!best || score < best.d) best = { thing, d: score };
  };
  for (const thing of STATIC) consider(thing);
  for (const thing of extra) consider(thing);
  return (best as { thing: Interactable } | null)?.thing ?? null;
}

export const appleThing = (a: AppleView): Interactable => ({
  id: a.id,
  kind: 'apple',
  x: a.x,
  z: a.z,
  r: 0,
});

/**
 * Where you end up when sitting on `seat` coming from `from`: backs to the middle of the
 * bench, facing the side you came from. `stand` is where you get up to (clear of the bench).
 */
export function seatPose(seat: SeatSpot, from: Vec2) {
  const side = (from.x - seat.x) * seat.normal.x + (from.z - seat.z) * seat.normal.z >= 0 ? 1 : -1;
  const n = { x: seat.normal.x * side, z: seat.normal.z * side };
  return {
    x: seat.x + n.x * 0.06,
    z: seat.z + n.z * 0.06,
    facing: Math.atan2(n.x, n.z),
    stand: { x: seat.x + n.x * 0.8, z: seat.z + n.z * 0.8 },
  };
}

/** Getting up from a pose made by `seatPose` (the facing says which side). */
export function standPoint(seat: SeatSpot, facing: number): Vec2 {
  return { x: seat.x + Math.sin(facing) * 0.8, z: seat.z + Math.cos(facing) * 0.8 };
}

/** A walkable spot next to `thing`, on the side facing `from`: where to walk to use it. */
export function approachPoint(thing: Interactable, from: Vec2): Vec2 {
  if (thing.kind === 'seat') return seatPose(thing as SeatSpot, from).stand;
  if (thing.kind === 'apple' || thing.kind === 'stick') return { x: thing.x, z: thing.z };
  const dx = from.x - thing.x;
  const dz = from.z - thing.z;
  const d = Math.hypot(dx, dz) || 1;
  const gap = thing.r + (thing.kind === 'tree' ? 0.5 : thing.kind === 'lantern' ? 0.9 : 0.7);
  return { x: thing.x + (dx / d) * gap, z: thing.z + (dz / d) * gap };
}
