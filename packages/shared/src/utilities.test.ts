import { describe, expect, it } from 'vitest';
import { cleanTimeZone, dayKey, FORTUNES, fortuneFor } from './fortunes';
import { CreateNoteBodySchema } from './notes';
import { isFree } from './world/collision';
import { COURTYARD, COURTYARD_SPAWN, PLAYER_RADIUS } from './world/courtyard';
import { ALTARS, approachPoint, CLOCKS, inReach, NOTICE_BOARDS } from './world/interactions';
import { buildNavGrid, findPath } from './world/pathfinding';

describe('fortunes', () => {
  it('gives one person the same stick all day, and a spread across people', () => {
    expect(fortuneFor('ana', '2026-12-05')).toBe(fortuneFor('ana', '2026-12-05'));
    const seen = new Set(Array.from({ length: 200 }, (_, i) => fortuneFor(`u${i}`, '2026-12-05')));
    expect(seen.size).toBeGreaterThan(FORTUNES.length * 0.8);
    for (const i of seen) expect(FORTUNES[i]).toBeDefined();
  });

  it('counts days in the person’s own time zone', () => {
    // 23:30 UTC on the 4th is already the 5th in Vietnam, still the 4th in New York.
    const at = new Date('2026-12-04T23:30:00Z');
    expect(dayKey(at, 'Asia/Ho_Chi_Minh')).toBe('2026-12-05');
    expect(dayKey(at, 'America/New_York')).toBe('2026-12-04');
    expect(dayKey(at, null)).toBe('2026-12-05');
    expect(cleanTimeZone('Europe/Paris')).toBe('Europe/Paris');
    expect(cleanTimeZone('Mars/Olympus')).toBeNull();
    expect(cleanTimeZone(undefined)).toBeNull();
  });
});

describe('notes', () => {
  it('trims and limits the text', () => {
    expect(CreateNoteBodySchema.parse({ text: '  hi \n\n\n\nthere ' })).toEqual({
      text: 'hi\n\nthere',
      color: 0,
    });
    expect(CreateNoteBodySchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(CreateNoteBodySchema.safeParse({ text: 'x'.repeat(201) }).success).toBe(false);
    expect(CreateNoteBodySchema.safeParse({ text: 'x', color: 9 }).success).toBe(false);
  });
});

describe('the board, the clock and the altar', () => {
  const grid = buildNavGrid(COURTYARD, PLAYER_RADIUS);
  it('can be walked up to and used from where you stop', () => {
    for (const thing of [...NOTICE_BOARDS, ...CLOCKS, ...ALTARS]) {
      const stand = approachPoint(thing, COURTYARD_SPAWN);
      expect(isFree(stand, PLAYER_RADIUS, COURTYARD), thing.id).toBe(true);
      expect(inReach(stand, thing), thing.id).toBe(true);
      const path = findPath(grid, COURTYARD_SPAWN, stand);
      const end = path?.at(-1);
      expect(end && Math.hypot(end.x - stand.x, end.z - stand.z), thing.id).toBeLessThan(0.5);
    }
  });
});
