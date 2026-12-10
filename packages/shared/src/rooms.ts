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

/** What the owner can change: a name shown instead of the id, and a line about the room. */
export const ROOM_NAME_MAX = 40;
export const ROOM_DESCRIPTION_MAX = 160;

export const UpdateRoomBodySchema = z.object({
  name: z.string().trim().max(ROOM_NAME_MAX).nullable().optional(),
  description: z.string().trim().max(ROOM_DESCRIPTION_MAX).nullable().optional(),
});
export type UpdateRoomBody = z.infer<typeof UpdateRoomBodySchema>;

export const ChangeRoomPasswordBodySchema = z.object({ password: RoomPasswordSchema });

export interface RoomView {
  id: string;
  /** Shown instead of the id when set. */
  name: string | null;
  description: string | null;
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

/** Someone let into a room, for its owner to manage. */
export interface RoomMemberView {
  id: string;
  name: string;
  owner: boolean;
  /** In the room right now. */
  online: boolean;
  joinedAt: string;
}

export interface RoomBanView {
  id: string;
  name: string;
  bannedAt: string;
}

/** The owner's view of who is in and who is kept out. */
export interface RoomMembersResponse {
  members: RoomMemberView[];
  banned: RoomBanView[];
}

/** The name to show for a room: its name, else its id. */
export const roomLabel = (room: { id: string; name: string | null }) => room.name || room.id;

/** Each person can own at most this many rooms. */
export const MAX_ROOMS_PER_USER = 10;

/** `/r/<id>#k=<invite>`: the link people share. */
export function roomPath(id: string, invite?: string) {
  if (id === MAIN_ROOM) return '/';
  return `/r/${encodeURIComponent(id)}${invite ? `#k=${encodeURIComponent(invite)}` : ''}`;
}
