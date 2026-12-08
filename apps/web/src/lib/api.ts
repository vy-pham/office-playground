import type { AppErrorBody, AuthResponse, ErrorCode } from '@playground/shared';
import type { TokenStorage } from './token-storage';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: AppErrorBody,
  ) {
    super(body.message);
  }
  get code(): ErrorCode {
    return this.body.code;
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  storage: TokenStorage;
  /** Called whenever the signed-in session changes (null = signed out). */
  onSession: (auth: AuthResponse | null) => void;
  /** Runs while still signed in, just before signing out (e.g. removing the push token). */
  beforeSignOut?: () => Promise<void>;
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * REST client. Keeps the access token in memory, attaches it to requests, and refreshes
 * it shortly before it expires (or after a 401). Concurrent refreshes share one request,
 * because each refresh token can be used only once.
 */
export function createApiClient({ baseUrl, storage, onSession, beforeSignOut }: ApiClientOptions) {
  let accessToken: string | null = null;
  let accessTokenExpiresAt = 0;
  let refreshing: Promise<boolean> | null = null;

  async function raw(path: string, method: string, body?: unknown, token?: string | null) {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, { code: 'INTERNAL', message: 'Network error' });
    }
    if (!res.ok) {
      const errorBody = (await res.json().catch(() => null)) as AppErrorBody | null;
      throw new ApiError(res.status, errorBody ?? { code: 'INTERNAL', message: res.statusText });
    }
    return res.status === 204 ? undefined : res.json();
  }

  async function applyAuth(auth: AuthResponse) {
    accessToken = auth.accessToken;
    accessTokenExpiresAt = auth.accessTokenExpiresAt;
    await storage.set(auth.refreshToken);
    onSession(auth);
  }

  async function clearAuth() {
    accessToken = null;
    accessTokenExpiresAt = 0;
    await storage.set(null);
    onSession(null);
  }

  /** Exchanges the stored refresh token for a new session. False = signed out. */
  function refresh(): Promise<boolean> {
    refreshing ??= (async () => {
      const refreshToken = await storage.get();
      if (!refreshToken) return false;
      try {
        await applyAuth((await raw('/auth/refresh', 'POST', { refreshToken })) as AuthResponse);
        return true;
      } catch (err) {
        // Only a definite "no" signs the user out; a network blip keeps the token for later.
        if (err instanceof ApiError && err.status === 401) await clearAuth();
        return false;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function validAccessToken(): Promise<string | null> {
    if (accessToken && accessTokenExpiresAt - Date.now() > 30_000) return accessToken;
    return (await refresh()) ? accessToken : null;
  }

  /** Authenticated request; retries once after refreshing on 401. */
  async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    try {
      return (await raw(path, method, body, await validAccessToken())) as T;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && (await refresh())) {
        return (await raw(path, method, body, accessToken)) as T;
      }
      throw err;
    }
  }

  return {
    request,
    /** Restores the session from storage on startup. */
    restore: refresh,
    /** For socket/realtime connections. */
    validAccessToken,
    /** Unauthenticated call (sign-in endpoints). */
    publicRequest: <T>(path: string, body: unknown) => raw(path, 'POST', body) as Promise<T>,
    signIn: applyAuth,
    async signOut() {
      await beforeSignOut?.().catch(() => undefined);
      const refreshToken = await storage.get();
      if (refreshToken) await raw('/auth/logout', 'POST', { refreshToken }).catch(() => undefined);
      await clearAuth();
    },
  };
}
