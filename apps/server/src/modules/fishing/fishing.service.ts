import {
  BAG_SIZE,
  type BagResponse,
  type CatchView,
  type FishKind,
  type LeaderboardResponse,
} from '@playground/shared';
import { and, count, desc, eq, gte, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { catches, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';

const WEEK_MS = 7 * 24 * 60 * 60_000;
const TOP = 10;

type Row = typeof catches.$inferSelect;
const view = (r: Row): CatchView => ({
  id: r.id,
  species: r.species as FishKind,
  weightG: r.weightG,
  caughtAt: r.caughtAt.toISOString(),
});

/** The fish people have caught: their bags and the anglers' board. */
export class FishingService {
  constructor(private readonly deps: { db: Db; clock: Clock }) {}

  /** Fish still in the bag, newest first. */
  async bag(userId: string): Promise<BagResponse> {
    const rows = await this.deps.db
      .select()
      .from(catches)
      .where(and(eq(catches.userId, userId), isNull(catches.releasedAt)))
      .orderBy(desc(catches.caughtAt))
      .limit(BAG_SIZE);
    return { fish: rows.map(view), size: BAG_SIZE };
  }

  async bagCount(userId: string): Promise<number> {
    const [row] = await this.deps.db
      .select({ n: count() })
      .from(catches)
      .where(and(eq(catches.userId, userId), isNull(catches.releasedAt)));
    return row?.n ?? 0;
  }

  async add(userId: string, species: FishKind, weightG: number): Promise<CatchView> {
    const [row] = await this.deps.db
      .insert(catches)
      .values({ userId, species, weightG, caughtAt: this.deps.clock() })
      .returning();
    if (!row) throw new Error('insert failed');
    return view(row);
  }

  /** Lets a fish from your bag go. Null if it is not (or no longer) in your bag. */
  async release(userId: string, id: string): Promise<CatchView | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const [row] = await this.deps.db
      .update(catches)
      .set({ releasedAt: this.deps.clock() })
      .where(and(eq(catches.id, id), eq(catches.userId, userId), isNull(catches.releasedAt)))
      .returning();
    return row ? view(row) : null;
  }

  async leaderboard(): Promise<LeaderboardResponse> {
    const { db, clock } = this.deps;
    // Heaviest first; keep each person's best.
    const heavy = await db
      .select({ c: catches, name: users.displayName })
      .from(catches)
      .innerJoin(users, eq(users.id, catches.userId))
      .orderBy(desc(catches.weightG), catches.caughtAt)
      .limit(300);
    const seen = new Set<string>();
    const heaviest: LeaderboardResponse['heaviest'] = [];
    for (const { c, name } of heavy) {
      if (seen.has(c.userId)) continue;
      seen.add(c.userId);
      heaviest.push({
        userId: c.userId,
        name: name ?? '',
        species: c.species as FishKind,
        weightG: c.weightG,
        caughtAt: c.caughtAt.toISOString(),
      });
      if (heaviest.length === TOP) break;
    }
    const since = new Date(clock().getTime() - WEEK_MS);
    const n = count();
    const week = await db
      .select({ userId: catches.userId, name: users.displayName, count: n })
      .from(catches)
      .innerJoin(users, eq(users.id, catches.userId))
      .where(gte(catches.caughtAt, since))
      .groupBy(catches.userId, users.displayName)
      .orderBy(desc(n))
      .limit(TOP);
    return {
      heaviest,
      mostThisWeek: week.map((w) => ({ userId: w.userId, name: w.name ?? '', count: w.count })),
    };
  }
}
