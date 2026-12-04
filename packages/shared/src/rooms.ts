import { z } from 'zod';

/**
 * Rooms: private copies of the courtyard. Each has its own people, chat, seats, lanterns
 * and apples. The main courtyard is the room everyone can enter.
 */

export const MAIN_ROOM = 'main';

/** Lower-case letters, digits and single dashes: it goes in links (`/r/<id>`). */
export const RoomIdSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(32)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((id) => id !== MAIN_ROOM, { message: 'reserved' });

export const RoomPasswordSchema = z.string().min(4).max(64);

export const CreateRoomBodySchema = z.object({
  id: RoomIdSchema,
  password: RoomPasswordSchema,
});

/** Either the password (from the room list) or the invite code (from a shared link). */
export const JoinRoomBodySchema = z.object({
  password: z.string().max(64).optional(),
  invite: z.string().max(64).optional(),
});

export interface RoomView {
  id: string;
  ownerName: string;
  /** You made it: you can delete it. */
  owner: boolean;
  /** You have been in (password or link): you can enter without a password. */
  member: boolean;
  /** People in it right now. */
  online: number;
  createdAt: string;
}

export interface RoomsResponse {
  /** People in the main courtyard right now. */
  mainOnline: number;
  rooms: RoomView[];
}

export interface JoinRoomResponse {
  room: RoomView;
}

/** The invite code, for members to share as a link. */
export interface RoomInviteResponse {
  invite: string;
}

/** Each person can own at most this many rooms. */
export const MAX_ROOMS_PER_USER = 10;

/** `/r/<id>#k=<invite>`: the link people share. */
export function roomPath(id: string, invite?: string) {
  if (id === MAIN_ROOM) return '/';
  return `/r/${encodeURIComponent(id)}${invite ? `#k=${encodeURIComponent(invite)}` : ''}`;
}
