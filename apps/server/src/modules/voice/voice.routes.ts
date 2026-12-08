import { MAIN_ROOM, RoomIdSchema, type VoiceConfigResponse } from '@playground/shared';
import { type Request, type RequestHandler, Router } from 'express';
import { AppError } from '../../lib/errors';
import type { VoiceService } from './voice.service';

const roomId = (req: Request) => {
  if (req.params.id === MAIN_ROOM) return MAIN_ROOM;
  const parsed = RoomIdSchema.safeParse(req.params.id);
  if (!parsed.success) throw new AppError('NOT_FOUND', 'No such room');
  return parsed.data;
};

/** Voice chat: is it on, and a LiveKit token for a room's channel. */
export function voiceRoutes(voice: VoiceService, auth: RequestHandler) {
  const router = Router();

  router.get('/voice', auth, (_req, res) => {
    res.json({ enabled: voice.enabled } satisfies VoiceConfigResponse);
  });

  router.post('/rooms/:id/voice-token', auth, async (req, res) => {
    res.json(await voice.token(req.userId ?? '', roomId(req)));
  });

  return router;
}
