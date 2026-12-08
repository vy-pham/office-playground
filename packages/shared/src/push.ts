import { z } from 'zod';

/**
 * Push notifications for the mobile app. The app registers its device token after sign-in
 * (and removes it on sign-out); the server pushes when something needs you while you are
 * not in the playground:
 *  - someone writes `@<your name>` in the chat of a room you may enter,
 *  - a note is pinned on the board of a private room you belong to.
 * Tapping the notification opens that room (`data.room`).
 */

export const PUSH_PLATFORMS = ['android', 'ios'] as const;
export type PushPlatform = (typeof PUSH_PLATFORMS)[number];

export const PushTokenBodySchema = z.object({
  /** FCM registration token (Android) or APNs device token (iOS). */
  token: z.string().trim().min(8).max(4096),
  platform: z.enum(PUSH_PLATFORMS),
});
export type PushTokenBody = z.infer<typeof PushTokenBodySchema>;

export const RemovePushTokenBodySchema = z.object({ token: z.string().trim().min(8).max(4096) });

export type PushKind = 'mention' | 'note';

/** The `data` of every push: what happened and where. */
export interface PushData {
  kind: PushKind;
  room: string;
}

/** A device keeps at most this many registrations per account (oldest dropped). */
export const PUSH_TOKENS_PER_USER = 10;

/** Does `text` mention `name` as `@name` (case- and accent-insensitive, whole word)? */
export function mentions(text: string, name: string): boolean {
  const n = fold(name.trim());
  if (!n) return false;
  const t = fold(text);
  let i = t.indexOf(`@${n}`);
  while (i >= 0) {
    const after = t[i + n.length + 1];
    if (after === undefined || !/[\p{L}\p{N}_]/u.test(after)) return true;
    i = t.indexOf(`@${n}`, i + 1);
  }
  return false;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ');
