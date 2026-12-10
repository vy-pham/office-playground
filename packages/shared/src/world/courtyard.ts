import type { GameKind } from '../games';
import type { Bounds, CollisionWorld, Obstacle, Vec2 } from './collision';

/**
 * Sân chính, the main courtyard. Units are metres (a character is ~1.6 m tall).
 * North is −z, so the camera starts south of the player looking north.
 *
 * The layout is data: the web app renders each prop and the collision shapes come from the
 * same list, so scenery and walls cannot drift apart.
 */

/**
 * `back` is the way out of the tea clearing and the lake shore, back to the courtyard.
 * Gate ids are unique within an area, not across the garden.
 */
export type GateId = 'tea' | 'study' | 'lotus' | 'office' | 'main' | 'back';

/**
 * The garden is three separate areas: the courtyard, the tea clearing and the lake shore.
 * Each one is its own map and its own realtime space (people, chat, voice, animals); going
 * through a gate takes you to the next area. They share one coordinate frame so that
 * everything keeps its place (and its id), but you never see or reach across.
 */
export const AREA_IDS = ['courtyard', 'tea', 'lake', 'games', 'office', 'spa'] as const;
export type AreaId = (typeof AREA_IDS)[number];

export type Prop =
  | { kind: 'tree'; x: number; z: number; variant: number; scale: number }
  | { kind: 'lantern'; x: number; z: number }
  /**
   * `faces` fixes which side people sit facing (1 = along +z / +x, −1 the other way), for
   * benches at a table; without it you sit facing the side you came from.
   */
  | { kind: 'bench'; x: number; z: number; rot: 0 | 90; faces?: 1 | -1 }
  | { kind: 'board'; x: number; z: number }
  | { kind: 'clock'; x: number; z: number }
  /** A bird's nest on a wooden post, with a sack of birdseed at its foot. */
  | { kind: 'nest'; x: number; z: number }
  /** A sack of fish food at the edge of the pond. */
  | { kind: 'fishfood'; x: number; z: number }
  /** rot 0 = gate spans x and you walk through it along z; rot 90 = the other way. */
  | { kind: 'gate'; id: GateId; x: number; z: number; rot: 0 | 90; width: number }
  | { kind: 'pavilion'; x: number; z: number }
  /** Hiên trà: an open tea house (floor, posts, roof, back screen). */
  | { kind: 'teahouse'; x: number; z: number }
  /** The table the teapot stands on. */
  | { kind: 'teatable'; x: number; z: number }
  /** A counter with a charcoal stove and a kettle: brew a pot of tea. */
  | { kind: 'teastove'; x: number; z: number }
  /** A counter with phin filters: make a Vietnamese drip coffee. */
  | { kind: 'coffeebar'; x: number; z: number }
  | { kind: 'bamboo'; x: number; z: number }
  /**
   * The big lotus lake behind the west gate: open water `w` × `d` around (x, z), with a
   * wooden pier running in from the east shore at `pier.z`.
   */
  | {
      kind: 'lake';
      x: number;
      z: number;
      w: number;
      d: number;
      pier: { z: number; length: number; width: number };
    }
  /** Where to stand to fish; `facing` points out over the water. */
  | { kind: 'fishingspot'; x: number; z: number; facing: number }
  /** The anglers' board: the leaderboard. */
  | { kind: 'fishboard'; x: number; z: number }
  | { kind: 'reeds'; x: number; z: number }
  /** An incense altar with a cylinder of fortune sticks (xin quẻ). */
  | { kind: 'altar'; x: number; z: number }
  | { kind: 'pond'; x: number; z: number; w: number; d: number }
  /**
   * A planted aquarium on a low cabinet; `facing` is the way its front glass looks
   * (0 = +z), `w` its length and `variant` which fish live in it.
   */
  | { kind: 'aquarium'; x: number; z: number; facing: number; w: number; variant: number }
  /** A basket of bread for the ducks. */
  | { kind: 'breadbag'; x: number; z: number }
  /** A low table with a folk game on it (play yard). */
  | { kind: 'gametable'; x: number; z: number; game: GameKind }
  /** A work desk with its chair on the south side (you sit facing north, −z). */
  | { kind: 'desk'; x: number; z: number }
  /**
   * Tết only (hidden the rest of the year, so they take no room): a potted apricot (mai,
   * hung with red envelopes) or peach (đào) tree, and the calligrapher (ông đồ) at the đình.
   */
  | { kind: 'tettree'; x: number; z: number; flower: 'mai' | 'dao' }
  | { kind: 'ongdo'; x: number; z: number }
  /** The long shared table of the office, three chairs down each long side. */
  | { kind: 'focustable'; x: number; z: number }
  /** The meeting table, long side along z, four chairs down each side. */
  | { kind: 'meetingtable'; x: number; z: number }
  /** A big wall screen facing south (+z): shows a shared screen during a meeting. */
  | { kind: 'screen'; x: number; z: number; w: number }
  /** A soft carpet (visual only). */
  | { kind: 'carpet'; minX: number; maxX: number; minZ: number; maxZ: number }
  /** Wooden floorboards (visual only). */
  | { kind: 'floor'; minX: number; maxX: number; minZ: number; maxZ: number }
  | { kind: 'wall'; minX: number; maxX: number; z: number }
  /** The swimming pool: walk in and you swim (open water `w` × `d` around x, z). */
  | { kind: 'pool'; x: number; z: number; w: number; d: number }
  /**
   * A hot tub in the bath house: `size` 2 is a wooden tub for two, 4 the big stone one.
   * Getting in is a seat; when someone is already in, you ask them first.
   */
  | { kind: 'tub'; x: number; z: number; size: 2 | 4 }
  /** The bath house: a wooden deck with a low screen round three sides (open to +x). */
  | { kind: 'bathhouse'; minX: number; maxX: number; minZ: number; maxZ: number }
  /**
   * A bedroom: low walls round `minX..maxX` × `minZ..maxZ`, the door in the west wall.
   * `n` is its number on the door.
   */
  | { kind: 'bedroom'; minX: number; maxX: number; minZ: number; maxZ: number; n: number }
  /** A double bed, headboard to the east (+x): two people lie side by side. */
  | { kind: 'bed'; x: number; z: number };

/** A walkable strip of paving, from `a` to `b`. Visual only. */
export interface Path {
  a: Vec2;
  b: Vec2;
  width: number;
}

export const PLAYER_RADIUS = 0.35;

/** The walled courtyard itself. */
const YARD: Bounds = { minX: -20, maxX: 20, minZ: -18.6, maxZ: 18.9 };
export const COURTYARD_YARD = YARD;

/** The clearing behind the tea gate, where the tea house stands. */
export const TEA_AREA: Bounds = { minX: -20, maxX: -3, minZ: -33, maxZ: -21.5 };

/** The shore of the lotus lake, west of the yard. */
export const LAKE_AREA: Bounds = { minX: -38, maxX: -21.5, minZ: -12, maxZ: 10 };

/** The play yard behind the east gate (once the study): folk games at low tables. */
export const GAMES_AREA: Bounds = { minX: 3, maxX: 20, minZ: -33, maxZ: -21.5 };

/** The office east of the yard: desks, and room for focus and meetings. */
export const OFFICE_AREA: Bounds = { minX: 21.5, maxX: 40, minZ: -14, maxZ: 12 };

/** Khu nghỉ, through the main gate (south): the pool, the bath house and the bedrooms. */
export const SPA_AREA: Bounds = { minX: -20, maxX: 20, minZ: 21.5, maxZ: 46 };

export const AREA_BOUNDS: Record<AreaId, Bounds> = {
  courtyard: YARD,
  tea: TEA_AREA,
  lake: LAKE_AREA,
  games: GAMES_AREA,
  office: OFFICE_AREA,
  spa: SPA_AREA,
};

/** The area a point lies in (null outside all of them). */
export function areaAt(p: Vec2): AreaId | null {
  for (const id of AREA_IDS) {
    const b = AREA_BOUNDS[id];
    if (p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ) return id;
  }
  return null;
}

/** Around all the areas (for the map of the whole garden). */
export const GARDEN_BOUNDS: Bounds = {
  minX: LAKE_AREA.minX,
  maxX: OFFICE_AREA.maxX,
  minZ: TEA_AREA.minZ,
  maxZ: SPA_AREA.maxZ,
};

type GateProp = Extract<Prop, { kind: 'gate' }>;

const GATES: GateProp[] = [
  { kind: 'gate', id: 'tea', x: -12, z: -19.3, rot: 0, width: 3.2 },
  { kind: 'gate', id: 'study', x: 12, z: -19.3, rot: 0, width: 3.2 },
  { kind: 'gate', id: 'lotus', x: -20.3, z: -1, rot: 90, width: 3.2 },
  { kind: 'gate', id: 'main', x: 0, z: 19.5, rot: 0, width: 5 },
];

/** Added after the others so that ids of things (positions in the list) stay put. */
const OFFICE_GATE: GateProp = { kind: 'gate', id: 'office', x: 20.3, z: -1, rot: 90, width: 3.2 };

const TEA_GATE = GATES.find((g) => g.id === 'tea') as GateProp;
const LOTUS_GATE = GATES.find((g) => g.id === 'lotus') as GateProp;
const PLAY_GATE = GATES.find((g) => g.id === 'study') as GateProp;
const MAIN_GATE = GATES.find((g) => g.id === 'main') as GateProp;

/** The lake, its pier, the fishing spots and the anglers' board. */
export const LAKE = { x: -30, z: -1, w: 12, d: 16, pier: { z: -1, length: 5, width: 1.8 } };
const LAKE_PROPS: Prop[] = [
  { kind: 'lake', ...LAKE },
  // The end of the pier and three places along the shore, each facing the water.
  { kind: 'fishingspot', x: -28.4, z: -1, facing: -Math.PI / 2 },
  { kind: 'fishingspot', x: -31, z: -10.2, facing: 0 },
  { kind: 'fishingspot', x: -28.5, z: 8.2, facing: Math.PI },
  { kind: 'fishingspot', x: -37, z: 2.5, facing: Math.PI / 2 },
  { kind: 'fishboard', x: -22.6, z: -6 },
  { kind: 'lantern', x: -23.2, z: -3.4 },
  { kind: 'lantern', x: -23.2, z: 1.4 },
  { kind: 'bench', x: -32.5, z: 8.8, rot: 0 },
  { kind: 'reeds', x: -35.2, z: -8.2 },
  { kind: 'reeds', x: -24.8, z: 6.2 },
  { kind: 'reeds', x: -35.4, z: 6.3 },
  { kind: 'reeds', x: -24.7, z: -8.1 },
  { kind: 'reeds', x: -30, z: 6.6 },
  { kind: 'tree', x: -37, z: -10.8, variant: 0, scale: 1.1 },
  { kind: 'tree', x: -36.8, z: 8.9, variant: 1, scale: 1 },
  { kind: 'gate', id: 'back', x: LAKE_AREA.maxX + 0.3, z: LOTUS_GATE.z, rot: 90, width: 3.2 },
  { kind: 'breadbag', x: -23, z: 3.3 },
];

/** The tea house and what is in it. Counters stand against the back screen. */
export const TEA_HOUSE = { x: -12, z: -28.2 } as const;
const TEA_PROPS: Prop[] = [
  { kind: 'teahouse', x: TEA_HOUSE.x, z: TEA_HOUSE.z },
  { kind: 'teatable', x: TEA_HOUSE.x, z: -27.6 },
  { kind: 'bench', x: TEA_HOUSE.x, z: -26.65, rot: 0, faces: -1 },
  { kind: 'bench', x: TEA_HOUSE.x, z: -28.55, rot: 0, faces: 1 },
  { kind: 'teastove', x: TEA_HOUSE.x - 2.6, z: -30.5 },
  { kind: 'coffeebar', x: TEA_HOUSE.x + 2.6, z: -30.5 },
  { kind: 'lantern', x: TEA_GATE.x - 2.1, z: -23.2 },
  { kind: 'lantern', x: TEA_GATE.x + 2.1, z: -23.2 },
  { kind: 'bamboo', x: -18.4, z: -23.4 },
  { kind: 'bamboo', x: -18.6, z: -31.4 },
  { kind: 'bamboo', x: -5, z: -23.6 },
  { kind: 'bamboo', x: -4.8, z: -31.6 },
  { kind: 'bamboo', x: -18.9, z: -27.4 },
  { kind: 'gate', id: 'back', x: TEA_GATE.x, z: TEA_AREA.maxZ + 0.3, rot: 0, width: 3.2 },
  // Two long tanks either side of the tea house, and a small one by the way in.
  { kind: 'aquarium', x: -17.7, z: -28.4, facing: Math.PI / 2, w: 1.8, variant: 0 },
  { kind: 'aquarium', x: -6.3, z: -28.4, facing: -Math.PI / 2, w: 1.8, variant: 1 },
  { kind: 'aquarium', x: -16.8, z: -23.7, facing: 0, w: 1.1, variant: 2 },
];

/** The play yard: four game tables round a paved square, lanterns by the way in. */
const GAMES_PROPS: Prop[] = [
  { kind: 'gate', id: 'back', x: PLAY_GATE.x, z: GAMES_AREA.maxZ + 0.3, rot: 0, width: 3.2 },
  { kind: 'gametable', x: 7.5, z: -25.6, game: 'oanquan' },
  { kind: 'gametable', x: 16.5, z: -25.6, game: 'caro' },
  { kind: 'gametable', x: 7.5, z: -30, game: 'ganh' },
  { kind: 'gametable', x: 16.5, z: -30, game: 'baucua' },
  { kind: 'lantern', x: PLAY_GATE.x - 2.1, z: -23.2 },
  { kind: 'lantern', x: PLAY_GATE.x + 2.1, z: -23.2 },
  { kind: 'lantern', x: PLAY_GATE.x, z: -32 },
  { kind: 'tree', x: 4.3, z: -22.7, variant: 2, scale: 1.1 },
  { kind: 'tree', x: 19.2, z: -32.2, variant: 0, scale: 1.2 },
  { kind: 'tree', x: 4.2, z: -32.3, variant: 3, scale: 1 },
  { kind: 'bench', x: 19.1, z: -27.8, rot: 90 },
];

/** Personal desks: two rows of four, each with its chair on the south side. */
export const DESK_SPOTS: ReadonlyArray<{ x: number; z: number }> = [-10.5, -6].flatMap((z) =>
  [27, 30.5, 34, 37.5].map((x) => ({ x, z })),
);

/** The shared focus table (pomodoro), south of the desks. */
export const FOCUS_TABLE = { x: 32, z: 2.4 } as const;
/** Its chairs: along x, either side of the table (how far from the middle). */
export const FOCUS_CHAIR_X = [-1, 0, 1] as const;
export const FOCUS_CHAIR_Z = 0.95;

/** The meeting room's table (south of the focus table), its screen at the north end. */
export const MEETING_TABLE = { x: 32.5, z: 9.2 } as const;
/** Its chairs: along z (how far from the middle), either side at this distance in x. */
export const MEETING_CHAIR_Z = [-1.2, -0.4, 0.4, 1.2] as const;
export const MEETING_CHAIR_X = 0.95;

/** The office: desks on a wooden floor (focus table and meeting room to come). */
const OFFICE_PROPS: Prop[] = [
  { kind: 'gate', id: 'back', x: OFFICE_AREA.minX - 0.3, z: OFFICE_GATE.z, rot: 90, width: 3.2 },
  { kind: 'floor', minX: 25, maxX: 39.6, minZ: -12.6, maxZ: -4.2 },
  ...DESK_SPOTS.map((d) => ({ kind: 'desk' as const, x: d.x, z: d.z })),
  { kind: 'floor', minX: 27.4, maxX: 36.6, minZ: 0, maxZ: 4.8 },
  { kind: 'focustable', x: FOCUS_TABLE.x, z: FOCUS_TABLE.z },
  { kind: 'carpet', minX: 29, maxX: 36, minZ: 5.6, maxZ: 11.6 },
  { kind: 'screen', x: MEETING_TABLE.x, z: 6.1, w: 3 },
  { kind: 'meetingtable', x: MEETING_TABLE.x, z: MEETING_TABLE.z },
  { kind: 'bamboo', x: 24.6, z: -12.9 },
  { kind: 'bamboo', x: 39.2, z: -13.2 },
  { kind: 'bamboo', x: 24.4, z: 10.9 },
  { kind: 'tree', x: 39, z: 11, variant: 1, scale: 1.1 },
  { kind: 'tree', x: 22.6, z: -12.6, variant: 2, scale: 1 },
];

/** The pool in the middle of Khu nghỉ (open water, inside its stone rim). */
export const POOL = { x: 0, z: 36, w: 11, d: 7 } as const;
/** The bath house in the north-west corner of Khu nghỉ. */
export const BATH_HOUSE = { minX: -19.5, maxX: -9, minZ: 23, maxZ: 33 } as const;
/** The bedrooms down the east side of Khu nghỉ: four in a row, doors to the west. */
export const BEDROOMS: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
  0, 1, 2, 3,
].map((i) => ({ minX: 11, maxX: 19.6, minZ: 23 + i * 5.6, maxZ: 28.6 + i * 5.6 }));
/** The width of a bedroom door, and how far a bed is from the east wall. */
export const BEDROOM_DOOR = 1.6;

const SPA_PROPS: Prop[] = [
  { kind: 'gate', id: 'back', x: MAIN_GATE.x, z: SPA_AREA.minZ - 0.3, rot: 0, width: 5 },
  { kind: 'pool', ...POOL },
  { kind: 'bathhouse', ...BATH_HOUSE },
  { kind: 'tub', x: -16.6, z: 25.8, size: 2 },
  { kind: 'tub', x: -12, z: 25.8, size: 2 },
  { kind: 'tub', x: -14.3, z: 30, size: 4 },
  ...BEDROOMS.flatMap((r, i): Prop[] => [
    { kind: 'bedroom', ...r, n: i + 1 },
    { kind: 'bed', x: r.maxX - 1.35, z: (r.minZ + r.maxZ) / 2 },
  ]),
  // Loungers by the pool, lanterns along the way in.
  { kind: 'bench', x: -7.6, z: 36, rot: 90 },
  { kind: 'bench', x: 7.6, z: 36, rot: 90 },
  { kind: 'bench', x: 0, z: 42.4, rot: 0 },
  { kind: 'lantern', x: -2.6, z: 23.4 },
  { kind: 'lantern', x: 2.6, z: 23.4 },
  { kind: 'lantern', x: -6.6, z: 31 },
  { kind: 'lantern', x: 6.6, z: 31 },
  { kind: 'bamboo', x: -18.8, z: 44.6 },
  { kind: 'bamboo', x: -8, z: 44.8 },
  { kind: 'bamboo', x: 9.4, z: 45 },
  { kind: 'tree', x: -15, z: 40, variant: 1, scale: 1.1 },
  { kind: 'tree', x: -18.2, z: 36.2, variant: 3, scale: 1 },
];

/** Tết in the courtyard: mai and đào either side of the way in, ông đồ by the đình. */
const TET_PROPS: Prop[] = [
  { kind: 'tettree', x: -4.3, z: 12.6, flower: 'mai' },
  { kind: 'tettree', x: 4.3, z: 12.6, flower: 'dao' },
  { kind: 'ongdo', x: -5.4, z: -9.6 },
];

const FIXTURES: Prop[] = [
  { kind: 'pond', x: 0, z: -4, w: 12, d: 7 },
  { kind: 'pavilion', x: 0, z: -13 },
  { kind: 'wall', minX: -23, maxX: -2.6, z: 19.5 },
  { kind: 'wall', minX: 2.6, maxX: 23, z: 19.5 },
  { kind: 'board', x: -6.5, z: 7 },
  { kind: 'clock', x: 6.5, z: 7.5 },
  { kind: 'altar', x: 6.6, z: -10.2 },
  { kind: 'nest', x: -6.2, z: 12.2 },
  { kind: 'fishfood', x: 1.6, z: 0.25 },
  { kind: 'bench', x: -3.5, z: 1.4, rot: 0 },
  { kind: 'bench', x: 3.5, z: 1.4, rot: 0 },
  { kind: 'bench', x: -8.2, z: -4, rot: 90 },
  { kind: 'bench', x: 8.2, z: -4, rot: 90 },
  ...[
    [-2.6, 15],
    [2.6, 15],
    [-2.6, 9.5],
    [2.6, 9.5],
    [-9.6, 2.6],
    [9.6, 2.6],
    [-9.6, -10.6],
    [9.6, -10.6],
  ].map(([x, z]) => ({ kind: 'lantern' as const, x: x as number, z: z as number })),
];

/** Deterministic pseudo-random numbers so every client sees the same forest. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Inside the walls: a few trees to soften the corners (the ones you can hug and kick). */
function innerTrees(random: () => number): Prop[] {
  const spots: Array<[number, number]> = [
    [-15, 11],
    [15, 11],
    [-16.5, -7],
    [16.5, -7],
    [-11, 15.5],
    [11, 15.5],
    [-16, 3],
    [16.5, 2],
    [-6.5, -16.5],
    [6.5, -16.5],
  ];
  return spots.map(([x, z]) => ({
    kind: 'tree' as const,
    x,
    z,
    variant: Math.floor(random() * 4),
    scale: 0.9 + random() * 0.4,
  }));
}

const INNER_TREES = innerTrees(mulberry32(20261203));

/** What stands in each area (gates, furniture, the trees inside the walls). */
export const AREA_PROPS: Record<AreaId, readonly Prop[]> = {
  courtyard: [...GATES, ...FIXTURES, ...INNER_TREES, OFFICE_GATE, ...TET_PROPS],
  tea: TEA_PROPS,
  lake: LAKE_PROPS,
  games: GAMES_PROPS,
  office: OFFICE_PROPS,
  spa: SPA_PROPS,
};

/**
 * Every prop of the whole garden. Ids of things (seats, lanterns, trees…) are positions in
 * this list, so the order is fixed: new props go at the end of their area's list.
 */
export const COURTYARD_PROPS: readonly Prop[] = [
  ...GATES,
  ...FIXTURES,
  ...TEA_PROPS,
  ...LAKE_PROPS,
  ...INNER_TREES,
  ...GAMES_PROPS,
  OFFICE_GATE,
  ...OFFICE_PROPS,
  ...TET_PROPS,
  ...SPA_PROPS,
];

/**
 * A band of forest around an area, with gaps in front of its gates. Scenery only: these
 * trees cannot be used, and each area grows its own.
 */
function forest(area: AreaId, seed: number, attempts: number): Prop[] {
  const random = mulberry32(seed);
  const b = AREA_BOUNDS[area];
  const band = 13;
  const pad = 1.5;
  const props = AREA_PROPS[area];
  const gaps = props.flatMap((p) => (p.kind === 'gate' ? [p] : []));
  const trees: Array<{ x: number; z: number }> = props.flatMap((p) =>
    p.kind === 'tree' ? [p] : [],
  );
  const out: Prop[] = [];
  for (let i = 0; i < attempts; i++) {
    const x = b.minX - band + random() * (b.maxX - b.minX + 2 * band);
    const z = b.minZ - band + random() * (b.maxZ - b.minZ + 2 * band);
    const variant = Math.floor(random() * 4);
    const scale = 0.9 + random() * 0.7;
    const outside = x < b.minX - pad || x > b.maxX + pad || z < b.minZ - pad || z > b.maxZ + pad;
    if (!outside) continue;
    // Open fields beyond the courtyard's south wall.
    if (area === 'courtyard' && z > b.maxZ - 1) continue;
    if (gaps.some((g) => Math.hypot(g.x - x, g.z - z) < 4.5)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) continue;
    trees.push({ x, z });
    out.push({ kind: 'tree', x, z, variant, scale });
  }
  return out;
}

/** The forest around each area (drawn, not walked into: the area's bounds stop you). */
export const AREA_SCENERY: Record<AreaId, readonly Prop[]> = {
  courtyard: forest('courtyard', 20261203, 280),
  tea: forest('tea', 20261210, 170),
  lake: forest('lake', 20261211, 190),
  games: forest('games', 20261212, 170),
  office: forest('office', 20261213, 230),
  spa: forest('spa', 20261214, 230),
};

/** Paving in each area, running on out through its gates into the forest. */
export const AREA_PATHS: Record<AreaId, readonly Path[]> = {
  courtyard: [
    { a: { x: 0, z: 19.5 }, b: { x: 0, z: 2 }, width: 3 },
    { a: { x: -9.5, z: -2 }, b: { x: -24, z: -1 }, width: 2.4 },
    { a: { x: -9, z: -11 }, b: { x: -12, z: -19.5 }, width: 2.4 },
    { a: { x: 9, z: -11 }, b: { x: 12, z: -19.5 }, width: 2.4 },
    { a: { x: TEA_GATE.x, z: -19.5 }, b: { x: TEA_GATE.x, z: -24 }, width: 2.4 },
    { a: { x: 9.5, z: -2 }, b: { x: 24, z: OFFICE_GATE.z }, width: 2.4 },
  ],
  tea: [{ a: { x: TEA_GATE.x, z: -17 }, b: { x: TEA_GATE.x, z: -25.2 }, width: 2.4 }],
  lake: [{ a: { x: -17, z: LAKE.pier.z }, b: { x: -24, z: LAKE.pier.z }, width: 2.4 }],
  games: [
    { a: { x: PLAY_GATE.x, z: -17 }, b: { x: PLAY_GATE.x, z: -31 }, width: 2.4 },
    { a: { x: 7.5, z: -27.8 }, b: { x: 16.5, z: -27.8 }, width: 2 },
  ],
  office: [
    { a: { x: 17, z: OFFICE_GATE.z }, b: { x: 25, z: OFFICE_GATE.z }, width: 2.4 },
    { a: { x: 25, z: OFFICE_GATE.z }, b: { x: 25, z: -4.2 }, width: 2 },
  ],
  spa: [
    { a: { x: 0, z: 17 }, b: { x: 0, z: POOL.z - POOL.d / 2 - 0.6 }, width: 3 },
    { a: { x: -9, z: 28 }, b: { x: 10.6, z: 28 }, width: 2 },
    { a: { x: 10.6, z: 24 }, b: { x: 10.6, z: 43 }, width: 2 },
  ],
};

/** All paths, for the map of the whole garden. */
export const COURTYARD_PATHS: readonly Path[] = [
  { a: { x: 0, z: 19.5 }, b: { x: 0, z: 2 }, width: 3 },
  { a: { x: -9.5, z: -2 }, b: { x: -20.5, z: -1 }, width: 2.4 },
  { a: { x: -9, z: -11 }, b: { x: -12, z: -19.5 }, width: 2.4 },
  { a: { x: 9, z: -11 }, b: { x: 12, z: -19.5 }, width: 2.4 },
  { a: { x: TEA_GATE.x, z: -19.5 }, b: { x: TEA_GATE.x, z: -25.2 }, width: 2.4 },
  { a: { x: -20, z: LAKE.pier.z }, b: { x: -24, z: LAKE.pier.z }, width: 2.4 },
  { a: { x: PLAY_GATE.x, z: -19.5 }, b: { x: PLAY_GATE.x, z: -31 }, width: 2.4 },
  { a: { x: 7.5, z: -27.8 }, b: { x: 16.5, z: -27.8 }, width: 2 },
  { a: { x: 9.5, z: -2 }, b: { x: 25, z: OFFICE_GATE.z }, width: 2.4 },
  { a: { x: 25, z: OFFICE_GATE.z }, b: { x: 25, z: -4.2 }, width: 2 },
  { a: { x: 0, z: 19.5 }, b: { x: 0, z: POOL.z - POOL.d / 2 - 0.6 }, width: 3 },
  { a: { x: -9, z: 28 }, b: { x: 10.6, z: 28 }, width: 2 },
  { a: { x: 10.6, z: 24 }, b: { x: 10.6, z: 43 }, width: 2 },
];

/** The paved square around the pond and in front of the pavilion. */
export const COURTYARD_PLAZA = { minX: -10, maxX: 10, minZ: -11.5, maxZ: 3 } as const;

// Far enough inside that the camera behind the player clears the main gate roof.
export const COURTYARD_SPAWN = { x: 0, z: 12, facing: Math.PI } as const;

/** Where the gates lead. `open: false` gates show "coming soon". */
export const GATE_INFO: Record<GateId, { open: boolean }> = {
  tea: { open: true },
  study: { open: true },
  lotus: { open: true },
  office: { open: true },
  main: { open: true },
  back: { open: true },
};

function footprint(p: Prop): Obstacle[] {
  switch (p.kind) {
    case 'tree':
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.45 * p.scale }];
    case 'lantern':
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.35 }];
    case 'clock':
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.4 }];
    case 'nest':
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.3 }];
    case 'fishfood':
    case 'breadbag':
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.25 }];
    case 'aquarium': {
      // The cabinet, long side across the way it faces.
      const sideways = Math.abs(Math.sin(p.facing)) > 0.5;
      const [hw, hd] = sideways ? [0.3, p.w / 2] : [p.w / 2, 0.3];
      return [{ kind: 'box', minX: p.x - hw, maxX: p.x + hw, minZ: p.z - hd, maxZ: p.z + hd }];
    }
    case 'bamboo':
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.55 }];
    case 'teahouse': {
      // Four corner posts and the screen across the back.
      const posts = [-4.3, 4.3].flatMap((dx) =>
        [2.8, -2.8].map((dz) => ({ kind: 'circle' as const, x: p.x + dx, z: p.z + dz, r: 0.2 })),
      );
      return [
        ...posts,
        { kind: 'box', minX: p.x - 4.5, maxX: p.x + 4.5, minZ: p.z - 3.1, maxZ: p.z - 2.8 },
      ];
    }
    case 'lake': {
      // Open water plus its stone rim, leaving the pier walkable.
      const rim = 0.3;
      const minX = p.x - p.w / 2 - rim;
      const maxX = p.x + p.w / 2 + rim;
      const minZ = p.z - p.d / 2 - rim;
      const maxZ = p.z + p.d / 2 + rim;
      const pierN = p.pier.z - p.pier.width / 2;
      const pierS = p.pier.z + p.pier.width / 2;
      const pierEnd = p.x + p.w / 2 - p.pier.length;
      return [
        { kind: 'box', minX, maxX, minZ, maxZ: pierN },
        { kind: 'box', minX, maxX, minZ: pierS, maxZ },
        { kind: 'box', minX, maxX: pierEnd, minZ: pierN, maxZ: pierS },
      ];
    }
    case 'fishboard':
      return [{ kind: 'box', minX: p.x - 0.2, maxX: p.x + 0.2, minZ: p.z - 1, maxZ: p.z + 1 }];
    case 'fishingspot':
    case 'reeds':
      return [];
    case 'altar':
      return [
        { kind: 'box', minX: p.x - 0.45, maxX: p.x + 0.45, minZ: p.z - 0.3, maxZ: p.z + 0.3 },
      ];
    case 'teatable':
      return [{ kind: 'box', minX: p.x - 0.9, maxX: p.x + 0.9, minZ: p.z - 0.4, maxZ: p.z + 0.4 }];
    case 'teastove':
    case 'coffeebar':
      return [{ kind: 'box', minX: p.x - 0.8, maxX: p.x + 0.8, minZ: p.z - 0.3, maxZ: p.z + 0.3 }];
    case 'bench': {
      const [hw, hd] = p.rot === 0 ? [1.0, 0.3] : [0.3, 1.0];
      return [{ kind: 'box', minX: p.x - hw, maxX: p.x + hw, minZ: p.z - hd, maxZ: p.z + hd }];
    }
    case 'board':
      return [{ kind: 'box', minX: p.x - 1.4, maxX: p.x + 1.4, minZ: p.z - 0.2, maxZ: p.z + 0.2 }];
    case 'gate': {
      const half = p.width / 2;
      const posts: Vec2[] =
        p.rot === 0
          ? [
              { x: p.x - half, z: p.z },
              { x: p.x + half, z: p.z },
            ]
          : [
              { x: p.x, z: p.z - half },
              { x: p.x, z: p.z + half },
            ];
      return posts.map((c) => ({ kind: 'circle' as const, x: c.x, z: c.z, r: 0.3 }));
    }
    case 'pavilion':
      return [{ kind: 'box', minX: p.x - 3.6, maxX: p.x + 3.6, minZ: p.z - 3.1, maxZ: p.z + 2.6 }];
    case 'pond': {
      // Includes the stone rim and railing.
      const hw = p.w / 2 + 0.35;
      const hd = p.d / 2 + 0.35;
      return [{ kind: 'box', minX: p.x - hw, maxX: p.x + hw, minZ: p.z - hd, maxZ: p.z + hd }];
    }
    case 'wall':
      return [{ kind: 'box', minX: p.minX, maxX: p.maxX, minZ: p.z - 0.35, maxZ: p.z + 0.35 }];
    case 'desk':
      // The desk, and the chair in front of it.
      return [
        { kind: 'box', minX: p.x - 0.75, maxX: p.x + 0.75, minZ: p.z - 0.38, maxZ: p.z + 0.38 },
        { kind: 'circle', x: p.x, z: p.z + DESK_CHAIR_OFFSET, r: 0.22 },
      ];
    case 'focustable':
      return [
        { kind: 'box', minX: p.x - 1.7, maxX: p.x + 1.7, minZ: p.z - 0.5, maxZ: p.z + 0.5 },
        ...FOCUS_CHAIR_X.flatMap((dx) =>
          [-FOCUS_CHAIR_Z, FOCUS_CHAIR_Z].map((dz) => ({
            kind: 'circle' as const,
            x: p.x + dx,
            z: p.z + dz,
            r: 0.2,
          })),
        ),
      ];
    case 'meetingtable':
      return [
        { kind: 'box', minX: p.x - 0.6, maxX: p.x + 0.6, minZ: p.z - 1.7, maxZ: p.z + 1.7 },
        ...MEETING_CHAIR_Z.flatMap((dz) =>
          [-MEETING_CHAIR_X, MEETING_CHAIR_X].map((dx) => ({
            kind: 'circle' as const,
            x: p.x + dx,
            z: p.z + dz,
            r: 0.2,
          })),
        ),
      ];
    case 'screen':
      return [
        { kind: 'box', minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - 0.2, maxZ: p.z + 0.2 },
      ];
    case 'floor':
    case 'carpet':
    case 'tettree':
    case 'ongdo':
    case 'pool':
      return [];
    case 'tub': {
      const r = TUB_RADIUS[p.size];
      return [{ kind: 'circle', x: p.x, z: p.z, r }];
    }
    case 'bathhouse': {
      // A low screen along the north, west and south sides; open to the east.
      const t = 0.12;
      return [
        { kind: 'box', minX: p.minX, maxX: p.maxX, minZ: p.minZ - t, maxZ: p.minZ + t },
        { kind: 'box', minX: p.minX - t, maxX: p.minX + t, minZ: p.minZ, maxZ: p.maxZ },
        { kind: 'box', minX: p.minX, maxX: p.maxX, minZ: p.maxZ - t, maxZ: p.maxZ + t },
      ];
    }
    case 'bedroom': {
      const t = 0.1;
      const mid = (p.minZ + p.maxZ) / 2;
      const half = BEDROOM_DOOR / 2;
      return [
        { kind: 'box', minX: p.minX, maxX: p.maxX, minZ: p.minZ - t, maxZ: p.minZ + t },
        { kind: 'box', minX: p.minX, maxX: p.maxX, minZ: p.maxZ - t, maxZ: p.maxZ + t },
        { kind: 'box', minX: p.maxX - t, maxX: p.maxX + t, minZ: p.minZ, maxZ: p.maxZ },
        // The west wall, either side of the door.
        { kind: 'box', minX: p.minX - t, maxX: p.minX + t, minZ: p.minZ, maxZ: mid - half },
        { kind: 'box', minX: p.minX - t, maxX: p.minX + t, minZ: mid + half, maxZ: p.maxZ },
      ];
    }
    case 'bed':
      return [
        {
          kind: 'box',
          minX: p.x - BED.length / 2,
          maxX: p.x + BED.length / 2,
          minZ: p.z - BED.width / 2,
          maxZ: p.z + BED.width / 2,
        },
      ];
    case 'gametable': {
      // The bầu cua mat is the biggest; the duels are a low table with a cushion each side.
      const [hw, hd] = p.game === 'baucua' ? [1.1, 0.8] : [0.75, 0.5];
      return [{ kind: 'box', minX: p.x - hw, maxX: p.x + hw, minZ: p.z - hd, maxZ: p.z + hd }];
    }
  }
}

/** Hot tubs: outer radius (the rim) by how many fit in. */
export const TUB_RADIUS: Record<2 | 4, number> = { 2: 0.95, 4: 1.35 };
/** A double bed: length along x, width along z. */
export const BED = { length: 2.2, width: 1.7 } as const;

/** In the pool's open water (where you swim)? `margin` keeps you off the rim. */
export function inPool(p: Vec2, margin = 0): boolean {
  return (
    Math.abs(p.x - POOL.x) <= POOL.w / 2 - margin && Math.abs(p.z - POOL.z) <= POOL.d / 2 - margin
  );
}

/** How far south of a desk's middle its chair stands. */
export const DESK_CHAIR_OFFSET = 0.75;

/** What the props take up on the ground (for the minimap). */
export const PROP_OBSTACLES: Obstacle[] = COURTYARD_PROPS.flatMap(footprint);

/** Each area's walls and furniture: you stay inside its bounds. */
export const AREA_WORLDS: Record<AreaId, CollisionWorld> = {
  courtyard: { bounds: YARD, obstacles: AREA_PROPS.courtyard.flatMap(footprint) },
  tea: { bounds: TEA_AREA, obstacles: AREA_PROPS.tea.flatMap(footprint) },
  lake: { bounds: LAKE_AREA, obstacles: AREA_PROPS.lake.flatMap(footprint) },
  games: { bounds: GAMES_AREA, obstacles: AREA_PROPS.games.flatMap(footprint) },
  office: { bounds: OFFICE_AREA, obstacles: AREA_PROPS.office.flatMap(footprint) },
  spa: { bounds: SPA_AREA, obstacles: AREA_PROPS.spa.flatMap(footprint) },
};

/** The main courtyard's collision world. */
export const COURTYARD: CollisionWorld = AREA_WORLDS.courtyard;

/** The gate of `area` within `range` metres of `p`, if any. */
export function nearbyGate(p: Vec2, range = 3, area: AreaId = 'courtyard'): GateId | null {
  let best: { id: GateId; d: number } | null = null;
  for (const prop of AREA_PROPS[area]) {
    if (prop.kind !== 'gate') continue;
    const d = Math.hypot(prop.x - p.x, prop.z - p.z);
    if (d <= range && (!best || d < best.d)) best = { id: prop.id, d };
  }
  return best?.id ?? null;
}

// ── Going from one area to another ────────────────────────────────────────────

/** Which area each open gate leads to. */
const LEADS_TO: Partial<Record<GateId, AreaId>> = {
  tea: 'tea',
  lotus: 'lake',
  study: 'games',
  office: 'office',
  main: 'spa',
  back: 'courtyard',
};

/** Where you come out (just inside the gate, facing in), by `from>to`. */
const ARRIVALS: Record<string, { x: number; z: number; facing: number }> = {
  'courtyard>tea': { x: TEA_GATE.x, z: -23.2, facing: Math.PI },
  'courtyard>lake': { x: -23.6, z: LOTUS_GATE.z, facing: -Math.PI / 2 },
  'tea>courtyard': { x: TEA_GATE.x, z: -16.8, facing: 0 },
  'lake>courtyard': { x: -17.8, z: LOTUS_GATE.z, facing: Math.PI / 2 },
  'courtyard>games': { x: PLAY_GATE.x, z: -23.2, facing: Math.PI },
  'games>courtyard': { x: PLAY_GATE.x, z: -16.8, facing: 0 },
  'courtyard>office': { x: 23.6, z: OFFICE_GATE.z, facing: Math.PI / 2 },
  'office>courtyard': { x: 17.8, z: OFFICE_GATE.z, facing: -Math.PI / 2 },
  'courtyard>spa': { x: MAIN_GATE.x, z: 23.4, facing: 0 },
  'spa>courtyard': { x: MAIN_GATE.x, z: 16.8, facing: Math.PI },
};

export interface Exit {
  gate: GateId;
  to: AreaId;
  x: number;
  z: number;
  rot: 0 | 90;
  width: number;
  /** The edge of the area the gate stands on (z for rot 0, x for rot 90). */
  edge: number;
  /** Where you appear in `to`. */
  arrive: { x: number; z: number; facing: number };
}

function exitsOf(area: AreaId): Exit[] {
  return AREA_PROPS[area].flatMap((p) => {
    if (p.kind !== 'gate' || !GATE_INFO[p.id].open) return [];
    const to = LEADS_TO[p.id];
    const arrive = to && ARRIVALS[`${area}>${to}`];
    if (!to || !arrive) return [];
    const b = AREA_BOUNDS[area];
    const edge =
      p.rot === 0
        ? Math.abs(p.z - b.minZ) < Math.abs(p.z - b.maxZ)
          ? b.minZ
          : b.maxZ
        : Math.abs(p.x - b.minX) < Math.abs(p.x - b.maxX)
          ? b.minX
          : b.maxX;
    return [{ gate: p.id, to, x: p.x, z: p.z, rot: p.rot, width: p.width, edge, arrive }];
  });
}

/** The open gates of each area and where they lead. */
export const AREA_EXITS: Record<AreaId, readonly Exit[]> = {
  courtyard: exitsOf('courtyard'),
  tea: exitsOf('tea'),
  lake: exitsOf('lake'),
  games: exitsOf('games'),
  office: exitsOf('office'),
  spa: exitsOf('spa'),
};

/** Walking this close (m) to the area's edge inside an open gate takes you through. */
export const EXIT_DEPTH = 1;

/**
 * The gate `p` is walking through, if any: within the opening and up against the edge of
 * the area. `slack` widens it (the server allows for positions that lag a little).
 */
export function exitAt(area: AreaId, p: Vec2, slack = 0): Exit | null {
  for (const e of AREA_EXITS[area]) {
    const along = e.rot === 0 ? Math.abs(p.x - e.x) : Math.abs(p.z - e.z);
    const across = e.rot === 0 ? Math.abs(p.z - e.edge) : Math.abs(p.x - e.edge);
    if (along <= e.width / 2 - 0.2 + slack && across <= EXIT_DEPTH + slack) return e;
  }
  return null;
}

/** Each area's starting point when you arrive without coming through a gate. */
export const AREA_SPAWNS: Record<AreaId, { x: number; z: number; facing: number }> = {
  courtyard: COURTYARD_SPAWN,
  tea: ARRIVALS['courtyard>tea'] as { x: number; z: number; facing: number },
  lake: ARRIVALS['courtyard>lake'] as { x: number; z: number; facing: number },
  games: ARRIVALS['courtyard>games'] as { x: number; z: number; facing: number },
  office: ARRIVALS['courtyard>office'] as { x: number; z: number; facing: number },
  spa: ARRIVALS['courtyard>spa'] as { x: number; z: number; facing: number },
};
