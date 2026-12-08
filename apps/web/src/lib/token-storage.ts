import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';

/**
 * Where the refresh token lives between visits. The web uses localStorage; the mobile app
 * keeps it in the iOS Keychain / Android Keystore. The access token is never persisted:
 * it only lives in memory.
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

/** iOS Keychain (this device only, after first unlock) / Android Keystore-encrypted. */
export const secureTokenStorage: TokenStorage = {
  async get() {
    try {
      return (await SecureStoragePlugin.get({ key: KEY })).value || null;
    } catch {
      // Missing key, or a value restored from a backup that this device cannot decrypt.
      return null;
    }
  },
  async set(token) {
    try {
      if (token) await SecureStoragePlugin.set({ key: KEY, value: token });
      else await SecureStoragePlugin.remove({ key: KEY });
    } catch {
      // Nothing stored to remove, or the keychain is locked: the session won't be kept.
    }
  },
};
