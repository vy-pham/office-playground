import type { Vec2 } from './collision';
import { type AreaId, areaAt, COURTYARD_PROPS, LAKE, type Prop } from './courtyard';
import { SEATS } from './interactions';

/**
 * Animals living in the garden, each in its own area. The server moves them (so everyone sees the same dog
 * chasing the same stick); clients only draw and smooth what it sends.
 */

export type AnimalKind = 'dog' | 'cat' | 'bird' | 'duck';

export type AnimalState =
  | 'idle'
  | 'walk'
  | 'run'
  /** Dog/cat sitting on its haunches. */
  | 'sit'
  /** Cat curled up (on a seat or the ground). */
  | 'lie'
  /** Dog wagging after a fetch or a pat. */
  | 'happy'
  /** Cat in someone's arms. */
  | 'carried'
  | 'fly'
  | 'perch'
  /** Bird on the ground, pecking (or a duck dabbling at bread). */
  | 'peck'
  /** Duck paddling along. */
  | 'swim';

export interface AnimalSpec {
  id: string;
  kind: AnimalKind;
  /** Where it lives (only people in that area see it). */
  area: AreaId;
  /** Picks the colours. */
  variant: number;
  /** Where it starts. */
  x: number;
  z: number;
}

export const ANIMALS: AnimalSpec[] = [
  { id: 'dog:0', kind: 'dog', area: 'courtyard', variant: 0, x: 4.5, z: 11 },
  { id: 'cat:0', kind: 'cat', area: 'courtyard', variant: 0, x: -7, z: -4 },
  { id: 'cat:1', kind: 'cat', area: 'courtyard', variant: 1, x: 6, z: 9 },
  { id: 'bird:0', kind: 'bird', area: 'courtyard', variant: 0, x: 0, z: 0 },
  { id: 'bird:1', kind: 'bird', area: 'courtyard', variant: 1, x: 0, z: 0 },
  { id: 'bird:2', kind: 'bird', area: 'courtyard', variant: 2, x: 0, z: 0 },
  { id: 'bird:3', kind: 'bird', area: 'courtyard', variant: 0, x: 0, z: 0 },
  { id: 'bird:4', kind: 'bird', area: 'courtyard', variant: 1, x: 0, z: 0 },
  // The tea house cat: a calico who likes the benches at the table.
  { id: 'cat:2', kind: 'cat', area: 'tea', variant: 2, x: -14.5, z: -24.6 },
  // A mother duck and her ducklings on the lake.
  { id: 'duck:0', kind: 'duck', area: 'lake', variant: 0, x: -32, z: -5 },
  { id: 'duck:1', kind: 'duck', area: 'lake', variant: 1, x: -32.6, z: -5.4 },
  { id: 'duck:2', kind: 'duck', area: 'lake', variant: 1, x: -33.1, z: -5.9 },
];

/** The animals of one area. */
export const animalsIn = (area: AreaId) => ANIMALS.filter((a) => a.area === area);

export const animalSpec = (id: string) => ANIMALS.find((a) => a.id === id);

/**
 * [id, x, y, z, facing, state, link] — sent ten times a second for animals that changed.
 * `link` is the carrier's player id for a carried cat, the seat id for a cat lying on a
 * seat, and '' otherwise.
 */
export type AnimalTuple = [string, number, number, number, number, AnimalState, string];

/** A stick on the ground, in someone's hand, or in the dog's mouth. */
export interface StickView {
  id: string;
  x: number;
  z: number;
  /** Player or animal id. */
  heldBy: string | null;
}

/** Where sticks lie at the start: under the trees inside the walls. */
export const STICK_SPOTS: Vec2[] = [
  { x: -13.2, z: 9.2 },
  { x: 13.4, z: 9.4 },
  { x: -9.5, z: 14.6 },
];

/**
 * Food scattered by someone: birdseed on the ground (birds come and peck), fish food on
 * the pond (the fish crowd round), flakes in an aquarium (at the tank's position) or bread
 * on the lake (the ducks paddle over). It is eaten up after a while.
 */
export interface FeedView {
  id: string;
  kind: 'birds' | 'fish' | 'tank' | 'ducks';
  x: number;
  z: number;
}

/** Fish in the lotus pond. Drawn by clients from the shared clock; food draws them in. */
export interface FishSpec {
  id: string;
  /** koi: orange and white; red: red koi; gold: golden koi; goldfish: small, fancy tail;
   * carp: big black carp, shy. */
  species: 'koi' | 'red' | 'gold' | 'goldfish' | 'carp';
  /** Body length (m). */
  size: number;
  /** Varies each fish's path and timing. */
  seed: number;
}

export const FISH: FishSpec[] = [
  { id: 'fish:0', species: 'koi', size: 0.72, seed: 1 },
  { id: 'fish:1', species: 'koi', size: 0.64, seed: 2 },
  { id: 'fish:2', species: 'red', size: 0.66, seed: 3 },
  { id: 'fish:3', species: 'gold', size: 0.62, seed: 4 },
  { id: 'fish:4', species: 'goldfish', size: 0.36, seed: 5 },
  { id: 'fish:5', species: 'goldfish', size: 0.34, seed: 6 },
  { id: 'fish:6', species: 'carp', size: 0.82, seed: 7 },
];

export interface Perch {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Landing here is not allowed while this seat is taken. */
  seat?: string;
}

type PondProp = Extract<Prop, { kind: 'pond' }>;

const pond = COURTYARD_PROPS.find((p): p is PondProp => p.kind === 'pond');

/** Places a bird can land: bench seats, lantern tops, pond railing posts, open ground. */
const ALL_PERCHES: Perch[] = [
  ...SEATS.map((s) => ({ id: `perch:${s.id}`, x: s.x, y: 0.49, z: s.z, seat: s.id })),
  ...COURTYARD_PROPS.flatMap((p) => (p.kind === 'nest' ? [p] : [])).map((n, i) => ({
    id: `perch:nest:${i}`,
    x: n.x,
    y: 1.72,
    z: n.z,
  })),
  ...COURTYARD_PROPS.flatMap((p) => (p.kind === 'lantern' ? [p] : [])).map((l, i) => ({
    id: `perch:lantern:${i}`,
    x: l.x,
    y: 1.47,
    z: l.z,
  })),
  ...(pond
    ? (() => {
        const hw = pond.w / 2 + 0.25;
        const hd = pond.d / 2 + 0.25;
        const posts: Array<[number, number]> = [
          [-hw, -hd],
          [0, -hd],
          [hw, -hd],
          [-hw, hd],
          [0, hd],
          [hw, hd],
          [-hw, 0],
          [hw, 0],
        ];
        return posts.map(([dx, dz], i) => ({
          id: `perch:rail:${i}`,
          x: pond.x + dx,
          y: 0.86,
          z: pond.z + dz,
        }));
      })()
    : []),
  ...[
    [-4.5, 8.5],
    [4.8, 5.5],
    [-11, 4],
    [11.5, -2],
    [-1.5, 16],
    [9, 13],
  ].map(([x, z], i) => ({ id: `perch:ground:${i}`, x: x as number, y: 0, z: z as number })),
];

/** Birds live in the courtyard only, so they only land there. */
export const PERCHES: Perch[] = ALL_PERCHES.filter((p) => areaAt(p) === 'courtyard');

// ── The lake, for the ducks ───────────────────────────────────────────────────

/** Open water of the lotus lake (inside the stone rim). */
export const LAKE_WATER = {
  minX: LAKE.x - LAKE.w / 2,
  maxX: LAKE.x + LAKE.w / 2,
  minZ: LAKE.z - LAKE.d / 2,
  maxZ: LAKE.z + LAKE.d / 2,
};

/** The pier over the water. */
export const LAKE_PIER = {
  minX: LAKE.x + LAKE.w / 2 - LAKE.pier.length,
  maxX: LAKE.x + LAKE.w / 2,
  minZ: LAKE.pier.z - LAKE.pier.width / 2,
  maxZ: LAKE.pier.z + LAKE.pier.width / 2,
};

/** Is `p` on open water, at least `margin` from the rim and the pier? */
export function onLakeWater(p: Vec2, margin = 0.6): boolean {
  const w = LAKE_WATER;
  if (p.x < w.minX + margin || p.x > w.maxX - margin) return false;
  if (p.z < w.minZ + margin || p.z > w.maxZ - margin) return false;
  const q = LAKE_PIER;
  return !(
    p.x > q.minX - margin &&
    p.x < q.maxX + margin &&
    p.z > q.minZ - margin &&
    p.z < q.maxZ + margin
  );
}

/** How far `p` is from the lake's water (0 on it). */
export function distanceToLakeWater(p: Vec2): number {
  const w = LAKE_WATER;
  const dx = Math.max(w.minX - p.x, 0, p.x - w.maxX);
  const dz = Math.max(w.minZ - p.z, 0, p.z - w.maxZ);
  return Math.hypot(dx, dz);
}

/** The open water nearest `p` (off the pier, inside the rim). */
export function clampToLakeWater(p: Vec2, margin = 0.6): Vec2 {
  const w = LAKE_WATER;
  const c = {
    x: Math.min(Math.max(p.x, w.minX + margin), w.maxX - margin),
    z: Math.min(Math.max(p.z, w.minZ + margin), w.maxZ - margin),
  };
  if (onLakeWater(c, margin)) return c;
  // Over the pier: off its nearer side, or just past its end.
  const q = LAKE_PIER;
  const options = [
    { x: c.x, z: q.minZ - margin - 0.01 },
    { x: c.x, z: q.maxZ + margin + 0.01 },
    { x: q.minX - margin - 0.01, z: c.z },
  ];
  return options.sort(
    (a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z),
  )[0] as Vec2;
}
