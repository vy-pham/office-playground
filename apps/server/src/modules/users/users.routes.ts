import { UpdateMeBodySchema } from '@playground/shared';
import { eq } from 'drizzle-orm';
import { type RequestHandler, Router } from 'express';
import type { Db } from '../../db/client';
import { users } from '../../db/schema';
import { AppError } from '../../lib/errors';
import { parse } from '../../lib/validate';
import { toUserView } from './user-view';

export function usersRoutes(db: Db, auth: RequestHandler) {
  const router = Router();

  router.get('/me', auth, async (req, res) => {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.userId ?? ''));
    if (!user) throw new AppError('UNAUTHORIZED', 'User no longer exists');
    res.json(toUserView(user));
  });

  router.patch('/me', auth, async (req, res) => {
    const patch = parse(UpdateMeBodySchema, req.body);
    const [user] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, req.userId ?? ''))
      .returning();
    if (!user) throw new AppError('UNAUTHORIZED', 'User no longer exists');
    res.json(toUserView(user));
  });

  return router;
}
