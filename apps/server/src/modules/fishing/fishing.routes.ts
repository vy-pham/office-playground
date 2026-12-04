import { type Request, type RequestHandler, Router } from 'express';
import type { FishingService } from './fishing.service';

/** Your bag and the anglers' board. Catching and letting go happen over the WebSocket. */
export function fishingRoutes(fishing: FishingService, auth: RequestHandler) {
  const router = Router();
  const me = (req: Request) => req.userId ?? '';

  router.get('/fishing/bag', auth, async (req, res) => {
    res.json(await fishing.bag(me(req)));
  });

  router.get('/fishing/leaderboard', auth, async (_req, res) => {
    res.json(await fishing.leaderboard());
  });

  return router;
}
