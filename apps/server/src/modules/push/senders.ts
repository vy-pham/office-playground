import { connect } from 'node:http2';
import { importPKCS8, SignJWT } from 'jose';

/** One notification for one device. */
export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
}

/** `gone`: the token is no longer valid (app removed, token rotated) and should be forgotten. */
export type SendResult = 'ok' | 'gone' | 'error';

export interface PushSender {
  send(token: string, message: PushMessage): Promise<SendResult>;
}

/** PEM keys in env vars usually come with `\n` written out. */
const pem = (key: string) => key.replace(/\\n/g, '\n').trim();

// ── Android: Firebase Cloud Messaging, HTTP v1 API ────────────────────────────

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** `FCM_SERVICE_ACCOUNT`: the service-account JSON, as is or base64-encoded. */
export function parseServiceAccount(raw: string): ServiceAccount {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const json = JSON.parse(text) as Partial<ServiceAccount>;
  if (!json.project_id || !json.client_email || !json.private_key) {
    throw new Error('FCM_SERVICE_ACCOUNT needs project_id, client_email and private_key');
  }
  return json as ServiceAccount;
}

export function createFcmSender(
  account: ServiceAccount,
  fetchImpl: typeof fetch = fetch,
): PushSender {
  let cached: { token: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt - Date.now() > 60_000) return cached.token;
    const key = await importPKCS8(pem(account.private_key), 'RS256');
    const now = Math.floor(Date.now() / 1000);
    const assertion = await new SignJWT({
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(account.client_email)
      .setAudience('https://oauth2.googleapis.com/token')
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(key);
    const res = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) throw new Error(`FCM auth failed: ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
    return cached.token;
  }

  return {
    async send(token, message) {
      try {
        const res = await fetchImpl(
          `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${await accessToken()}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token,
                notification: { title: message.title, body: message.body },
                data: message.data,
                android: { priority: 'high', notification: { sound: 'default' } },
              },
            }),
          },
        );
        if (res.ok) return 'ok';
        const err = (await res.json().catch(() => null)) as {
          error?: { status?: string; details?: Array<{ errorCode?: string }> };
        } | null;
        const code = err?.error?.details?.find((d) => d.errorCode)?.errorCode;
        // Only a definite "unknown device" drops the token (INVALID_ARGUMENT can also mean a
        // bad payload, which is our bug, not the device's).
        return res.status === 404 || code === 'UNREGISTERED' ? 'gone' : 'error';
      } catch {
        return 'error';
      }
    },
  };
}

// ── iOS: Apple Push Notification service (token-based auth, HTTP/2) ───────────

export interface ApnsConfig {
  keyId: string;
  teamId: string;
  /** Contents of the AuthKey_XXXX.p8 file. */
  privateKey: string;
  bundleId: string;
  production: boolean;
}

export function createApnsSender(config: ApnsConfig): PushSender {
  const host = config.production
    ? 'https://api.push.apple.com'
    : 'https://api.sandbox.push.apple.com';
  let jwt: { token: string; at: number } | null = null;

  // Apple wants the token refreshed at most every 20 minutes and at least every hour.
  async function bearer(): Promise<string> {
    if (jwt && Date.now() - jwt.at < 40 * 60_000) return jwt.token;
    const key = await importPKCS8(pem(config.privateKey), 'ES256');
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: config.keyId })
      .setIssuer(config.teamId)
      .setIssuedAt()
      .sign(key);
    jwt = { token, at: Date.now() };
    return token;
  }

  return {
    async send(token, message) {
      if (!/^[0-9a-f]{32,200}$/i.test(token)) return 'gone';
      let authorization: string;
      try {
        authorization = `bearer ${await bearer()}`;
      } catch {
        return 'error';
      }
      const payload = JSON.stringify({
        aps: { alert: { title: message.title, body: message.body }, sound: 'default' },
        ...message.data,
      });
      return new Promise<SendResult>((resolve) => {
        const session = connect(host);
        const done = (result: SendResult) => {
          session.close();
          resolve(result);
        };
        session.on('error', () => done('error'));
        const req = session.request({
          ':method': 'POST',
          ':path': `/3/device/${token}`,
          authorization,
          'apns-topic': config.bundleId,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          'content-type': 'application/json',
        });
        let status = 0;
        let body = '';
        req.setEncoding('utf8');
        req.on('response', (headers) => {
          status = Number(headers[':status']);
        });
        req.on('data', (chunk: string) => {
          body += chunk;
        });
        req.on('end', () => {
          if (status === 200) return done('ok');
          const reason = (() => {
            try {
              return (JSON.parse(body) as { reason?: string }).reason;
            } catch {
              return undefined;
            }
          })();
          done(
            status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered'
              ? 'gone'
              : 'error',
          );
        });
        req.on('error', () => done('error'));
        req.setTimeout(10_000, () => {
          req.close();
          done('error');
        });
        req.end(payload);
      });
    },
  };
}
