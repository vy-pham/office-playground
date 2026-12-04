/**
 * Where the refresh token lives between visits. The web uses localStorage; the mobile
 * app (Capacitor) will plug in Keychain/Keystore-backed storage behind the same interface.
 * The access token is never persisted: it only lives in memory.
 */
export interface TokenStorage {
  get(): Promise<string | null>;
  set(token: string | null): Promise<void>;
}

const KEY = 'playground.refreshToken';

export const localTokenStorage: TokenStorage = {
  async get() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  async set(token) {
    try {
      if (token) localStorage.setItem(KEY, token);
      else localStorage.removeItem(KEY);
    } catch {
      // Storage blocked (private mode…): the session just won't survive a reload.
    }
  },
};
