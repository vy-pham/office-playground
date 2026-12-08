import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AuthResponse } from '@playground/shared';
import request from 'supertest';
import { createApp } from '../app';
import { loadEnv } from '../config/env';
import { type Database, openDatabase } from '../db/client';
import type { Mailer, MailMessage } from '../mail/mailer';
import type { PushSenders } from '../modules/push/push.service';
import type { PushMessage, PushSender, SendResult } from '../modules/push/senders';

/** Records pushes instead of sending them; `result` decides what the "server" answers. */
export class FakePushSender implements PushSender {
  readonly sent: Array<{ token: string; message: PushMessage }> = [];
  result: SendResult = 'ok';
  async send(token: string, message: PushMessage) {
    this.sent.push({ token, message });
    return this.result;
  }
}

export class FakeMailer implements Mailer {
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

/** An app on a fresh in-memory database with a fake mailer and a controllable clock. */
export async function startTestApp(
  envOverrides: Record<string, string> = {},
  deps: { push?: PushSenders } = {},
) {
  const database: Database = await openDatabase({});
  const mailer = new FakeMailer();
  const clock = { now: new Date('2026-12-03T09:00:00Z') };
  const env = loadEnv({ NODE_ENV: 'test', ...envOverrides });
  const app = createApp({
    env,
    db: database.db,
    mailer,
    clock: () => clock.now,
    rateLimit: false,
    push: deps.push ?? {},
  });

  let server: Server | null = null;

  return {
    app,
    mailer,
    database,
    advance(seconds: number) {
      clock.now = new Date(clock.now.getTime() + seconds * 1000);
    },
    async signIn(email: string): Promise<AuthResponse> {
      await request(app).post('/auth/request-code').send({ email }).expect(200);
      const res = await request(app)
        .post('/auth/verify')
        .send({ email, code: mailer.codeFor(email) })
        .expect(200);
      return res.body;
    },
    /** Starts a real HTTP server with WebSockets; returns the `ws://…/ws` URL. */
    async listen(): Promise<string> {
      server = createServer(app);
      app.realtime.attach(server);
      await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
      return `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
    },
    async close() {
      app.realtime.close();
      if (server) await new Promise((resolve) => server?.close(resolve));
      await database.close();
    },
  };
}
