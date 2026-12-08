import {
  BAG_SIZE,
  BITE_DELAY_MS,
  BITE_WINDOW_MS,
  FISH_INFO,
  FISHING_SPOTS,
  type FishingSpot,
  type PlayerView,
  STRIKE_SLACK_MS,
} from '@playground/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { users } from '../db/schema';
import { FishingService } from '../modules/fishing/fishing.service';
import { Angling } from '../realtime/fishing';
import { startTestApp } from './helpers';

const spot = FISHING_SPOTS[0] as FishingSpot;
const person = (id: string): PlayerView => ({
  id,
  name: id,
  character: null,
  x: spot.x,
  z: spot.z,
  facing: 0,
  speed: 0,
  seat: null,
  holding: null,
  cup: null,
  fishing: null,
  status: { kind: 'working', note: null, until: null },
  away: false,
  voice: 'off',
  tz: null,
});

describe('angling', () => {
  let clock: number;
  let angling: Angling;
  beforeEach(() => {
    clock = 1_000_000;
    // Always the first species (cá rô, common), and a bite half way through the delay.
    angling = new Angling(
      () => clock,
      () => 0.5,
    );
  });

  it('the bobber lands out on the water and dips after a while', () => {
    const me = person('a');
    angling.cast(me, spot);
    const mid = (BITE_DELAY_MS.min + BITE_DELAY_MS.max) / 2;
    expect(me.fishing).toMatchObject({ spot: spot.id, biteAt: clock + mid });
  });

  it('striking too early scares the fish; in time catches it; too late it is gone', () => {
    const me = person('a');
    angling.cast(me, spot);
    clock = (me.fishing?.biteAt ?? 0) - 100;
    expect(angling.strike(me)).toBe('TOO_EARLY');
    expect(me.fishing).toBeNull();

    angling.cast(me, spot);
    const biteAt = me.fishing?.biteAt ?? 0;
    clock = biteAt + 200;
    const got = angling.strike(me);
    expect(got).toMatchObject({ species: expect.any(String) });
    const { species, weightG } = got as { species: keyof typeof FISH_INFO; weightG: number };
    expect(weightG).toBeGreaterThanOrEqual(FISH_INFO[species].minG);

    angling.cast(me, spot);
    const window = BITE_WINDOW_MS[FISH_INFO.diec.rarity];
    clock = (me.fishing?.biteAt ?? 0) + window + STRIKE_SLACK_MS + 1;
    expect(angling.missed()).toEqual(['a']);
    expect(angling.strike(me)).toBe('GOT_AWAY');
  });

  it('walking away reels the line in', () => {
    const me = person('a');
    angling.cast(me, spot);
    expect(angling.movedAway(me)).toBe(false);
    me.x += 1;
    expect(angling.movedAway(me)).toBe(true);
  });
});

describe('bags and the board', () => {
  let t: Awaited<ReturnType<typeof startTestApp>>;
  let fishing: FishingService;
  let ana: string;
  let binh: string;

  beforeEach(async () => {
    t = await startTestApp();
    const db = t.database.db;
    const [a, b] = await db
      .insert(users)
      .values([
        { email: 'ana@example.com', displayName: 'Ana' },
        { email: 'binh@example.com', displayName: 'Bình' },
      ])
      .returning();
    ana = a?.id ?? '';
    binh = b?.id ?? '';
    fishing = new FishingService({ db, clock: () => new Date('2026-12-05T09:00:00Z') });
  });
  afterEach(() => t.close());

  it('keeps catches in the bag until let go, and only the owner can let one go', async () => {
    const carp = await fishing.add(ana, 'chep', 2300);
    await fishing.add(ana, 'ro', 150);
    expect(await fishing.bagCount(ana)).toBe(2);
    expect(await fishing.release(binh, carp.id)).toBeNull();
    expect(await fishing.release(ana, 'nonsense')).toBeNull();
    expect((await fishing.release(ana, carp.id))?.species).toBe('chep');
    expect(await fishing.release(ana, carp.id)).toBeNull();
    const bag = await fishing.bag(ana);
    expect(bag).toMatchObject({ size: BAG_SIZE, fish: [{ species: 'ro', weightG: 150 }] });
  });

  it('ranks each person by their heaviest fish (let-go ones count) and by catches this week', async () => {
    const big = await fishing.add(ana, 'tram', 5200);
    await fishing.add(ana, 'ro', 300);
    await fishing.add(ana, 'ro', 200);
    await fishing.add(binh, 'koi', 2100);
    await fishing.release(ana, big.id);
    const board = await fishing.leaderboard();
    expect(board.heaviest.map((h) => [h.name, h.species, h.weightG])).toEqual([
      ['Ana', 'tram', 5200],
      ['Bình', 'koi', 2100],
    ]);
    expect(board.mostThisWeek).toEqual([
      { userId: ana, name: 'Ana', count: 3 },
      { userId: binh, name: 'Bình', count: 1 },
    ]);
  });
});
