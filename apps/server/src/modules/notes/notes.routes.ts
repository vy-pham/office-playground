import { MAIN_ROOM, RoomIdSchema } from '@playground/shared';
import { type Request, type RequestHandler, Router } from 'express';
import { AppError } from '../../lib/errors';
import type { NotesService } from './notes.service';

const roomId = (req: Request) => {
  if (req.params.id === MAIN_ROOM) return MAIN_ROOM;
  const parsed = RoomIdSchema.safeParse(req.params.id);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'No such room');
  return parsed.data;
};

/** Each room's notice board. */
export function notesRoutes(notes: NotesService, auth: RequestHandler) {
  const router = Router();
  const me = (req: Request) => req.userId ?? '';

  router.get('/rooms/:id/notes', auth, async (req, res) => {
    res.json(await notes.list(me(req), roomId(req)));
  });

  router.post('/rooms/:id/notes', auth, async (req, res) => {
    await notes.add(me(req), roomId(req), req.body ?? {});
    res.status(201).json(await notes.list(me(req), roomId(req)));
  });

  router.delete('/notes/:id', auth, async (req, res) => {
    await notes.remove(me(req), String(req.params.id));
    res.status(204).end();
  });

  return router;
}
