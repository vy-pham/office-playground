import {
  ChangeRoomPasswordBodySchema,
  CreateRoomBodySchema,
  JoinRoomBodySchema,
  RoomIdSchema,
  UpdateRoomBodySchema,
} from '@playground/shared';
import { type Request, type RequestHandler, Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { parse } from '../../lib/validate';
import type { RoomsService } from './rooms.service';

const roomId = (req: Request) => {
  const parsed = RoomIdSchema.safeParse(req.params.id);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'No such room');
  return parsed.data;
};

const userId = (req: Request) => {
  const parsed = z.string().uuid().safeParse(req.params.userId);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'No such person');
  return parsed.data;
};

export function roomsRoutes(rooms: RoomsService, auth: RequestHandler, limiter: RequestHandler) {
  const router = Router();
  const me = (req: Request) => req.userId ?? '';

  router.get('/rooms', auth, async (req, res) => {
    res.json(await rooms.list(me(req)));
  });

  router.post('/rooms', auth, limiter, async (req, res) => {
    const body = parse(CreateRoomBodySchema, req.body);
    res.status(201).json(await rooms.create(me(req), body.id, body.password));
  });

  router.post('/rooms/:id/join', auth, limiter, async (req, res) => {
    const body = parse(JoinRoomBodySchema, req.body ?? {});
    res.json(await rooms.join(me(req), roomId(req), body));
  });

  router.get('/rooms/:id/invite', auth, async (req, res) => {
    res.json(await rooms.invite(me(req), roomId(req)));
  });

  // The owner's tools.
  router.patch('/rooms/:id', auth, async (req, res) => {
    res.json(await rooms.update(me(req), roomId(req), parse(UpdateRoomBodySchema, req.body)));
  });

  router.put('/rooms/:id/password', auth, limiter, async (req, res) => {
    const body = parse(ChangeRoomPasswordBodySchema, req.body);
    await rooms.changePassword(me(req), roomId(req), body.password);
    res.status(204).end();
  });

  router.post('/rooms/:id/invite', auth, async (req, res) => {
    res.json(await rooms.resetInvite(me(req), roomId(req)));
  });

  router.get('/rooms/:id/members', auth, async (req, res) => {
    res.json(await rooms.members(me(req), roomId(req)));
  });

  router.delete('/rooms/:id/members/:userId', auth, async (req, res) => {
    await rooms.removeMember(me(req), roomId(req), userId(req));
    res.status(204).end();
  });

  router.put('/rooms/:id/bans/:userId', auth, async (req, res) => {
    await rooms.ban(me(req), roomId(req), userId(req));
    res.status(204).end();
  });

  router.delete('/rooms/:id/bans/:userId', auth, async (req, res) => {
    await rooms.unban(me(req), roomId(req), userId(req));
    res.status(204).end();
  });

  router.delete('/rooms/:id', auth, async (req, res) => {
    await rooms.remove(me(req), roomId(req));
    res.status(204).end();
  });

  return router;
}
