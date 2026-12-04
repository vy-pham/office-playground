import type { Bounds, CollisionWorld, Obstacle, Vec2 } from './collision';

/**
 * Sân chính, the main courtyard. Units are metres (a character is ~1.6 m tall).
 * North is −z, so the camera starts south of the player looking north.
 *
 * The layout is data: the web app renders each prop and the collision shapes come from the
 * same list, so scenery and walls cannot drift apart.
 */

export type GateId = 'tea' | 'study' | 'lotus' | 'main';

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
  | { kind: 'wall'; minX: number; maxX: number; z: number };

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

/**
 * Everything walkable lies inside this rectangle: the yard, the tea clearing north of it and
 * the lake west of it.
 * The rest of the rectangle is forest, closed off by the invisible `BARRIERS` below.
 */
const BOUNDS: Bounds = {
  minX: LAKE_AREA.minX,
  maxX: YARD.maxX,
  minZ: TEA_AREA.minZ,
  maxZ: YARD.maxZ,
};
export const COURTYARD_BOUNDS = BOUNDS;

type GateProp = Extract<Prop, { kind: 'gate' }>;

const GATES: GateProp[] = [
  { kind: 'gate', id: 'tea', x: -12, z: -19.3, rot: 0, width: 3.2 },
  { kind: 'gate', id: 'study', x: 12, z: -19.3, rot: 0, width: 3.2 },
  { kind: 'gate', id: 'lotus', x: -20.3, z: -1, rot: 90, width: 3.2 },
  { kind: 'gate', id: 'main', x: 0, z: 19.5, rot: 0, width: 5 },
];

const TEA_GATE = GATES.find((g) => g.id === 'tea') as GateProp;
const LOTUS_GATE = GATES.find((g) => g.id === 'lotus') as GateProp;

/**
 * North of the yard is forest except for a path through the tea gate into the clearing.
 * These boxes (not drawn: trees stand there) keep people in the open.
 */
const BARRIERS: Obstacle[] = [
  // Either side of the tea gate, between the yard and the clearing.
  {
    kind: 'box',
    minX: -40,
    maxX: TEA_GATE.x - TEA_GATE.width / 2,
    minZ: TEA_AREA.maxZ,
    maxZ: YARD.minZ,
  },
  {
    kind: 'box',
    minX: TEA_GATE.x + TEA_GATE.width / 2,
    maxX: 40,
    minZ: TEA_AREA.maxZ,
    maxZ: YARD.minZ,
  },
  // East of the clearing.
  { kind: 'box', minX: TEA_AREA.maxX, maxX: 40, minZ: -60, maxZ: TEA_AREA.maxZ },
  // West of the yard: forest north and south of the lake shore…
  { kind: 'box', minX: -60, maxX: YARD.minX, minZ: -60, maxZ: LAKE_AREA.minZ },
  { kind: 'box', minX: -60, maxX: YARD.minX, minZ: LAKE_AREA.maxZ, maxZ: 60 },
  // …and between the yard and the shore, except through the lotus gate.
  {
    kind: 'box',
    minX: LAKE_AREA.maxX,
    maxX: YARD.minX,
    minZ: LAKE_AREA.minZ,
    maxZ: LOTUS_GATE.z - LOTUS_GATE.width / 2,
  },
  {
    kind: 'box',
    minX: LAKE_AREA.maxX,
    maxX: YARD.minX,
    minZ: LOTUS_GATE.z + LOTUS_GATE.width / 2,
    maxZ: LAKE_AREA.maxZ,
  },
];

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

function makeTrees(): Prop[] {
  const random = mulberry32(20261203);
  const trees: Prop[] = [];
  // Inside the walls: a few trees to soften the corners.
  const inner: Array<[number, number]> = [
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
  for (const [x, z] of inner) {
    trees.push({
      kind: 'tree',
      x,
      z,
      variant: Math.floor(random() * 4),
      scale: 0.9 + random() * 0.4,
    });
  }
  // A ring of forest outside the walkable area, with gaps in front of the gates and a
  // clearing for the tea house.
  const gaps = GATES.map((g) => ({ x: g.x, z: g.z }));
  const m = 1.2;
  const inClearing = (x: number, z: number) =>
    (x > TEA_AREA.minX - m && x < TEA_AREA.maxX + m && z > TEA_AREA.minZ - m && z < YARD.minZ) ||
    (x > LAKE_AREA.minX - m && x < YARD.minX && z > LAKE_AREA.minZ - m && z < LAKE_AREA.maxZ + m);
  for (let i = 0; i < 300; i++) {
    const x = -48 + random() * 82;
    const z = -44 + random() * 72;
    const outside = x < YARD.minX - 1.5 || x > YARD.maxX + 1.5 || z < YARD.minZ - 1.5;
    if (!outside || z > 18 || inClearing(x, z)) continue;
    if (gaps.some((g) => Math.hypot(g.x - x, g.z - z) < 4.5)) continue;
    if (trees.some((t) => t.kind === 'tree' && Math.hypot(t.x - x, t.z - z) < 2.6)) continue;
    trees.push({
      kind: 'tree',
      x,
      z,
      variant: Math.floor(random() * 4),
      scale: 0.9 + random() * 0.7,
    });
  }
  return trees;
}

export const COURTYARD_PROPS: readonly Prop[] = [
  ...GATES,
  ...FIXTURES,
  ...TEA_PROPS,
  ...LAKE_PROPS,
  ...makeTrees(),
];

export const COURTYARD_PATHS: readonly Path[] = [
  { a: { x: 0, z: 19.5 }, b: { x: 0, z: 2 }, width: 3 },
  { a: { x: -9.5, z: -2 }, b: { x: -20.5, z: -1 }, width: 2.4 },
  { a: { x: -9, z: -11 }, b: { x: -12, z: -19.5 }, width: 2.4 },
  { a: { x: 9, z: -11 }, b: { x: 12, z: -19.5 }, width: 2.4 },
  { a: { x: TEA_GATE.x, z: -19.5 }, b: { x: TEA_GATE.x, z: -25.2 }, width: 2.4 },
  { a: { x: -20, z: LAKE.pier.z }, b: { x: -24, z: LAKE.pier.z }, width: 2.4 },
];

/** The paved square around the pond and in front of the pavilion. */
export const COURTYARD_PLAZA = { minX: -10, maxX: 10, minZ: -11.5, maxZ: 3 } as const;

// Far enough inside that the camera behind the player clears the main gate roof.
export const COURTYARD_SPAWN = { x: 0, z: 12, facing: Math.PI } as const;

/** Where the gates lead. `open: false` gates show "coming soon". */
export const GATE_INFO: Record<GateId, { open: boolean }> = {
  tea: { open: true },
  study: { open: false },
  lotus: { open: true },
  main: { open: false },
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
      return [{ kind: 'circle', x: p.x, z: p.z, r: 0.25 }];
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
  }
}

/** What the props take up on the ground (for the minimap). */
export const PROP_OBSTACLES: Obstacle[] = COURTYARD_PROPS.flatMap(footprint);

export const COURTYARD: CollisionWorld = {
  bounds: BOUNDS,
  obstacles: [...COURTYARD_PROPS.flatMap(footprint), ...BARRIERS],
};

/** The gate within `range` metres of `p`, if any. */
export function nearbyGate(p: Vec2, range = 3): GateId | null {
  let best: { id: GateId; d: number } | null = null;
  for (const prop of COURTYARD_PROPS) {
    if (prop.kind !== 'gate') continue;
    const d = Math.hypot(prop.x - p.x, prop.z - p.z);
    if (d <= range && (!best || d < best.d)) best = { id: prop.id, d };
  }
  return best?.id ?? null;
}
