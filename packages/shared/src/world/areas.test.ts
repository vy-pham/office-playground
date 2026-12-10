import { describe, expect, it } from 'vitest';
import { isFree } from './collision';
import {
  AREA_EXITS,
  AREA_IDS,
  AREA_SCENERY,
  AREA_SPAWNS,
  AREA_WORLDS,
  type AreaId,
  areaAt,
  exitAt,
  PLAYER_RADIUS,
} from './courtyard';
import { approachPoint, inReach, STATIC_THINGS } from './interactions';
import { buildNavGrid, findPath } from './pathfinding';

const grids = Object.fromEntries(
  AREA_IDS.map((a) => [a, buildNavGrid(AREA_WORLDS[a], PLAYER_RADIUS)]),
) as Record<AreaId, ReturnType<typeof buildNavGrid>>;

describe('areas', () => {
  it('each starting point is free and in its own area', () => {
    for (const area of AREA_IDS) {
      expect(areaAt(AREA_SPAWNS[area])).toBe(area);
      expect(isFree(AREA_SPAWNS[area], PLAYER_RADIUS, AREA_WORLDS[area]), area).toBe(true);
    }
  });

  it('the courtyard leads to the tea clearing, the lake, the play yard, the office and khu nghỉ; all lead back', () => {
    const links = AREA_IDS.flatMap((a) => AREA_EXITS[a].map((e) => `${a}>${e.to}`)).sort();
    expect(links).toEqual([
      'courtyard>games',
      'courtyard>lake',
      'courtyard>office',
      'courtyard>spa',
      'courtyard>tea',
      'games>courtyard',
      'lake>courtyard',
      'office>courtyard',
      'spa>courtyard',
      'tea>courtyard',
    ]);
  });

  it('walking into a gate is noticed, and you come out clear of the gate on the other side', () => {
    for (const area of AREA_IDS) {
      for (const exit of AREA_EXITS[area]) {
        const label = `${area}>${exit.to}`;
        // Walk from where you start towards the gate: the route ends inside it.
        const end = findPath(grids[area], AREA_SPAWNS[area], exit)?.at(-1);
        expect(end, label).toBeDefined();
        expect(exitAt(area, end ?? exit)?.to, label).toBe(exit.to);
        // Arriving: free ground in the next area, not already in a gate (no ping-pong).
        expect(areaAt(exit.arrive), label).toBe(exit.to);
        expect(isFree(exit.arrive, PLAYER_RADIUS, AREA_WORLDS[exit.to]), label).toBe(true);
        expect(exitAt(exit.to, exit.arrive, 0.5), label).toBeNull();
      }
    }
  });

  it('standing a step back from a gate does not take you through', () => {
    for (const area of AREA_IDS) {
      expect(exitAt(area, AREA_SPAWNS[area], 0.5)).toBeNull();
      for (const exit of AREA_EXITS[area]) {
        const back =
          exit.rot === 0
            ? { x: exit.x, z: exit.edge + Math.sign(AREA_SPAWNS[area].z - exit.edge) * 1.3 }
            : { x: exit.edge + Math.sign(AREA_SPAWNS[area].x - exit.edge) * 1.3, z: exit.z };
        expect(exitAt(area, back), `${area}>${exit.to}`).toBeNull();
      }
    }
  });

  it('every thing lies in one area and can be walked up to from where you arrive', () => {
    for (const thing of STATIC_THINGS) {
      const area = areaAt(thing);
      expect(area, thing.id).not.toBeNull();
      if (!area) continue;
      if (thing.kind === 'tree' || thing.kind === 'seat') continue; // see interactions.test
      const spawn = AREA_SPAWNS[area];
      const stand = approachPoint(thing, spawn);
      const end = findPath(grids[area], spawn, stand)?.at(-1);
      expect(end && inReach(end, thing, 0.2), thing.id).toBe(true);
    }
  });

  it('grows a forest round each area, outside it', () => {
    for (const area of AREA_IDS) {
      expect(AREA_SCENERY[area].length, area).toBeGreaterThan(20);
      for (const t of AREA_SCENERY[area]) {
        if (t.kind !== 'tree') throw new Error('only trees');
        expect(areaAt(t) === area, `${area} tree at ${t.x},${t.z}`).toBe(false);
      }
    }
  });
});
