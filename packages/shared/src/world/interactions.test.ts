import { describe, expect, it } from 'vitest';
import { isFree } from './collision';
import { COURTYARD, PLAYER_RADIUS } from './courtyard';
import {
  appleThing,
  approachPoint,
  FISH_FOOD_SACKS,
  inReach,
  LANTERNS,
  NESTS,
  nearestInteractable,
  SEATS,
  seatPose,
  standPoint,
  TREES,
} from './interactions';
import { buildNavGrid, findPath } from './pathfinding';

const grid = buildNavGrid(COURTYARD, PLAYER_RADIUS);
const spawn = { x: 0, z: 12 };

describe('interactions', () => {
  it('has two seats per bench, every lantern, and the trees inside the walls', () => {
    expect(SEATS).toHaveLength(8);
    expect(LANTERNS).toHaveLength(8);
    expect(TREES).toHaveLength(10);
  });

  it('every seat can be sat on from both sides and left onto free ground', () => {
    for (const seat of SEATS) {
      for (const side of [1, -1]) {
        const from = { x: seat.x + seat.normal.x * side * 2, z: seat.z + seat.normal.z * side * 2 };
        const pose = seatPose(seat, from);
        if (!isFree(pose.stand, PLAYER_RADIUS, COURTYARD)) continue; // that side is blocked
        expect(inReach(pose.stand, seat)).toBe(true);
        const back = standPoint(seat, pose.facing);
        expect(back.x).toBeCloseTo(pose.stand.x);
        expect(back.z).toBeCloseTo(pose.stand.z);
      }
      // At least one side must work.
      const usable = [1, -1].some((side) =>
        isFree(
          seatPose(seat, { x: seat.x + seat.normal.x * side, z: seat.z + seat.normal.z * side })
            .stand,
          PLAYER_RADIUS,
          COURTYARD,
        ),
      );
      expect(usable, seat.id).toBe(true);
    }
  });

  it('every lantern, tree and nest can be walked up to from the spawn, ending within reach', () => {
    for (const thing of [...LANTERNS, ...TREES, ...NESTS, ...FISH_FOOD_SACKS]) {
      const path = findPath(grid, spawn, approachPoint(thing, spawn));
      expect(path, thing.id).not.toBeNull();
      const end = path?.at(-1) ?? spawn;
      expect(inReach(end, thing, 0.2), thing.id).toBe(true);
    }
  });

  it('picks the nearest thing in reach, preferring an apple at the foot of a tree', () => {
    const tree = TREES[0];
    if (!tree) throw new Error('no trees');
    const near = { x: tree.x + tree.r + 0.6, z: tree.z };
    expect(nearestInteractable(near)?.id).toBe(tree.id);
    const apple = appleThing({ id: 'apple:1', tree: tree.id, x: near.x + 0.3, z: near.z });
    expect(nearestInteractable(near, [apple])?.id).toBe('apple:1');
    expect(nearestInteractable({ x: 0, z: 12 })).toBeNull();
  });
});
