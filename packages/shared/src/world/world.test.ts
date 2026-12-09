import { describe, expect, it } from 'vitest';
import { type CollisionWorld, isFree, moveCircle, resolveObstacle, type Vec2 } from './collision';
import {
  AREA_PROPS,
  COURTYARD,
  COURTYARD_PROPS,
  COURTYARD_SPAWN,
  nearbyGate,
  PLAYER_RADIUS,
} from './courtyard';

const open: CollisionWorld = {
  bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
  obstacles: [],
};

describe('moveCircle', () => {
  it('moves freely in open space', () => {
    const p = moveCircle({ x: 0, z: 0 }, { x: 1, z: -2 }, 0.5, open);
    expect(p.x).toBeCloseTo(1);
    expect(p.z).toBeCloseTo(-2);
  });

  it('stops at the bounds', () => {
    const p = moveCircle({ x: 9, z: 0 }, { x: 5, z: 0 }, 0.5, open);
    expect(p).toEqual({ x: 9.5, z: 0 });
  });

  it('slides along a wall instead of stopping', () => {
    const world: CollisionWorld = {
      ...open,
      obstacles: [{ kind: 'box', minX: -5, maxX: 5, minZ: -1, maxZ: 0 }],
    };
    // Walking diagonally into the wall keeps the sideways part of the move.
    const p = moveCircle({ x: 0, z: 1 }, { x: 1, z: -1 }, 0.5, world);
    expect(p.z).toBeCloseTo(0.5);
    expect(p.x).toBeCloseTo(1);
  });

  it('cannot tunnel through a thin wall with a big step', () => {
    const world: CollisionWorld = {
      ...open,
      obstacles: [{ kind: 'box', minX: -5, maxX: 5, minZ: -0.05, maxZ: 0.05 }],
    };
    const p = moveCircle({ x: 0, z: 2 }, { x: 0, z: -6 }, 0.3, world);
    expect(p.z).toBeGreaterThan(0);
  });

  it('is pushed out of circles', () => {
    const p = resolveObstacle({ x: 0.2, z: 0 }, 0.5, { kind: 'circle', x: 0, z: 0, r: 0.5 });
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1);
  });

  it('leaves a box through the nearest side when it starts inside', () => {
    const p = resolveObstacle({ x: 4.5, z: 0 }, 0.5, {
      kind: 'box',
      minX: -5,
      maxX: 5,
      minZ: -1,
      maxZ: 1,
    });
    expect(p).toEqual({ x: 5.5, z: 0 });
  });
});

describe('courtyard', () => {
  it('spawns the player somewhere free', () => {
    expect(isFree(COURTYARD_SPAWN, PLAYER_RADIUS, COURTYARD)).toBe(true);
  });

  it('can walk from the spawn to every gate', () => {
    for (const gate of AREA_PROPS.courtyard) {
      if (gate.kind !== 'gate' || gate.id === 'main') continue;
      // Greedy walk with sliding; the layout leaves a clear route to each gate.
      let p: Vec2 = { x: COURTYARD_SPAWN.x, z: COURTYARD_SPAWN.z };
      const waypoints = [
        { x: 0, z: 3 },
        { x: gate.x > 0 ? 9 : -9, z: 3 },
        { x: gate.x > 0 ? 9 : -9, z: gate.rot === 90 ? gate.z : -11 },
        { x: gate.x, z: gate.z },
      ];
      for (const w of waypoints) {
        for (let i = 0; i < 400; i++) {
          const dx = w.x - p.x;
          const dz = w.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.1) break;
          const step = Math.min(0.1, d);
          p = moveCircle(p, { x: (dx / d) * step, z: (dz / d) * step }, PLAYER_RADIUS, COURTYARD);
        }
      }
      expect(nearbyGate(p)).toBe(gate.id);
    }
  });

  it('keeps trees out of the paths to the gates', () => {
    for (const prop of COURTYARD_PROPS) {
      if (prop.kind !== 'gate') continue;
      const tooClose = COURTYARD_PROPS.filter(
        (t) => t.kind === 'tree' && Math.hypot(t.x - prop.x, t.z - prop.z) < 3,
      );
      expect(tooClose).toEqual([]);
    }
  });

  it('is the same on every load', async () => {
    const again = await import('./courtyard');
    expect(again.COURTYARD_PROPS).toEqual(COURTYARD_PROPS);
  });
});
