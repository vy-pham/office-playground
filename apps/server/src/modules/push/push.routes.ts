import { type Request, type RequestHandler, Router } from 'express';
import type { PushService } from './push.service';

/** The mobile app registers its device for notifications, and removes it on sign-out. */
export function pushRoutes(push: PushService, auth: RequestHandler) {
  const router = Router();
  const me = (req: Request) => req.userId ?? '';

  router.put('/me/push-token', auth, async (req, res) => {
    await push.register(me(req), req.body ?? {});
    res.status(204).end();
  });

  router.delete('/me/push-token', auth, async (req, res) => {
    await push.unregister(me(req), req.body ?? {});
    res.status(204).end();
  });

  return router;
}
