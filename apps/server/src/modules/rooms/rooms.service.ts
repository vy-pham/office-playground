import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  MAIN_ROOM,
  MAX_ROOMS_PER_USER,
  type RoomsResponse,
  type RoomView,
} from '@playground/shared';
import { and, count, desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { type Room, roomMembers, rooms, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';

/** Wrong passwords per person per room before a pause. */
const MAX_WRONG_PASSWORDS = 5;
const WRONG_PASSWORD_WINDOW_MS = 10 * 60_000;

export type EntryCheck = 'ok' | 'forbidden' | 'missing';

export interface RoomsDeps {
  db: Db;
  clock: Clock;
  /** People in a room right now (from the realtime hub). */
  online: (roomId: string) => number;
  /** Disconnects everyone in a room that was just deleted. */
  closeRoom: (roomId: string) => void;
}

const sameCode = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export class RoomsService {
  /** `${userId}:${roomId}` → recent wrong-password times. */
  private readonly wrong = new Map<string, number[]>();

  constructor(private readonly deps: RoomsDeps) {}

  async list(userId: string): Promise<RoomsResponse> {
    const { db } = this.deps;
    const rows = await db
      .select({ room: rooms, ownerName: users.displayName, member: roomMembers.userId })
      .from(rooms)
      .innerJoin(users, eq(users.id, rooms.ownerId))
      .leftJoin(roomMembers, and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.userId, userId)))
      .orderBy(desc(rooms.createdAt))
      .limit(200);
    return {
      mainOnline: this.deps.online(MAIN_ROOM),
      rooms: rows.map((r) => this.view(r.room, r.ownerName, userId, r.member !== null)),
    };
  }

  async create(userId: string, id: string, password: string) {
    const { db, clock } = this.deps;
    const [owned] = await db.select({ n: count() }).from(rooms).where(eq(rooms.ownerId, userId));
    if ((owned?.n ?? 0) >= MAX_ROOMS_PER_USER) {
      throw new AppError('ROOM_LIMIT', `At most ${MAX_ROOMS_PER_USER} rooms per person`);
    }
    const row = {
      id,
      ownerId: userId,
      passwordHash: await hashPassword(password),
      inviteCode: randomBytes(18).toString('base64url'),
      createdAt: clock(),
    };
    const inserted = await db.insert(rooms).values(row).onConflictDoNothing().returning();
    if (inserted.length === 0) throw new AppError('ROOM_EXISTS', 'That room id is taken');
    await db.insert(roomMembers).values({ roomId: id, userId, joinedAt: clock() });
    return { room: await this.get(userId, id), invite: row.inviteCode };
  }

  /**
   * Lets someone in: members come straight in; others need the invite code from a link or
   * the password. Either way they become a member and will not be asked again.
   */
  async join(userId: string, id: string, proof: { password?: string; invite?: string }) {
    const room = await this.find(id);
    if (!(await this.isMember(userId, id))) {
      if (proof.invite && sameCode(proof.invite, room.inviteCode)) {
        // A valid link: fine.
      } else if (proof.password) {
        this.checkAttempts(userId, id);
        if (!(await verifyPassword(proof.password, room.passwordHash))) {
          this.recordWrong(userId, id);
          throw new AppError('WRONG_PASSWORD', 'Wrong password');
        }
      } else {
        throw new AppError('PASSWORD_REQUIRED', 'This room needs a password or an invite link');
      }
      await this.deps.db
        .insert(roomMembers)
        .values({ roomId: id, userId, joinedAt: this.deps.clock() })
        .onConflictDoNothing();
    }
    return { room: await this.get(userId, id) };
  }

  /** The invite code, for any member to share. */
  async invite(userId: string, id: string) {
    const room = await this.find(id);
    if (!(await this.isMember(userId, id))) throw new AppError('FORBIDDEN', 'Not a member');
    return { invite: room.inviteCode };
  }

  async remove(userId: string, id: string) {
    const room = await this.find(id);
    if (room.ownerId !== userId) throw new AppError('FORBIDDEN', 'Only the owner can delete it');
    await this.deps.db.delete(rooms).where(eq(rooms.id, id));
    this.deps.closeRoom(id);
  }

  /** Used by the realtime hub when someone connects to a room. */
  async canEnter(userId: string, id: string): Promise<EntryCheck> {
    if (id === MAIN_ROOM) return 'ok';
    const [room] = await this.deps.db.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, id));
    if (!room) return 'missing';
    return (await this.isMember(userId, id)) ? 'ok' : 'forbidden';
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private async find(id: string): Promise<Room> {
    const [room] = await this.deps.db.select().from(rooms).where(eq(rooms.id, id));
    if (!room) throw new AppError('NOT_FOUND', 'No such room');
    return room;
  }

  private async get(userId: string, id: string): Promise<RoomView> {
    const [row] = await this.deps.db
      .select({ room: rooms, ownerName: users.displayName })
      .from(rooms)
      .innerJoin(users, eq(users.id, rooms.ownerId))
      .where(eq(rooms.id, id));
    if (!row) throw new AppError('NOT_FOUND', 'No such room');
    return this.view(row.room, row.ownerName, userId, await this.isMember(userId, id));
  }

  private async isMember(userId: string, id: string) {
    const [row] = await this.deps.db
      .select({ userId: roomMembers.userId })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, id), eq(roomMembers.userId, userId)));
    return !!row;
  }

  private view(room: Room, ownerName: string | null, userId: string, member: boolean): RoomView {
    const owner = room.ownerId === userId;
    return {
      id: room.id,
      ownerName: ownerName ?? '',
      owner,
      member: member || owner,
      online: this.deps.online(room.id),
      createdAt: room.createdAt.toISOString(),
    };
  }

  private checkAttempts(userId: string, id: string) {
    const now = this.deps.clock().getTime();
    const key = `${userId}:${id}`;
    const recent = (this.wrong.get(key) ?? []).filter((t) => now - t < WRONG_PASSWORD_WINDOW_MS);
    this.wrong.set(key, recent);
    if (recent.length >= MAX_WRONG_PASSWORDS) {
      throw new AppError('RATE_LIMITED', 'Too many wrong passwords; try again later');
    }
  }

  private recordWrong(userId: string, id: string) {
    const key = `${userId}:${id}`;
    this.wrong.set(key, [...(this.wrong.get(key) ?? []), this.deps.clock().getTime()]);
  }
}
