import {
  type DeskDecor,
  DeskIdSchema,
  type DesksResponse,
  deskOfSeat,
  MAIN_ROOM,
  type SetDeskDecorBody,
  SetDeskDecorBodySchema,
} from '@playground/shared';
import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { desks, rooms, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { parse } from '../../lib/validate';

export interface DesksDeps {
  db: Db;
  clock: Clock;
  canEnter: (userId: string, roomId: string) => Promise<'ok' | 'forbidden' | 'missing'>;
  /** The seat this person sits on in this room right now, if any. */
  seatOf: (userId: string, roomId: string) => string | null;
  /** Tell everyone in the room the desks changed. */
  changed: (roomId: string) => void;
}

/**
 * The personal desks of each room's office. Take a free desk by sitting at it; then put a
 * few things on it, or give it up. The owners are cached here so the realtime server can
 * keep others off an owned desk's chair without asking the database.
 */
export class DesksService {
  /** roomId → deskId → ownerId, for rooms whose desks were loaded. */
  private readonly owners = new Map<string, Map<string, string>>();

  constructor(private readonly deps: DesksDeps) {}

  /** Who owns this desk, if known (undefined until the room's desks were loaded once). */
  ownerOf(roomId: string, deskId: string): string | undefined {
    return this.owners.get(roomId)?.get(deskId);
  }

  async list(userId: string, roomId: string): Promise<DesksResponse> {
    await this.enter(userId, roomId);
    return this.load(roomId);
  }

  /** Take the desk you are sitting at (giving up the one you had in this room). */
  async claim(userId: string, roomId: string, deskId: string): Promise<DesksResponse> {
    const desk = parse(DeskIdSchema, deskId);
    await this.enter(userId, roomId);
    if (deskOfSeat(this.deps.seatOf(userId, roomId)) !== desk) {
      throw new AppError('FORBIDDEN', 'Sit at the desk first');
    }
    const { db, clock } = this.deps;
    await db.transaction(async (tx) => {
      const [taken] = await tx
        .select({ userId: desks.userId })
        .from(desks)
        .where(and(eq(desks.roomId, roomId), eq(desks.deskId, desk)));
      if (taken && taken.userId !== userId) throw new AppError('DESK_TAKEN', 'Desk taken');
      if (taken) return;
      // Moving desks: the things on the old one come along.
      const [old] = await tx
        .delete(desks)
        .where(and(eq(desks.roomId, roomId), eq(desks.userId, userId)))
        .returning({ decor: desks.decor });
      await tx
        .insert(desks)
        .values({ roomId, deskId: desk, userId, decor: old?.decor ?? [], claimedAt: clock() });
    });
    return this.changed(roomId);
  }

  async setDecor(
    userId: string,
    roomId: string,
    deskId: string,
    input: SetDeskDecorBody,
  ): Promise<DesksResponse> {
    const desk = parse(DeskIdSchema, deskId);
    const body = parse(SetDeskDecorBodySchema, input);
    await this.enter(userId, roomId);
    const updated = await this.deps.db
      .update(desks)
      .set({ decor: body.decor as DeskDecor[] })
      .where(and(eq(desks.roomId, roomId), eq(desks.deskId, desk), eq(desks.userId, userId)))
      .returning({ deskId: desks.deskId });
    if (updated.length === 0) throw new AppError('FORBIDDEN', 'Not your desk');
    return this.changed(roomId);
  }

  /** Give up a desk: your own, or any in a room you own. */
  async release(userId: string, roomId: string, deskId: string): Promise<DesksResponse> {
    const desk = parse(DeskIdSchema, deskId);
    await this.enter(userId, roomId);
    const where = and(eq(desks.roomId, roomId), eq(desks.deskId, desk));
    const [row] = await this.deps.db.select({ userId: desks.userId }).from(desks).where(where);
    if (!row) throw new AppError('NOT_FOUND', 'Nobody has that desk');
    if (row.userId !== userId && (await this.ownerOfRoom(roomId)) !== userId) {
      throw new AppError('FORBIDDEN', 'Not your desk');
    }
    await this.deps.db.delete(desks).where(where);
    return this.changed(roomId);
  }

  /** A room was deleted: its desks go too. */
  async clearRoom(roomId: string) {
    await this.deps.db.delete(desks).where(eq(desks.roomId, roomId));
    this.owners.delete(roomId);
  }

  private async changed(roomId: string) {
    const out = await this.load(roomId);
    this.deps.changed(roomId);
    return out;
  }

  private async load(roomId: string): Promise<DesksResponse> {
    const rows = await this.deps.db
      .select({ d: desks, name: users.displayName })
      .from(desks)
      .innerJoin(users, eq(users.id, desks.userId))
      .where(eq(desks.roomId, roomId));
    this.owners.set(roomId, new Map(rows.map(({ d }) => [d.deskId, d.userId])));
    return {
      desks: rows
        .map(({ d, name }) => ({
          id: d.deskId,
          ownerId: d.userId,
          ownerName: name ?? '',
          decor: d.decor,
        }))
        .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })),
    };
  }

  private async enter(userId: string, roomId: string) {
    const entry = await this.deps.canEnter(userId, roomId);
    if (entry === 'missing') throw new AppError('NOT_FOUND', 'No such room');
    if (entry === 'forbidden') throw new AppError('FORBIDDEN', 'Not a member');
  }

  private async ownerOfRoom(roomId: string): Promise<string | null> {
    if (roomId === MAIN_ROOM) return null;
    const [row] = await this.deps.db
      .select({ ownerId: rooms.ownerId })
      .from(rooms)
      .where(eq(rooms.id, roomId));
    return row?.ownerId ?? null;
  }
}
