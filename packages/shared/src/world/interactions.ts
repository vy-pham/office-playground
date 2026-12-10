import type { GameKind } from '../games';
import type { Vec2 } from './collision';
import {
  BED,
  COURTYARD_PROPS,
  COURTYARD_YARD,
  DESK_CHAIR_OFFSET,
  FOCUS_CHAIR_X,
  FOCUS_CHAIR_Z,
  MEETING_CHAIR_X,
  MEETING_CHAIR_Z,
  type Prop,
  TUB_RADIUS,
} from './courtyard';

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
  | 'nest'
  | 'fishfood'
  | 'teastove'
  | 'coffeebar'
  | 'teatable'
  | 'fishingspot'
  | 'fishboard'
  | 'board'
  | 'clock'
  | 'altar'
  | 'aquarium'
  | 'breadbag'
  | 'gametable'
  /** Tết: the mai tree with red envelopes, and the calligrapher. */
  | 'lixi'
  | 'ongdo';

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
  'takeFishFood',
  'throwFishFood',
  'brewTea',
  'pourTea',
  'brewCoffee',
  'drink',
  'dropCup',
  'cast',
  'strike',
  'stopFishing',
  'release',
  /** Opens the leaderboard (on the client only). */
  'readBoard',
  /** Opens the notice board / everyone's local time (on the client only). */
  'readNotes',
  'readClock',
  'drawFortune',
  /** A pinch of flakes into a tank in the tea house. */
  'feedAquarium',
  /** Bread for the ducks at the lake, then tossed onto the water. */
  'takeBread',
  'throwBread',
  /** Opens a game table's board (on the client only; moves are game messages). */
  'play',
  /** Tết: take today's red envelope from the mai tree (play points). */
  'takeLixi',
  /** Tết: ask the calligrapher for a word for the new year. */
  'askWord',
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
  fishfood: ['takeFishFood'],
  teastove: ['brewTea'],
  coffeebar: ['brewCoffee'],
  teatable: ['pourTea'],
  fishingspot: ['cast'],
  fishboard: ['readBoard'],
  board: ['readNotes'],
  clock: ['readClock'],
  altar: ['drawFortune'],
  aquarium: ['feedAquarium'],
  breadbag: ['takeBread'],
  gametable: ['play'],
  lixi: ['takeLixi'],
  ongdo: ['askWord'],
};

/** What is held for a `holding` value: a stick or cat id, or a handful of birdseed. */
export const SEEDS = 'seeds';
/** `holding` value for a handful of fish food. */
export const FISH_FOOD = 'fishfood';
/** `holding` value for a piece of bread (for the ducks). */
export const BREAD = 'bread';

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
  fishfood: 1.2,
  teastove: 1.3,
  coffeebar: 1.3,
  teatable: 1.6,
  fishingspot: 1.2,
  fishboard: 1.6,
  board: 1.8,
  clock: 1.3,
  altar: 1.4,
  aquarium: 1.4,
  breadbag: 1.2,
  gametable: 1.8,
  lixi: 1.5,
  ongdo: 1.7,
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
  /** At a table: you always sit facing `normal` and get up behind the bench. */
  fixed: boolean;
  /** Where you step out to (a tub, a bed), instead of in front of or behind the seat. */
  stand?: Vec2;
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
  const k = b.faces ?? 1;
  const normal = b.rot === 0 ? { x: 0, z: k } : { x: k, z: 0 };
  return [-0.5, 0.5].map((offset, slot) => ({
    id: `seat:${bench}:${slot}`,
    kind: 'seat' as const,
    x: b.x + along.x * offset,
    z: b.z + along.z * offset,
    r: 0,
    bench,
    normal,
    fixed: b.faces !== undefined,
  }));
});

/**
 * The chair at each desk in the office (`desk:<n>` is the desk, `chair:<n>` its chair).
 * You sit facing the desk. Who owns a desk is kept by the server (see desks.ts).
 */
export const DESK_CHAIRS: SeatSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'desk' ? [p] : [],
).map((d, i) => ({
  id: `chair:${i}`,
  kind: 'seat' as const,
  x: d.x,
  z: d.z + DESK_CHAIR_OFFSET,
  r: 0,
  bench: -1,
  normal: { x: 0, z: -1 },
  fixed: true,
}));

/** The chairs round the focus table (`fchair:<n>`): north side first, all facing the table. */
export const FOCUS_CHAIRS: SeatSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'focustable' ? [p] : [],
)
  .flatMap((t) =>
    [-1, 1].flatMap((side) =>
      FOCUS_CHAIR_X.map((dx) => ({ x: t.x + dx, z: t.z + side * FOCUS_CHAIR_Z, side })),
    ),
  )
  .map((c, i) => ({
    id: `fchair:${i}`,
    kind: 'seat' as const,
    x: c.x,
    z: c.z,
    r: 0,
    bench: -1,
    normal: { x: 0, z: -c.side },
    fixed: true,
  }));

/** The chairs at the meeting table (`mchair:<n>`): west side first, facing the table. */
export const MEETING_CHAIRS: SeatSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'meetingtable' ? [p] : [],
)
  .flatMap((t) =>
    [-1, 1].flatMap((side) =>
      MEETING_CHAIR_Z.map((dz) => ({ x: t.x + side * MEETING_CHAIR_X, z: t.z + dz, side })),
    ),
  )
  .map((c, i) => ({
    id: `mchair:${i}`,
    kind: 'seat' as const,
    x: c.x,
    z: c.z,
    r: 0,
    bench: -1,
    normal: { x: -c.side, z: 0 },
    fixed: true,
  }));

/**
 * The places in the hot tubs (`bath:<tub>:<n>`): round the rim, facing the middle. You
 * step out over the rim behind your place.
 */
export const TUB_SEATS: SeatSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'tub' ? [p] : [],
).flatMap((tub, t) => {
  const r = tub.size === 2 ? 0.42 : 0.6;
  const out = TUB_RADIUS[tub.size] + (tub.size === 2 ? 0.5 : 0.45);
  return Array.from({ length: tub.size }, (_, n) => {
    const a = (n * 2 * Math.PI) / tub.size + Math.PI / 2;
    const dir = {
      x: Math.round(Math.sin(a) * 1000) / 1000,
      z: Math.round(Math.cos(a) * 1000) / 1000,
    };
    return {
      id: `bath:${t}:${n}`,
      kind: 'seat' as const,
      x: tub.x + dir.x * r,
      z: tub.z + dir.z * r,
      // Reach in from anywhere round the rim, not just from behind your place.
      r: 0.3,
      bench: -1,
      normal: { x: -dir.x, z: -dir.z },
      fixed: true,
      stand: { x: tub.x + dir.x * out, z: tub.z + dir.z * out },
    };
  });
});

/**
 * The two places in each bed (`bed:<bed>:<n>`): lying on your back, head to the east, feet
 * (`x`, `z`) at the foot of the bed. You get up on your own side.
 */
export const BED_SEATS: SeatSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'bed' ? [p] : [],
).flatMap((bed, b) =>
  [-1, 1].map((side, n) => ({
    id: `bed:${b}:${n}`,
    kind: 'seat' as const,
    x: bed.x - BED.length / 2 + 0.3,
    z: bed.z + side * 0.4,
    r: 0.2,
    bench: -1,
    normal: { x: -1, z: 0 },
    fixed: true,
    stand: { x: bed.x - 0.4, z: bed.z + side * (BED.width / 2 + 0.5) },
  })),
);

/**
 * Tubs and beds are shared: the first one in decides who joins them. The group of a place
 * (`bath:2:1` → `bath:2`), or null for an ordinary seat.
 */
export function seatGroup(seat: string | null | undefined): string | null {
  if (!seat || !(seat.startsWith('bath:') || seat.startsWith('bed:'))) return null;
  return seat.slice(0, seat.lastIndexOf(':'));
}

/** The places of a shared group (a tub or a bed). */
export const groupSeats = (group: string): SeatSpot[] =>
  (group.startsWith('bath:') ? TUB_SEATS : BED_SEATS).filter((s) => seatGroup(s.id) === group);

/** How someone on this seat is shown: in a hot tub, lying in bed, or just sitting. */
export function seatKind(seat: string | null | undefined): 'bath' | 'bed' | 'seat' | null {
  if (!seat) return null;
  if (seat.startsWith('bath:')) return 'bath';
  if (seat.startsWith('bed:')) return 'bed';
  return 'seat';
}

/** Is this seat at the meeting table? */
export const isMeetingSeat = (seat: string | null | undefined) => !!seat?.startsWith('mchair:');

/** The desk a chair belongs to (`chair:3` → `desk:3`), or null for other seats. */
export const deskOfSeat = (seat: string | null | undefined) =>
  seat?.startsWith('chair:') ? `desk:${seat.slice(6)}` : null;

export const LANTERNS: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'lantern' ? [p] : [],
).map((p, i) => ({ id: `lantern:${i}`, kind: 'lantern' as const, x: p.x, z: p.z, r: 0 }));

/** Only trees inside the walls can be reached; the forest outside is scenery. */
export const TREES: Array<Interactable & { scale: number }> = COURTYARD_PROPS.filter(
  (p): p is TreeProp =>
    p.kind === 'tree' &&
    p.x > COURTYARD_YARD.minX &&
    p.x < COURTYARD_YARD.maxX &&
    p.z > COURTYARD_YARD.minZ &&
    p.z < COURTYARD_YARD.maxZ,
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

export const BREAD_BAGS: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'breadbag' ? [p] : [],
).map((p, i) => ({ id: `breadbag:${i}`, kind: 'breadbag' as const, x: p.x, z: p.z, r: 0 }));

export interface GameTableSpot extends Interactable {
  kind: 'gametable';
  game: GameKind;
}
export const GAME_TABLES: GameTableSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'gametable' ? [p] : [],
).map((p, i) => ({
  id: `gametable:${i}`,
  kind: 'gametable' as const,
  x: p.x,
  z: p.z,
  r: 0,
  game: p.game,
}));

export interface AquariumSpot extends Interactable {
  kind: 'aquarium';
  /** The way its front glass looks. */
  facing: number;
  /** Long side (m) and which fish live in it. */
  w: number;
  variant: number;
}
export const AQUARIUMS: AquariumSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'aquarium' ? [p] : [],
).map((p, i) => ({
  id: `aquarium:${i}`,
  kind: 'aquarium' as const,
  x: p.x,
  z: p.z,
  r: 0,
  facing: p.facing,
  w: p.w,
  variant: p.variant,
}));

export const FISH_FOOD_SACKS: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'fishfood' ? [p] : [],
).map((p, i) => ({ id: `fishfood:${i}`, kind: 'fishfood' as const, x: p.x, z: p.z, r: 0 }));

const byKind = (
  kind: 'teastove' | 'coffeebar' | 'teatable' | 'fishboard' | 'board' | 'clock' | 'altar',
) =>
  COURTYARD_PROPS.flatMap((p) => (p.kind === kind ? [p] : [])).map((p, i) => ({
    id: `${kind}:${i}`,
    kind,
    x: p.x,
    z: p.z,
    r: 0,
  }));

export const TEA_STOVES: Interactable[] = byKind('teastove');
export const COFFEE_BARS: Interactable[] = byKind('coffeebar');
export const TEA_TABLES: Interactable[] = byKind('teatable');
export const FISH_BOARDS: Interactable[] = byKind('fishboard');
export const NOTICE_BOARDS: Interactable[] = byKind('board');
export const CLOCKS: Interactable[] = byKind('clock');
export const ALTARS: Interactable[] = byKind('altar');

export interface FishingSpot extends Interactable {
  kind: 'fishingspot';
  /** Out over the water. */
  facing: number;
}
export const FISHING_SPOTS: FishingSpot[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'fishingspot' ? [p] : [],
).map((p, i) => ({
  id: `fishingspot:${i}`,
  kind: 'fishingspot' as const,
  x: p.x,
  z: p.z,
  r: 0,
  facing: p.facing,
}));

/** Tết: the red-envelope tree (the mai) and the calligrapher. Only usable in the season. */
export const LIXI_TREES: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'tettree' && p.flower === 'mai' ? [p] : [],
).map((p, i) => ({ id: `lixi:${i}`, kind: 'lixi' as const, x: p.x, z: p.z, r: 0 }));
export const CALLIGRAPHERS: Interactable[] = COURTYARD_PROPS.flatMap((p) =>
  p.kind === 'ongdo' ? [p] : [],
).map((p, i) => ({ id: `ongdo:${i}`, kind: 'ongdo' as const, x: p.x, z: p.z, r: 0 }));
export const isTetThing = (kind: InteractableKind) => kind === 'lixi' || kind === 'ongdo';

/** Every thing that stays put, across the garden. */
export const STATIC_THINGS: readonly Interactable[] = [
  ...SEATS,
  ...DESK_CHAIRS,
  ...FOCUS_CHAIRS,
  ...MEETING_CHAIRS,
  ...TUB_SEATS,
  ...BED_SEATS,
  ...LANTERNS,
  ...TREES,
  ...NESTS,
  ...FISH_FOOD_SACKS,
  ...TEA_STOVES,
  ...COFFEE_BARS,
  ...TEA_TABLES,
  ...FISHING_SPOTS,
  ...FISH_BOARDS,
  ...NOTICE_BOARDS,
  ...CLOCKS,
  ...ALTARS,
  ...AQUARIUMS,
  ...BREAD_BAGS,
  ...GAME_TABLES,
  ...LIXI_TREES,
  ...CALLIGRAPHERS,
];

type PondProp = Extract<Prop, { kind: 'pond' }>;
const pond = COURTYARD_PROPS.find((p): p is PondProp => p.kind === 'pond');

/** The open water of the lotus pond (inside the stone rim). */
export const POND_WATER = pond
  ? {
      minX: pond.x - pond.w / 2,
      maxX: pond.x + pond.w / 2,
      minZ: pond.z - pond.d / 2,
      maxZ: pond.z + pond.d / 2,
    }
  : { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

/** How far `p` is from the water's edge (0 when over the water). */
export function distanceToWater(p: Vec2): number {
  const dx = Math.max(POND_WATER.minX - p.x, 0, p.x - POND_WATER.maxX);
  const dz = Math.max(POND_WATER.minZ - p.z, 0, p.z - POND_WATER.maxZ);
  return Math.hypot(dx, dz);
}

/** The point on the water (kept `margin` inside the rim) nearest to `p`. */
export function clampToWater(p: Vec2, margin = 0.5): Vec2 {
  return {
    x: Math.min(Math.max(p.x, POND_WATER.minX + margin), POND_WATER.maxX - margin),
    z: Math.min(Math.max(p.z, POND_WATER.minZ + margin), POND_WATER.maxZ - margin),
  };
}
const BY_ID = new Map(STATIC_THINGS.map((i) => [i.id, i]));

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
export function nearestInteractable(
  p: Vec2,
  extra: Iterable<Interactable> = [],
  /** Things to leave out (Tết things out of season). */
  skip?: (thing: Interactable) => boolean,
) {
  let best: { thing: Interactable; d: number } | null = null;
  const consider = (thing: Interactable) => {
    const d = distanceTo(p, thing);
    if (d > REACH[thing.kind]) return;
    // Small things win ties: an apple at the foot of a tree, or the cat on a seat, is what
    // you meant. Fixed things (seats, lanterns, counters…) do not.
    const small = isDynamicKind(thing.kind);
    const score = d - (small ? 0.6 : 0);
    if (!best || score < best.d) best = { thing, d: score };
  };
  for (const thing of STATIC_THINGS) if (!skip?.(thing)) consider(thing);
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
 * bench, facing the side you came from (or the table). `stand` is where you get up to,
 * clear of the bench: in front of it, or behind a bench at a table.
 */
export function seatPose(seat: SeatSpot, from: Vec2) {
  const towards = (from.x - seat.x) * seat.normal.x + (from.z - seat.z) * seat.normal.z;
  const side = seat.fixed || towards >= 0 ? 1 : -1;
  const n = { x: seat.normal.x * side, z: seat.normal.z * side };
  const out = seat.fixed ? -0.8 : 0.8;
  return {
    x: seat.x + n.x * 0.06,
    z: seat.z + n.z * 0.06,
    facing: Math.atan2(n.x, n.z),
    stand: seat.stand ?? { x: seat.x + n.x * out, z: seat.z + n.z * out },
  };
}

/** Getting up from a pose made by `seatPose` (the facing says which side). */
export function standPoint(seat: SeatSpot, facing: number): Vec2 {
  if (seat.stand) return seat.stand;
  const out = seat.fixed ? -0.8 : 0.8;
  return { x: seat.x + Math.sin(facing) * out, z: seat.z + Math.cos(facing) * out };
}

/** A walkable spot next to `thing`, on the side facing `from`: where to walk to use it. */
export function approachPoint(thing: Interactable, from: Vec2): Vec2 {
  if (thing.kind === 'seat') return seatPose(thing as SeatSpot, from).stand;
  if (thing.kind === 'apple' || thing.kind === 'stick') return { x: thing.x, z: thing.z };
  // Counters stand against a wall: step up to the front. The table has benches along both
  // sides: stand at an end.
  // The notice board, the clock and the altar are read from the front (+z).
  if (thing.kind === 'ongdo') return { x: thing.x, z: thing.z + 1.1 };
  if (thing.kind === 'board' || thing.kind === 'clock' || thing.kind === 'altar') {
    return { x: thing.x, z: thing.z + 0.9 };
  }
  if (thing.kind === 'aquarium') {
    const facing = (thing as AquariumSpot).facing;
    return { x: thing.x + Math.sin(facing) * 0.95, z: thing.z + Math.cos(facing) * 0.95 };
  }
  if (thing.kind === 'teastove' || thing.kind === 'coffeebar') {
    return { x: thing.x, z: thing.z + 0.75 };
  }
  if (thing.kind === 'teatable') {
    return { x: thing.x + (from.x < thing.x ? -1.35 : 1.35), z: thing.z };
  }
  const dx = from.x - thing.x;
  const dz = from.z - thing.z;
  const d = Math.hypot(dx, dz) || 1;
  const gap = thing.r + (thing.kind === 'tree' ? 0.5 : thing.kind === 'lantern' ? 0.9 : 0.7);
  return { x: thing.x + (dx / d) * gap, z: thing.z + (dz / d) * gap };
}
