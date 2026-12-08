import {
  type CreateNoteBody,
  CreateNoteBodySchema,
  MAIN_ROOM,
  NOTE_COOLDOWN_MS,
  NOTES_PER_ROOM,
  type NotesResponse,
  type NoteView,
} from '@playground/shared';
import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { notes, rooms, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { parse } from '../../lib/validate';

export interface NotesDeps {
  db: Db;
  clock: Clock;
  /** May this user enter (and so read and pin on) this room? */
  canEnter: (userId: string, roomId: string) => Promise<'ok' | 'forbidden' | 'missing'>;
  /** Tell everyone in the room the board changed. */
  changed: (roomId: string) => void;
  /** A new note went up (push notifications). */
  pinned?: (roomId: string, userId: string, text: string) => void;
}

/** The notice board of each room: pin a note, take yours (or any, in your room) down. */
export class NotesService {
  constructor(private readonly deps: NotesDeps) {}

  async list(userId: string, roomId: string): Promise<NotesResponse> {
    await this.enter(userId, roomId);
    const owner = await this.ownerOf(roomId);
    const rows = await this.deps.db
      .select({ n: notes, name: users.displayName })
      .from(notes)
      .innerJoin(users, eq(users.id, notes.userId))
      .where(eq(notes.roomId, roomId))
      .orderBy(desc(notes.createdAt))
      .limit(NOTES_PER_ROOM);
    return {
      notes: rows.map(
        ({ n, name }): NoteView => ({
          id: n.id,
          authorId: n.userId,
          authorName: name ?? '',
          text: n.text,
          color: n.color,
          createdAt: n.createdAt.toISOString(),
          mine: n.userId === userId || owner === userId,
        }),
      ),
    };
  }

  async add(userId: string, roomId: string, input: CreateNoteBody): Promise<void> {
    const body = parse(CreateNoteBodySchema, input);
    await this.enter(userId, roomId);
    const { db, clock } = this.deps;
    const now = clock();
    const [recent] = await db
      .select({ id: notes.id })
      .from(notes)
      .where(
        and(
          eq(notes.userId, userId),
          eq(notes.roomId, roomId),
          gt(notes.createdAt, new Date(now.getTime() - NOTE_COOLDOWN_MS)),
        ),
      )
      .limit(1);
    if (recent) throw new AppError('RATE_LIMITED', 'One note at a time');
    await db
      .insert(notes)
      .values({ roomId, userId, text: body.text, color: body.color, createdAt: now });
    // The oldest fall off a full board.
    const old = await db
      .select({ id: notes.id })
      .from(notes)
      .where(eq(notes.roomId, roomId))
      .orderBy(desc(notes.createdAt))
      .offset(NOTES_PER_ROOM);
    if (old.length > 0)
      await db.delete(notes).where(
        inArray(
          notes.id,
          old.map((o) => o.id),
        ),
      );
    this.deps.changed(roomId);
    this.deps.pinned?.(roomId, userId, body.text);
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('NOT_FOUND', 'No such note');
    const { db } = this.deps;
    const [note] = await db.select().from(notes).where(eq(notes.id, id));
    if (!note) throw new AppError('NOT_FOUND', 'No such note');
    if (note.userId !== userId && (await this.ownerOf(note.roomId)) !== userId) {
      throw new AppError('FORBIDDEN', 'Not your note');
    }
    await db.delete(notes).where(eq(notes.id, id));
    this.deps.changed(note.roomId);
  }

  /** A room was deleted: its board goes too. */
  async clearRoom(roomId: string) {
    await this.deps.db.delete(notes).where(eq(notes.roomId, roomId));
  }

  private async enter(userId: string, roomId: string) {
    const entry = await this.deps.canEnter(userId, roomId);
    if (entry === 'missing') throw new AppError('NOT_FOUND', 'No such room');
    if (entry === 'forbidden') throw new AppError('FORBIDDEN', 'Not a member');
  }

  private async ownerOf(roomId: string): Promise<string | null> {
    if (roomId === MAIN_ROOM) return null;
    const [row] = await this.deps.db
      .select({ ownerId: rooms.ownerId })
      .from(rooms)
      .where(eq(rooms.id, roomId));
    return row?.ownerId ?? null;
  }
}
