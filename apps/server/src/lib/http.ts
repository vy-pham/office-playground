import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { TokenService } from '../modules/auth/token.service';
import { AppError } from './errors';

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate`. */
      userId?: string;
    }
  }
}

/** Requires `Authorization: Bearer <access token>`. */
export const authenticate =
  (tokens: TokenService): RequestHandler =>
  async (req, _res, next) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    req.userId = (await tokens.verifyAccess(token)).userId;
    next();
  };

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: 'Route not found' });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    if (err.status >= 500) console.error(err.message, err.details ?? '');
    res.status(err.status).json(err.toBody());
    return;
  }
  // Malformed JSON body (from express.json()).
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    res.status(400).json({ code: 'VALIDATION_FAILED', message: 'Invalid request body' });
    return;
  }
  console.error(err);
  res.status(500).json({ code: 'INTERNAL', message: 'Internal server error' });
};
