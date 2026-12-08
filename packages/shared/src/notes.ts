import { z } from 'zod';

/**
 * Bảng ghim: notes pinned on the courtyard's notice board. Each room has its own board.
 * Anyone in the room can pin one; the author (or the room's owner) can take it down.
 */

export const NOTE_MAX = 200;
/** Sticky-note colours (index into the palette). */
export const NOTE_COLORS = 5;
/** Older notes fall off the board beyond this many. */
export const NOTES_PER_ROOM = 40;
/** One new note per person this often (ms). */
export const NOTE_COOLDOWN_MS = 10_000;

export const CreateNoteBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(NOTE_MAX)
    .transform((s) => s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')),
  color: z
    .number()
    .int()
    .min(0)
    .max(NOTE_COLORS - 1)
    .default(0),
});
export type CreateNoteBody = z.input<typeof CreateNoteBodySchema>;

export interface NoteView {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  color: number;
  createdAt: string;
  /** You may take it down (yours, or your room). */
  mine: boolean;
}

export interface NotesResponse {
  notes: NoteView[];
}
