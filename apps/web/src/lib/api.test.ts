import type { AuthResponse } from '@playground/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './api';
import type { TokenStorage } from './token-storage';

const memoryStorage = (initial: string | null): TokenStorage & { value: string | null } => ({
  value: initial,
  async get() {
    return this.value;
  },
  async set(token) {
    this.value = token;
  },
});

const auth = (n: number, ttlMs = 15 * 60_000): AuthResponse => ({
  accessToken: `access-${n}`,
  accessTokenExpiresAt: Date.now() + ttlMs,
  refreshToken: `refresh-${n}`,
  user: {
    id: 'u1',
    email: 'a@b.co',
    displayName: 'A',
    locale: 'vi',
    character: null,
    status: { kind: 'working', note: null, until: null },
    createdAt: '',
  },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('shares one refresh between concurrent requests', async () => {
    const storage = memoryStorage('refresh-0');
    let refreshes = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith('/auth/refresh')) {
          refreshes++;
          return json(200, auth(refreshes));
        }
        return json(200, { auth: (init.headers as Record<string, string>).authorization });
      }),
    );
    const client = createApiClient({ baseUrl: '', storage, onSession: () => {} });

    const results = await Promise.all([
      client.request('/a'),
      client.request('/b'),
      client.request('/c'),
    ]);
    expect(refreshes).toBe(1);
    expect(results).toEqual(Array(3).fill({ auth: 'Bearer access-1' }));
    expect(storage.value).toBe('refresh-1');
  });

  it('refreshes and retries once after a 401', async () => {
    const storage = memoryStorage(null);
    const sessions: Array<AuthResponse | null> = [];
    let meCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/auth/refresh')) return json(200, auth(2));
        meCalls++;
        return meCalls === 1
          ? json(401, { code: 'UNAUTHORIZED', message: 'x' })
          : json(200, { ok: true });
      }),
    );
    const client = createApiClient({ baseUrl: '', storage, onSession: (a) => sessions.push(a) });
    await client.signIn(auth(1));

    await expect(client.request('/me')).resolves.toEqual({ ok: true });
    expect(meCalls).toBe(2);
    expect(storage.value).toBe('refresh-2');
  });

  it('signs out when the refresh token is rejected', async () => {
    const storage = memoryStorage('stale');
    const sessions: Array<AuthResponse | null> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, { code: 'UNAUTHORIZED', message: 'x' })),
    );
    const client = createApiClient({ baseUrl: '', storage, onSession: (a) => sessions.push(a) });

    await expect(client.restore()).resolves.toBe(false);
    expect(storage.value).toBeNull();
    expect(sessions).toEqual([null]);
  });

  it('keeps the refresh token when the network is down', async () => {
    const storage = memoryStorage('keep-me');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    const client = createApiClient({ baseUrl: '', storage, onSession: () => {} });

    await expect(client.restore()).resolves.toBe(false);
    expect(storage.value).toBe('keep-me');
    await expect(client.request('/me')).rejects.toBeInstanceOf(ApiError);
  });
});
