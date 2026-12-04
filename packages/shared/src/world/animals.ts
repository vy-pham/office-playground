import type { Vec2 } from './collision';
import { COURTYARD_PROPS, type Prop } from './courtyard';
import { SEATS } from './interactions';

/**
 * Animals living in the courtyard. The server moves them (so everyone sees the same dog
 * chasing the same stick); clients only draw and smooth what it sends.
 */

export type AnimalKind = 'dog' | 'cat' | 'bird';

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
  /** Bird on the ground, pecking. */
  | 'peck';

export interface AnimalSpec {
  id: string;
  kind: AnimalKind;
  /** Picks the colours. */
  variant: number;
  /** Where it starts. */
  x: number;
  z: number;
}

export const ANIMALS: AnimalSpec[] = [
  { id: 'dog:0', kind: 'dog', variant: 0, x: 4.5, z: 11 },
  { id: 'cat:0', kind: 'cat', variant: 0, x: -7, z: -4 },
  { id: 'cat:1', kind: 'cat', variant: 1, x: 6, z: 9 },
  { id: 'bird:0', kind: 'bird', variant: 0, x: 0, z: 0 },
  { id: 'bird:1', kind: 'bird', variant: 1, x: 0, z: 0 },
  { id: 'bird:2', kind: 'bird', variant: 2, x: 0, z: 0 },
  { id: 'bird:3', kind: 'bird', variant: 0, x: 0, z: 0 },
  { id: 'bird:4', kind: 'bird', variant: 1, x: 0, z: 0 },
];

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

/** Places a bird can land: bench seats, lantern tops, pond railing posts, open ground. */
/**
 * Food scattered by someone: birdseed on the ground (birds come and peck) or fish food on
 * the pond (the fish crowd round). It is eaten up after a while.
 */
export interface FeedView {
  id: string;
  kind: 'birds' | 'fish';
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

export const PERCHES: Perch[] = [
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
