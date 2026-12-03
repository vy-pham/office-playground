import { RefreshBodySchema, RequestCodeBodySchema, VerifyCodeBodySchema } from '@playground/shared';
import { type RequestHandler, Router } from 'express';
import { parse } from '../../lib/validate';
import type { AuthService } from './auth.service';

export function authRoutes(auth: AuthService, limiter: RequestHandler) {
  const router = Router();

  router.post('/auth/request-code', limiter, async (req, res) => {
    const body = parse(RequestCodeBodySchema, req.body);
    res.json(await auth.requestCode(body.email, body.locale));
  });

  router.post('/auth/verify', limiter, async (req, res) => {
    const body = parse(VerifyCodeBodySchema, req.body);
    res.json(await auth.verifyCode(body.email, body.code, req.get('user-agent')));
  });

  router.post('/auth/refresh', limiter, async (req, res) => {
    const body = parse(RefreshBodySchema, req.body);
    res.json(await auth.refresh(body.refreshToken, req.get('user-agent')));
  });

  router.post('/auth/logout', async (req, res) => {
    const body = parse(RefreshBodySchema, req.body);
    await auth.logout(body.refreshToken);
    res.status(204).end();
  });

  return router;
}
