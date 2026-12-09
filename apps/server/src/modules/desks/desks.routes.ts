import { MAIN_ROOM, RoomIdSchema } from '@playground/shared';
import { type Request, type RequestHandler, Router } from 'express';
import { AppError } from '../../lib/errors';
import type { DesksService } from './desks.service';

const roomId = (req: Request) => {
  if (req.params.id === MAIN_ROOM) return MAIN_ROOM;
  const parsed = RoomIdSchema.safeParse(req.params.id);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'No such room');
  return parsed.data;
};

/** The desks in each room's office. */
export function desksRoutes(desks: DesksService, auth: RequestHandler) {
  const router = Router();
  const me = (req: Request) => req.userId ?? '';
  const desk = (req: Request) => String(req.params.desk);

  router.get('/rooms/:id/desks', auth, async (req, res) => {
    res.json(await desks.list(me(req), roomId(req)));
  });

  /** Take the desk you are sitting at. */
  router.put('/rooms/:id/desks/:desk', auth, async (req, res) => {
    res.json(await desks.claim(me(req), roomId(req), desk(req)));
  });

  router.put('/rooms/:id/desks/:desk/decor', auth, async (req, res) => {
    res.json(await desks.setDecor(me(req), roomId(req), desk(req), req.body ?? {}));
  });

  router.delete('/rooms/:id/desks/:desk', auth, async (req, res) => {
    res.json(await desks.release(me(req), roomId(req), desk(req)));
  });

  return router;
}
