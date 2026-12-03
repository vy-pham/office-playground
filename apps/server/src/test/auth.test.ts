import type { AuthResponse, UserView } from '@playground/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { loadEnv } from '../config/env';
import { type Database, openDatabase } from '../db/client';
import type { Mailer, MailMessage } from '../mail/mailer';
import {
  CODE_TTL_SECONDS,
  MAX_ATTEMPTS,
  RESEND_COOLDOWN_SECONDS,
} from '../modules/auth/auth.service';

class FakeMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  fail = false;
  async send(message: MailMessage) {
    if (this.fail) throw new Error('smtp down');
    this.sent.push(message);
  }
  /** The code in the last email sent to this address. */
  codeFor(email: string): string {
    const mail = this.sent.filter((m) => m.to === email).at(-1);
    const code = mail?.text.match(/\b\d{6}\b/)?.[0];
    if (!code) throw new Error(`no code sent to ${email}`);
    return code;
  }
}

let database: Database;
let mailer: FakeMailer;
let now: Date;
let app: ReturnType<typeof createApp>;

async function setup(envOverrides: Record<string, string> = {}) {
  database = await openDatabase({});
  mailer = new FakeMailer();
  now = new Date('2026-12-03T09:00:00Z');
  const env = loadEnv({ NODE_ENV: 'test', ...envOverrides });
  app = createApp({ env, db: database.db, mailer, clock: () => now, rateLimit: false });
}

const advance = (seconds: number) => {
  now = new Date(now.getTime() + seconds * 1000);
};

const requestCode = (email: string) => request(app).post('/auth/request-code').send({ email });
const verify = (email: string, code: string) =>
  request(app).post('/auth/verify').send({ email, code });

async function signIn(email: string): Promise<AuthResponse> {
  await requestCode(email).expect(200);
  const res = await verify(email, mailer.codeFor(email)).expect(200);
  return res.body;
}

beforeEach(() => setup());
afterEach(() => database.close());

describe('email code sign-in', () => {
  it('emails a code that signs the user in and creates the account', async () => {
    const res = await requestCode('Alice@Example.com ').expect(200);
    expect(res.body).toEqual({
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
      expiresInSeconds: CODE_TTL_SECONDS,
    });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('alice@example.com');

    const auth = (
      await verify('alice@example.com', mailer.codeFor('alice@example.com')).expect(200)
    ).body as AuthResponse;
    expect(auth.user).toMatchObject({
      email: 'alice@example.com',
      displayName: null,
      locale: 'vi',
    });
    expect(auth.accessToken).toBeTruthy();
    expect(auth.refreshToken).toBeTruthy();

    const me = await request(app)
      .get('/me')
      .set('authorization', `Bearer ${auth.accessToken}`)
      .expect(200);
    expect((me.body as UserView).id).toBe(auth.user.id);
  });

  it('signs an existing user into the same account', async () => {
    const first = await signIn('bob@example.com');
    advance(RESEND_COOLDOWN_SECONDS);
    const second = await signIn('bob@example.com');
    expect(second.user.id).toBe(first.user.id);
  });

  it('a code works only once', async () => {
    await requestCode('carol@example.com').expect(200);
    const code = mailer.codeFor('carol@example.com');
    await verify('carol@example.com', code).expect(200);
    const again = await verify('carol@example.com', code).expect(400);
    expect(again.body.code).toBe('CODE_INVALID');
  });

  it('rejects wrong codes and burns the code after too many attempts', async () => {
    await requestCode('dave@example.com').expect(200);
    const right = mailer.codeFor('dave@example.com');
    const wrong = right === '000000' ? '111111' : '000000';

    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      const res = await verify('dave@example.com', wrong).expect(400);
      expect(res.body).toMatchObject({
        code: 'CODE_INVALID',
        details: { attemptsLeft: MAX_ATTEMPTS - i },
      });
    }
    await verify('dave@example.com', wrong).expect(400);
    // Even the right code no longer works.
    const res = await verify('dave@example.com', right).expect(400);
    expect(res.body.code).toMatch(/CODE_(INVALID|EXPIRED)/);
  });

  it('rejects an expired code', async () => {
    await requestCode('erin@example.com').expect(200);
    advance(CODE_TTL_SECONDS + 1);
    const res = await verify('erin@example.com', mailer.codeFor('erin@example.com')).expect(400);
    expect(res.body.code).toBe('CODE_EXPIRED');
  });

  it('enforces the resend cooldown and invalidates the previous code', async () => {
    await requestCode('frank@example.com').expect(200);
    const firstCode = mailer.codeFor('frank@example.com');

    const tooSoon = await requestCode('frank@example.com').expect(429);
    expect(tooSoon.body).toMatchObject({ code: 'RESEND_TOO_SOON' });
    expect(tooSoon.body.details.retryAfterSeconds).toBeGreaterThan(0);

    advance(RESEND_COOLDOWN_SECONDS);
    await requestCode('frank@example.com').expect(200);
    const secondCode = mailer.codeFor('frank@example.com');
    if (firstCode !== secondCode) await verify('frank@example.com', firstCode).expect(400);
    await verify('frank@example.com', secondCode).expect(200);
  });

  it('caps how many codes one email can get per hour', async () => {
    for (let i = 0; i < 5; i++) {
      await requestCode('gina@example.com').expect(200);
      advance(RESEND_COOLDOWN_SECONDS);
    }
    const res = await requestCode('gina@example.com').expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
    advance(3600);
    await requestCode('gina@example.com').expect(200);
  });

  it('does not reveal whether an account exists', async () => {
    await signIn('known@example.com');
    const known = await requestCode('known@example.com');
    const unknown = await requestCode('unknown@example.com');
    expect(known.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
  });

  it('validates input', async () => {
    expect((await requestCode('not-an-email').expect(400)).body.code).toBe('VALIDATION_FAILED');
    expect((await verify('a@example.com', '12ab56').expect(400)).body.code).toBe(
      'VALIDATION_FAILED',
    );
    await request(app)
      .post('/auth/request-code')
      .set('content-type', 'application/json')
      .send('{bad json')
      .expect(400);
  });

  it('lets the user retry immediately when the email cannot be sent', async () => {
    mailer.fail = true;
    await requestCode('hank@example.com').expect(500);
    mailer.fail = false;
    await requestCode('hank@example.com').expect(200);
  });
});

describe('allowed email domains', () => {
  beforeEach(async () => {
    await database.close();
    await setup({ ALLOWED_EMAIL_DOMAINS: 'company.com, Team.company.com' });
  });

  it('only sends codes to allowed domains', async () => {
    await requestCode('ivy@company.com').expect(200);
    await requestCode('ivy@team.company.com').expect(200);
    const res = await requestCode('ivy@gmail.com').expect(403);
    expect(res.body.code).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
    expect(mailer.sent).toHaveLength(2);
  });
});

describe('sessions', () => {
  it('rejects missing or bad access tokens', async () => {
    await request(app).get('/me').expect(401);
    await request(app).get('/me').set('authorization', 'Bearer nope').expect(401);
  });

  it('rotates refresh tokens', async () => {
    const auth = await signIn('jack@example.com');
    const res = await request(app)
      .post('/auth/refresh')
      .send({ refreshToken: auth.refreshToken })
      .expect(200);
    const next = res.body as AuthResponse;
    expect(next.refreshToken).not.toBe(auth.refreshToken);
    expect(next.user.id).toBe(auth.user.id);
    await request(app).post('/auth/refresh').send({ refreshToken: next.refreshToken }).expect(200);
  });

  it('reusing a rotated refresh token ends every session of that user', async () => {
    const auth = await signIn('kate@example.com');
    const rotated = (
      await request(app).post('/auth/refresh').send({ refreshToken: auth.refreshToken }).expect(200)
    ).body as AuthResponse;

    // The old token comes back (e.g. stolen): rejected, and the new one dies too.
    await request(app).post('/auth/refresh').send({ refreshToken: auth.refreshToken }).expect(401);
    await request(app)
      .post('/auth/refresh')
      .send({ refreshToken: rotated.refreshToken })
      .expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const auth = await signIn('liam@example.com');
    await request(app).post('/auth/logout').send({ refreshToken: auth.refreshToken }).expect(204);
    await request(app).post('/auth/refresh').send({ refreshToken: auth.refreshToken }).expect(401);
  });

  it('refresh tokens expire', async () => {
    const auth = await signIn('mia@example.com');
    advance(31 * 24 * 3600);
    await request(app).post('/auth/refresh').send({ refreshToken: auth.refreshToken }).expect(401);
  });
});

describe('profile', () => {
  it('sets the display name and language', async () => {
    const auth = await signIn('nora@example.com');
    const res = await request(app)
      .patch('/me')
      .set('authorization', `Bearer ${auth.accessToken}`)
      .send({ displayName: '  Nora  ', locale: 'en' })
      .expect(200);
    expect(res.body).toMatchObject({ displayName: 'Nora', locale: 'en' });
  });

  it('validates the display name', async () => {
    const auth = await signIn('omar@example.com');
    for (const displayName of ['A', 'x'.repeat(33), '<script>']) {
      await request(app)
        .patch('/me')
        .set('authorization', `Bearer ${auth.accessToken}`)
        .send({ displayName })
        .expect(400);
    }
    await request(app)
      .patch('/me')
      .set('authorization', `Bearer ${auth.accessToken}`)
      .send({})
      .expect(400);
  });
});
