import {
  MAIN_ROOM,
  mentions,
  PUSH_TOKENS_PER_USER,
  type PushData,
  type PushPlatform,
  PushTokenBodySchema,
  RemovePushTokenBodySchema,
} from '@playground/shared';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { pushTokens, roomMembers, rooms, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { parse } from '../../lib/validate';
import type { PushMessage, PushSender } from './senders';

export type PushSenders = Partial<Record<PushPlatform, PushSender>>;

export interface PushDeps {
  db: Db;
  clock: Clock;
  senders: PushSenders;
  /** Is this person in the playground right now (any room)? They need no push then. */
  isOnline: (userId: string) => boolean;
  /** May this user enter this room? */
  canEnter: (userId: string, roomId: string) => Promise<'ok' | 'forbidden' | 'missing'>;
  /** Where sends go when no sender is configured (development). */
  log?: (line: string) => void;
}

/** The same person is not pushed about the same room more often than this. */
const QUIET_MS = { mention: 30_000, note: 60_000 } as const;
const PREVIEW = 140;

type Locale = 'vi' | 'en';

const texts = {
  vi: {
    courtyard: 'Sân chính',
    room: (id: string) => `Phòng ${id}`,
    mention: (who: string, where: string) => `${who} nhắc đến bạn · ${where}`,
    note: (where: string) => `Giấy mới trên bảng ghim · ${where}`,
  },
  en: {
    courtyard: 'Courtyard',
    room: (id: string) => `Room ${id}`,
    mention: (who: string, where: string) => `${who} mentioned you · ${where}`,
    note: (where: string) => `New note on the board · ${where}`,
  },
} satisfies Record<Locale, unknown>;

const placeName = (locale: Locale, roomId: string) =>
  roomId === MAIN_ROOM ? texts[locale].courtyard : texts[locale].room(roomId);

const preview = (s: string) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > PREVIEW ? `${one.slice(0, PREVIEW - 1)}…` : one;
};

/**
 * Device tokens and the notifications sent to them. Pushes only go to people who are not in
 * the playground at the moment, and at most one per room and kind every little while.
 */
export class PushService {
  private readonly lastSent = new Map<string, number>();

  constructor(private readonly deps: PushDeps) {}

  /** Some platform can actually deliver. */
  get configured() {
    return Object.values(this.deps.senders).some(Boolean);
  }

  async register(userId: string, input: unknown) {
    const { token, platform } = parse(PushTokenBodySchema, input);
    const { db, clock } = this.deps;
    const now = clock();
    // A token belongs to one device, so to whoever signed in on it last.
    await db
      .insert(pushTokens)
      .values({ token, userId, platform, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: pushTokens.token, set: { userId, platform, updatedAt: now } });
    const extra = await db
      .select({ token: pushTokens.token })
      .from(pushTokens)
      .where(eq(pushTokens.userId, userId))
      .orderBy(desc(pushTokens.updatedAt))
      .offset(PUSH_TOKENS_PER_USER);
    if (extra.length > 0) await this.forget(extra.map((e) => e.token));
  }

  async unregister(userId: string, input: unknown) {
    const { token } = parse(RemovePushTokenBodySchema, input);
    await this.deps.db
      .delete(pushTokens)
      .where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId)));
  }

  /** A chat line was said in a room: push to whoever it `@mentions` who is away. */
  async chatSaid(roomId: string, fromId: string, fromName: string, text: string) {
    if (!text.includes('@')) return;
    const candidates = await this.deps.db
      .selectDistinct({ id: users.id, name: users.displayName, locale: users.locale })
      .from(pushTokens)
      .innerJoin(users, eq(users.id, pushTokens.userId))
      .where(ne(users.id, fromId));
    const targets: Array<{ id: string; locale: Locale }> = [];
    for (const c of candidates) {
      if (!c.name || !mentions(text, c.name) || this.deps.isOnline(c.id)) continue;
      if ((await this.deps.canEnter(c.id, roomId)) !== 'ok') continue;
      targets.push(c);
    }
    await this.deliver(targets, 'mention', roomId, (locale) => ({
      title: texts[locale].mention(fromName, placeName(locale, roomId)),
      body: preview(text),
    }));
  }

  /** A note was pinned: push to the members of that private room who are away. */
  async notePinned(roomId: string, authorId: string, text: string) {
    if (roomId === MAIN_ROOM) return;
    const { db } = this.deps;
    const [room] = await db
      .select({ ownerId: rooms.ownerId })
      .from(rooms)
      .where(eq(rooms.id, roomId));
    if (!room) return;
    const members = await db
      .select({ id: roomMembers.userId })
      .from(roomMembers)
      .where(eq(roomMembers.roomId, roomId));
    const ids = [...new Set([room.ownerId, ...members.map((m) => m.id)])].filter(
      (id) => id !== authorId && !this.deps.isOnline(id),
    );
    if (ids.length === 0) return;
    const [author] = await db
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, authorId));
    const targets = await db
      .select({ id: users.id, locale: users.locale })
      .from(users)
      .where(inArray(users.id, ids));
    await this.deliver(targets, 'note', roomId, (locale) => ({
      title: texts[locale].note(placeName(locale, roomId)),
      body: preview(`${author?.name ?? ''}: ${text}`),
    }));
  }

  private async deliver(
    targets: Array<{ id: string; locale: Locale }>,
    kind: PushData['kind'],
    roomId: string,
    build: (locale: Locale) => Omit<PushMessage, 'data'>,
  ) {
    const now = this.deps.clock().getTime();
    for (const [key, at] of this.lastSent) if (now - at > 10 * 60_000) this.lastSent.delete(key);
    const fresh = targets.filter((t) => {
      const key = `${t.id}|${kind}|${roomId}`;
      const last = this.lastSent.get(key);
      if (last !== undefined && now - last < QUIET_MS[kind]) return false;
      this.lastSent.set(key, now);
      return true;
    });
    if (fresh.length === 0) return;
    const devices = await this.deps.db
      .select()
      .from(pushTokens)
      .where(
        inArray(
          pushTokens.userId,
          fresh.map((t) => t.id),
        ),
      );
    const localeOf = new Map(fresh.map((t) => [t.id, t.locale]));
    const data: Record<string, string> = { kind, room: roomId } satisfies PushData;
    const gone: string[] = [];
    await Promise.all(
      devices.map(async (d) => {
        const message = { ...build(localeOf.get(d.userId) ?? 'vi'), data };
        const sender = this.deps.senders[d.platform];
        if (!sender) {
          this.deps.log?.(`[push] ${d.platform} not configured → ${d.userId}: ${message.title}`);
          return;
        }
        if ((await sender.send(d.token, message)) === 'gone') gone.push(d.token);
      }),
    );
    if (gone.length > 0) await this.forget(gone);
  }

  private async forget(tokens: string[]) {
    await this.deps.db.delete(pushTokens).where(inArray(pushTokens.token, tokens));
  }
}
