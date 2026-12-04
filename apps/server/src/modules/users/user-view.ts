import { type Character, CharacterSchema, currentStatus, type UserView } from '@playground/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { characters, type User, users } from '../../db/schema';

export const toUserView = (u: User, character: Character | null, now: Date): UserView => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  locale: u.locale,
  character,
  status: currentStatus(
    { kind: u.status, note: u.statusNote, until: u.statusUntil?.toISOString() ?? null },
    now,
  ),
  createdAt: u.createdAt.toISOString(),
});

/**
 * Re-validates the stored look: if the options change later, an outdated character reads
 * as "not created yet" (the user picks a new one) instead of crashing the client.
 */
function readCharacter(appearance: unknown): Character | null {
  const parsed = CharacterSchema.safeParse(appearance);
  return parsed.success ? parsed.data : null;
}

export async function loadUserView(
  db: Db,
  userId: string,
  now: Date = new Date(),
): Promise<UserView | null> {
  const [row] = await db
    .select({ user: users, appearance: characters.appearance })
    .from(users)
    .leftJoin(characters, eq(characters.userId, users.id))
    .where(eq(users.id, userId));
  return row ? toUserView(row.user, readCharacter(row.appearance), now) : null;
}
