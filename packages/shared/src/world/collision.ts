/**
 * 2D collision on the ground plane (x, z). Characters are circles; scenery is circles or
 * axis-aligned boxes. Shared so the server can validate positions the same way later.
 */

export interface Vec2 {
  x: number;
  z: number;
}

export type Obstacle =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number };

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CollisionWorld {
  bounds: Bounds;
  obstacles: readonly Obstacle[];
}

const EPS = 1e-6;

/** Pushes a circle at `p` (radius `r`) out of one obstacle. Returns the corrected point. */
export function resolveObstacle(p: Vec2, r: number, o: Obstacle): Vec2 {
  if (o.kind === 'circle') {
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const dist = Math.hypot(dx, dz);
    const min = r + o.r;
    if (dist >= min) return p;
    if (dist < EPS) return { x: o.x, z: o.z + min };
    const k = min / dist;
    return { x: o.x + dx * k, z: o.z + dz * k };
  }

  const qx = Math.min(Math.max(p.x, o.minX), o.maxX);
  const qz = Math.min(Math.max(p.z, o.minZ), o.maxZ);
  const dx = p.x - qx;
  const dz = p.z - qz;
  const dist = Math.hypot(dx, dz);
  if (dist >= r) return p;
  if (dist > EPS) {
    const k = r / dist;
    return { x: qx + dx * k, z: qz + dz * k };
  }
  // Centre is inside the box: leave through the nearest side.
  const exits = [
    { d: p.x - o.minX, x: o.minX - r, z: p.z },
    { d: o.maxX - p.x, x: o.maxX + r, z: p.z },
    { d: p.z - o.minZ, x: p.x, z: o.minZ - r },
    { d: o.maxZ - p.z, x: p.x, z: o.maxZ + r },
  ];
  exits.sort((a, b) => a.d - b.d);
  const best = exits[0] as { x: number; z: number };
  return { x: best.x, z: best.z };
}

export function clampToBounds(p: Vec2, r: number, b: Bounds): Vec2 {
  return {
    x: Math.min(Math.max(p.x, b.minX + r), b.maxX - r),
    z: Math.min(Math.max(p.z, b.minZ + r), b.maxZ - r),
  };
}

/**
 * Moves a circle by `delta`, sliding along anything it bumps into. Long moves are split
 * into steps no longer than half the radius so fast movers cannot tunnel through thin walls.
 */
export function moveCircle(from: Vec2, delta: Vec2, r: number, world: CollisionWorld): Vec2 {
  const length = Math.hypot(delta.x, delta.z);
  const steps = Math.max(1, Math.ceil(length / (r * 0.5)));
  let p = from;
  for (let s = 0; s < steps; s++) {
    p = { x: p.x + delta.x / steps, z: p.z + delta.z / steps };
    // A few passes settle corners where two obstacles push against each other.
    for (let pass = 0; pass < 3; pass++) {
      for (const o of world.obstacles) p = resolveObstacle(p, r, o);
    }
    p = clampToBounds(p, r, world.bounds);
  }
  return p;
}

/** True when a circle at `p` overlaps nothing and is inside the bounds. */
export function isFree(p: Vec2, r: number, world: CollisionWorld): boolean {
  const clamped = clampToBounds(p, r, world.bounds);
  if (Math.abs(clamped.x - p.x) > EPS || Math.abs(clamped.z - p.z) > EPS) return false;
  return world.obstacles.every((o) => {
    const q = resolveObstacle(p, r, o);
    return Math.abs(q.x - p.x) < EPS && Math.abs(q.z - p.z) < EPS;
  });
}
