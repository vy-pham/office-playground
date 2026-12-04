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
  | { kind: 'bench'; x: number; z: number; rot: 0 | 90 }
  | { kind: 'board'; x: number; z: number }
  | { kind: 'clock'; x: number; z: number }
  /** A bird's nest on a wooden post, with a sack of birdseed at its foot. */
  | { kind: 'nest'; x: number; z: number }
  /** A sack of fish food at the edge of the pond. */
  | { kind: 'fishfood'; x: number; z: number }
  /** rot 0 = gate spans x and you walk through it along z; rot 90 = the other way. */
  | { kind: 'gate'; id: GateId; x: number; z: number; rot: 0 | 90; width: number }
  | { kind: 'pavilion'; x: number; z: number }
  | { kind: 'pond'; x: number; z: number; w: number; d: number }
  | { kind: 'wall'; minX: number; maxX: number; z: number };

/** A walkable strip of paving, from `a` to `b`. Visual only. */
export interface Path {
  a: Vec2;
  b: Vec2;
  width: number;
}

export const PLAYER_RADIUS = 0.35;

const BOUNDS: Bounds = { minX: -20, maxX: 20, minZ: -18.6, maxZ: 18.9 };
/** The walkable rectangle. */
export const COURTYARD_BOUNDS = BOUNDS;

type GateProp = Extract<Prop, { kind: 'gate' }>;

const GATES: GateProp[] = [
  { kind: 'gate', id: 'tea', x: -12, z: -19.3, rot: 0, width: 3.2 },
  { kind: 'gate', id: 'study', x: 12, z: -19.3, rot: 0, width: 3.2 },
  { kind: 'gate', id: 'lotus', x: -20.3, z: -1, rot: 90, width: 3.2 },
  { kind: 'gate', id: 'main', x: 0, z: 19.5, rot: 0, width: 5 },
];

const FIXTURES: Prop[] = [
  { kind: 'pond', x: 0, z: -4, w: 12, d: 7 },
  { kind: 'pavilion', x: 0, z: -13 },
  { kind: 'wall', minX: -23, maxX: -2.6, z: 19.5 },
  { kind: 'wall', minX: 2.6, maxX: 23, z: 19.5 },
  { kind: 'board', x: -6.5, z: 7 },
  { kind: 'clock', x: 6.5, z: 7.5 },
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
  // A ring of forest outside the walkable area, with gaps in front of the gates.
  const gaps = GATES.map((g) => ({ x: g.x, z: g.z }));
  for (let i = 0; i < 140; i++) {
    const x = -34 + random() * 68;
    const z = -32 + random() * 60;
    const outside = x < BOUNDS.minX - 1.5 || x > BOUNDS.maxX + 1.5 || z < BOUNDS.minZ - 1.5;
    if (!outside || z > 18) continue;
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

export const COURTYARD_PROPS: readonly Prop[] = [...GATES, ...FIXTURES, ...makeTrees()];

export const COURTYARD_PATHS: readonly Path[] = [
  { a: { x: 0, z: 19.5 }, b: { x: 0, z: 2 }, width: 3 },
  { a: { x: -9.5, z: -2 }, b: { x: -20.5, z: -1 }, width: 2.4 },
  { a: { x: -9, z: -11 }, b: { x: -12, z: -19.5 }, width: 2.4 },
  { a: { x: 9, z: -11 }, b: { x: 12, z: -19.5 }, width: 2.4 },
];

/** The paved square around the pond and in front of the pavilion. */
export const COURTYARD_PLAZA = { minX: -10, maxX: 10, minZ: -11.5, maxZ: 3 } as const;

// Far enough inside that the camera behind the player clears the main gate roof.
export const COURTYARD_SPAWN = { x: 0, z: 12, facing: Math.PI } as const;

/** Where the gates lead. `open: false` gates show "coming soon". */
export const GATE_INFO: Record<GateId, { open: boolean }> = {
  tea: { open: false },
  study: { open: false },
  lotus: { open: false },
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

export const COURTYARD: CollisionWorld = {
  bounds: BOUNDS,
  obstacles: COURTYARD_PROPS.flatMap(footprint),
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
