import { SaveCharacterBodySchema, UpdateMeBodySchema } from '@playground/shared';
import { eq } from 'drizzle-orm';
import { type Request, type RequestHandler, Router } from 'express';
import type { Db } from '../../db/client';
import { characters, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { parse } from '../../lib/validate';
import { loadUserView } from './user-view';

export function usersRoutes(db: Db, auth: RequestHandler, clock: Clock) {
  const router = Router();

  const me = async (req: Request) => {
    const view = await loadUserView(db, req.userId ?? '');
    if (!view) throw new AppError('UNAUTHORIZED', 'User no longer exists');
    return view;
  };

  router.get('/me', auth, async (req, res) => {
    res.json(await me(req));
  });

  router.patch('/me', auth, async (req, res) => {
    const patch = parse(UpdateMeBodySchema, req.body);
    await db
      .update(users)
      .set(patch)
      .where(eq(users.id, req.userId ?? ''));
    res.json(await me(req));
  });

  router.put('/me/character', auth, async (req, res) => {
    const { character } = parse(SaveCharacterBodySchema, req.body);
    const userId = (await me(req)).id;
    const row = { userId, appearance: character, updatedAt: clock() };
    await db
      .insert(characters)
      .values(row)
      .onConflictDoUpdate({ target: characters.userId, set: row });
    res.json(await me(req));
  });

  return router;
}
