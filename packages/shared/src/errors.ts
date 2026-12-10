export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'RATE_LIMITED',
  'EMAIL_DOMAIN_NOT_ALLOWED',
  'CODE_INVALID',
  'CODE_EXPIRED',
  'RESEND_TOO_SOON',
  'ROOM_EXISTS',
  'ROOM_LIMIT',
  'DESK_TAKEN',
  'PASSWORD_REQUIRED',
  'WRONG_PASSWORD',
  'BANNED',
  'UNAVAILABLE',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Body of every non-2xx JSON response. */
export interface AppErrorBody {
  code: ErrorCode;
  message: string;
  details?: unknown;
}
