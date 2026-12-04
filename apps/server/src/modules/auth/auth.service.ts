import {
  type AuthResponse,
  LOGIN_CODE_LENGTH,
  type Locale,
  type RequestCodeResponse,
} from '@playground/shared';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { loginCodes, refreshTokens, type User, users } from '../../db/schema';
import type { Clock } from '../../lib/clock';
import { hmac, newNumericCode, newOpaqueToken, safeEqualHex, sha256 } from '../../lib/crypto';
import { AppError } from '../../lib/errors';
import type { Mailer } from '../../mail/mailer';
import { loginCodeEmail } from '../../mail/templates';
import { loadUserView } from '../users/user-view';
import type { TokenService } from './token.service';

export const CODE_TTL_SECONDS = 10 * 60;
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;
export const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;

export interface AuthServiceDeps {
  db: Db;
  tokens: TokenService;
  mailer: Mailer;
  clock: Clock;
  /** Keys the code hashes, so a leaked table cannot be brute-forced offline. */
  secret: string;
  appName: string;
  /** Lower-case domains allowed to sign in. Empty = anyone. */
  allowedDomains: string[];
}

/**
 * Passwordless sign-in: an emailed one-time code creates the account on first use.
 * Sessions are a short-lived JWT plus a rotating opaque refresh token.
 */
export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  async requestCode(email: string, locale: Locale = 'vi'): Promise<RequestCodeResponse> {
    const { db, clock } = this.deps;
    this.assertDomainAllowed(email);
    const now = clock();

    const [existing] = await db.select().from(loginCodes).where(eq(loginCodes.email, email));
    if (existing) {
      const waitMs = existing.sentAt.getTime() + RESEND_COOLDOWN_SECONDS * 1000 - now.getTime();
      if (waitMs > 0) {
        throw new AppError('RESEND_TOO_SOON', 'Wait before asking for another code', {
          retryAfterSeconds: Math.ceil(waitMs / 1000),
        });
      }
    }
    const windowOpen = existing && now.getTime() - existing.windowStartedAt.getTime() < HOUR_MS;
    if (windowOpen && existing.sendCount >= MAX_CODES_PER_HOUR) {
      throw new AppError('RATE_LIMITED', 'Too many codes requested for this email');
    }

    const code = newNumericCode(LOGIN_CODE_LENGTH);
    const row = {
      email,
      codeHash: this.hashCode(email, code),
      expiresAt: new Date(now.getTime() + CODE_TTL_SECONDS * 1000),
      attempts: 0,
      sentAt: now,
      windowStartedAt: windowOpen ? existing.windowStartedAt : now,
      sendCount: windowOpen ? existing.sendCount + 1 : 1,
    };
    await db
      .insert(loginCodes)
      .values(row)
      .onConflictDoUpdate({ target: loginCodes.email, set: row });

    try {
      await this.deps.mailer.send(
        loginCodeEmail({
          to: email,
          code,
          locale,
          appName: this.deps.appName,
          expiresInMinutes: CODE_TTL_SECONDS / 60,
        }),
      );
    } catch (err) {
      // Let the user retry straight away instead of waiting out the cooldown.
      await db.delete(loginCodes).where(eq(loginCodes.email, email));
      throw new AppError('INTERNAL', 'Could not send the email', { cause: String(err) });
    }

    return { resendAfterSeconds: RESEND_COOLDOWN_SECONDS, expiresInSeconds: CODE_TTL_SECONDS };
  }

  async verifyCode(email: string, code: string, userAgent?: string): Promise<AuthResponse> {
    const { db, clock } = this.deps;
    const now = clock();

    // Count the attempt first (atomically), then compare: parallel guesses cannot exceed the cap.
    const [attempt] = await db
      .update(loginCodes)
      .set({ attempts: sql`${loginCodes.attempts} + 1` })
      .where(and(eq(loginCodes.email, email), lt(loginCodes.attempts, MAX_ATTEMPTS)))
      .returning();
    if (!attempt) {
      const [exists] = await db.select().from(loginCodes).where(eq(loginCodes.email, email));
      if (exists) await db.delete(loginCodes).where(eq(loginCodes.email, email));
      throw exists
        ? new AppError('CODE_EXPIRED', 'Too many wrong codes, ask for a new one')
        : new AppError('CODE_INVALID', 'Wrong code');
    }
    if (attempt.expiresAt.getTime() <= now.getTime()) {
      await db.delete(loginCodes).where(eq(loginCodes.email, email));
      throw new AppError('CODE_EXPIRED', 'The code has expired');
    }
    const codeHash = this.hashCode(email, code);
    if (!safeEqualHex(codeHash, attempt.codeHash)) {
      const attemptsLeft = MAX_ATTEMPTS - attempt.attempts;
      if (attemptsLeft <= 0) await db.delete(loginCodes).where(eq(loginCodes.email, email));
      throw new AppError('CODE_INVALID', 'Wrong code', { attemptsLeft });
    }
    // Consume the code; if two requests race with the right code only one wins.
    const consumed = await db
      .delete(loginCodes)
      .where(and(eq(loginCodes.email, email), eq(loginCodes.codeHash, codeHash)))
      .returning({ email: loginCodes.email });
    if (consumed.length === 0) throw new AppError('CODE_INVALID', 'Wrong code');

    const [user] = await db
      .insert(users)
      .values({ email, lastLoginAt: now })
      .onConflictDoUpdate({ target: users.email, set: { lastLoginAt: now } })
      .returning();
    if (!user) throw new AppError('INTERNAL', 'Could not create the user');
    return this.issue(user, userAgent);
  }

  async refresh(refreshToken: string, userAgent?: string): Promise<AuthResponse> {
    const { db, clock } = this.deps;
    const now = clock();
    const [token] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, sha256(refreshToken)));
    if (!token || token.expiresAt.getTime() <= now.getTime()) {
      throw new AppError('UNAUTHORIZED', 'Invalid refresh token');
    }
    const [rotated] = await db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.id, token.id), isNull(refreshTokens.revokedAt)))
      .returning();
    if (!rotated) {
      // An already-rotated token came back: assume it was stolen and end every session.
      await this.revokeAll(token.userId);
      throw new AppError('UNAUTHORIZED', 'Refresh token reuse detected');
    }
    const [user] = await db.select().from(users).where(eq(users.id, token.userId));
    if (!user) throw new AppError('UNAUTHORIZED', 'User no longer exists');
    return this.issue(user, userAgent);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.deps.db
      .update(refreshTokens)
      .set({ revokedAt: this.deps.clock() })
      .where(
        and(eq(refreshTokens.tokenHash, sha256(refreshToken)), isNull(refreshTokens.revokedAt)),
      );
  }

  async revokeAll(userId: string): Promise<void> {
    await this.deps.db
      .update(refreshTokens)
      .set({ revokedAt: this.deps.clock() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  private async issue(user: User, userAgent?: string): Promise<AuthResponse> {
    const access = await this.deps.tokens.signAccess({ userId: user.id });
    const refreshToken = newOpaqueToken();
    await this.deps.db.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(this.deps.clock().getTime() + REFRESH_TTL_MS),
      userAgent: userAgent?.slice(0, 200) ?? null,
    });
    const view = await loadUserView(this.deps.db, user.id, this.deps.clock());
    if (!view) throw new AppError('UNAUTHORIZED', 'User no longer exists');
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken,
      user: view,
    };
  }

  private hashCode(email: string, code: string) {
    return hmac(this.deps.secret, `login-code:${email}:${code}`);
  }

  private assertDomainAllowed(email: string) {
    const { allowedDomains } = this.deps;
    if (allowedDomains.length === 0) return;
    const domain = email.slice(email.lastIndexOf('@') + 1);
    if (!allowedDomains.includes(domain)) {
      throw new AppError('EMAIL_DOMAIN_NOT_ALLOWED', 'This email domain cannot sign in');
    }
  }
}
