import {
  SaveCharacterBodySchema,
  SetStatusBodySchema,
  UpdateMeBodySchema,
} from '@playground/shared';
import { eq } from 'drizzle-orm';
import { type Request, type RequestHandler, Router } from 'express';
import type { Db } from '../../db/client';
import { characters, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { AppError } from '../../lib/errors';
import { parse } from '../../lib/validate';
import { loadUserView } from './user-view';

/** `onChange` is told when someone's name or look changes (to update the live world). */
export function usersRoutes(
  db: Db,
  auth: RequestHandler,
  clock: Clock,
  onChange: (userId: string) => void = () => {},
) {
  const router = Router();

  const me = async (req: Request) => {
    const view = await loadUserView(db, req.userId ?? '', clock());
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
    const view = await me(req);
    if (patch.displayName !== undefined) onChange(view.id);
    res.json(view);
  });

  /** What you are up to; with `minutes` it ends by itself (back to "working"). */
  router.put('/me/status', auth, async (req, res) => {
    const body = parse(SetStatusBodySchema, req.body);
    const userId = (await me(req)).id;
    const timed = body.kind !== 'working' && body.minutes;
    await db
      .update(users)
      .set({
        status: body.kind,
        statusNote: body.note,
        statusUntil: timed ? new Date(clock().getTime() + (body.minutes ?? 0) * 60_000) : null,
      })
      .where(eq(users.id, userId));
    onChange(userId);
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
    onChange(userId);
    res.json(await me(req));
  });

  return router;
}
