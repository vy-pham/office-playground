import type { AppErrorBody, ErrorCode } from '@playground/shared';

const STATUS: Partial<Record<ErrorCode, number>> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  EMAIL_DOMAIN_NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  ROOM_EXISTS: 409,
  DESK_TAKEN: 409,
  PASSWORD_REQUIRED: 403,
  WRONG_PASSWORD: 403,
  BANNED: 403,
  RATE_LIMITED: 429,
  RESEND_TOO_SOON: 429,
  INTERNAL: 500,
  UNAVAILABLE: 503,
};

/** Throw from services; the error middleware turns it into an `AppErrorBody`. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = code,
    readonly details?: unknown,
  ) {
    super(message);
  }

  get status(): number {
    return STATUS[this.code] ?? 400;
  }

  toBody(): AppErrorBody {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}
