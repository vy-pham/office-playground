import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { type CollisionWorld, isFree, moveCircle, type Vec2 } from './collision';
import { COURTYARD, COURTYARD_PROPS, COURTYARD_SPAWN, PLAYER_RADIUS } from './courtyard';
import { buildNavGrid, findPath, lineIsClear, nearestWalkable } from './pathfinding';

const grid = buildNavGrid(COURTYARD, PLAYER_RADIUS);
const spawn: Vec2 = { x: COURTYARD_SPAWN.x, z: COURTYARD_SPAWN.z };

/** Walks the waypoints with the real movement code; returns where the character ends up. */
function follow(from: Vec2, path: Vec2[], world: CollisionWorld = COURTYARD): Vec2 {
  let p = from;
  for (const w of path) {
    for (let i = 0; i < 2000; i++) {
      const dx = w.x - p.x;
      const dz = w.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) break;
      const step = Math.min(0.1, d);
      p = moveCircle(p, { x: (dx / d) * step, z: (dz / d) * step }, PLAYER_RADIUS, world);
    }
  }
  return p;
}

describe('findPath', () => {
  it('goes straight when nothing is in the way', () => {
    const to = { x: 0, z: 8 };
    expect(findPath(grid, spawn, to)).toEqual([to]);
  });

  it('routes around the pond to the pavilion steps', () => {
    const to = { x: 0, z: -9.6 };
    const path = findPath(grid, spawn, to);
    expect(path).not.toBeNull();
    // A detour, but string-pulled into a handful of straight legs.
    expect((path as Vec2[]).length).toBeGreaterThan(1);
    expect((path as Vec2[]).length).toBeLessThan(6);
    const end = follow(spawn, path as Vec2[]);
    expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(0.15);
  });

  it('every leg of the route is clear', () => {
    const path = findPath(grid, spawn, { x: 12, z: -18 }) as Vec2[];
    let a = spawn;
    for (const b of path) {
      expect(lineIsClear(grid, a, b)).toBe(true);
      a = b;
    }
  });

  it('reaches every gate', () => {
    for (const g of COURTYARD_PROPS) {
      if (g.kind !== 'gate' || g.id === 'main') continue;
      const path = findPath(grid, spawn, { x: g.x, z: g.z });
      expect(path, g.id).not.toBeNull();
      const end = follow(spawn, path as Vec2[]);
      expect(Math.hypot(end.x - g.x, end.z - g.z), g.id).toBeLessThan(2.5);
    }
  });

  it('moves a destination inside an obstacle to the nearest free spot', () => {
    const inPond = { x: 0, z: -4 };
    const snapped = nearestWalkable(grid, inPond) as Vec2;
    expect(isFree(snapped, PLAYER_RADIUS, COURTYARD)).toBe(true);
    const path = findPath(grid, spawn, inPond) as Vec2[];
    expect(path.at(-1)).toEqual(snapped);
  });

  it('returns null when the destination is walled off', () => {
    const boxed: CollisionWorld = {
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      obstacles: [
        { kind: 'box', minX: 2, maxX: 8, minZ: 2, maxZ: 2.5 },
        { kind: 'box', minX: 2, maxX: 8, minZ: 7.5, maxZ: 8 },
        { kind: 'box', minX: 2, maxX: 2.5, minZ: 2, maxZ: 8 },
        { kind: 'box', minX: 7.5, maxX: 8, minZ: 2, maxZ: 8 },
      ],
    };
    const g = buildNavGrid(boxed, 0.35);
    expect(findPath(g, { x: -5, z: -5 }, { x: 5, z: 5 })).toBeNull();
  });

  it('is fast enough to run on every click', () => {
    const start = performance.now();
    for (let i = 0; i < 20; i++) findPath(grid, spawn, { x: -12, z: -18 });
    expect((performance.now() - start) / 20).toBeLessThan(20);
  });
});
