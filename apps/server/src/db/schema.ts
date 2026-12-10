import type { Character, DeskDecor } from '@playground/shared';
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Always lower-case. */
  email: text('email').notNull().unique(),
  /** null until onboarding is done. */
  displayName: text('display_name'),
  locale: text('locale', { enum: ['vi', 'en'] })
    .notNull()
    .default('vi'),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
  lastLoginAt: timestamptz('last_login_at'),
  /** Working / focus / meeting / break, with an optional note and end time. */
  status: text('status', { enum: ['working', 'focus', 'meeting', 'break'] })
    .notNull()
    .default('working'),
  statusNote: text('status_note'),
  statusUntil: timestamptz('status_until'),
});

/** The one pending login code per email. Only a keyed hash of the code is stored. */
export const loginCodes = pgTable('login_codes', {
  email: text('email').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamptz('expires_at').notNull(),
  /** Wrong guesses so far. */
  attempts: integer('attempts').notNull().default(0),
  sentAt: timestamptz('sent_at').notNull(),
  /** Start of the current hourly sending window, and how many codes were sent in it. */
  windowStartedAt: timestamptz('window_started_at').notNull(),
  sendCount: integer('send_count').notNull().default(1),
});

/** Opaque refresh tokens (SHA-256 hashed). Rotated on every use. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    revokedAt: timestamptz('revoked_at'),
    userAgent: text('user_agent'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [index('refresh_tokens_user_active_idx').on(t.userId).where(sql`${t.revokedAt} is null`)],
);

/** One character per user. The look is validated by CharacterSchema before it is stored. */
export const characters = pgTable('characters', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  appearance: jsonb('appearance').$type<Character>().notNull(),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

/** Private copies of the courtyard. The id is chosen by the owner and goes in links. */
export const rooms = pgTable(
  'rooms',
  {
    id: text('id').primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** scrypt, see lib/password.ts. */
    passwordHash: text('password_hash').notNull(),
    /** Random code in shared links: whoever has it can enter without the password. */
    inviteCode: text('invite_code').notNull(),
    /** Set by the owner: shown instead of the id. */
    name: text('name'),
    description: text('description'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [index('rooms_owner_idx').on(t.ownerId)],
);

/** People the owner keeps out: no password or link lets them back in. */
export const roomBans = pgTable(
  'room_bans',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bannedAt: timestamptz('banned_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.userId] })],
);

/** Who has been let into a room (by password or link): they come back without asking. */
export const roomMembers = pgTable(
  'room_members',
  {
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: timestamptz('joined_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index('room_members_user_idx').on(t.userId),
  ],
);

/** Fish caught at the lotus lake. Let-go fish stay (for the records) with `releasedAt`. */
export const catches = pgTable(
  'catches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    species: text('species').notNull(),
    weightG: integer('weight_g').notNull(),
    caughtAt: timestamptz('caught_at').notNull().defaultNow(),
    releasedAt: timestamptz('released_at'),
  },
  (t) => [
    index('catches_user_idx').on(t.userId, t.caughtAt),
    index('catches_weight_idx').on(t.weightG),
  ],
);

export type User = typeof users.$inferSelect;
export type Room = typeof rooms.$inferSelect;

/** Notes pinned on a room's notice board ("main" is the shared courtyard). */
export const notes = pgTable(
  'notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: text('room_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    color: integer('color').notNull().default(0),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [index('notes_room_idx').on(t.roomId, t.createdAt)],
);

/** Mobile devices that get push notifications (FCM token on Android, APNs token on iOS). */
export const pushTokens = pgTable(
  'push_tokens',
  {
    token: text('token').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: text('platform', { enum: ['android', 'ios'] }).notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('push_tokens_user_idx').on(t.userId)],
);

/** Desks people have taken in a room's office; one desk per person per room. */
export const desks = pgTable(
  'desks',
  {
    roomId: text('room_id').notNull(),
    deskId: text('desk_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    decor: jsonb('decor').$type<DeskDecor[]>().notNull().default([]),
    claimedAt: timestamptz('claimed_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.deskId] }),
    uniqueIndex('desks_room_user_idx').on(t.roomId, t.userId),
  ],
);
