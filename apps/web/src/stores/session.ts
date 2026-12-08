import type { AuthResponse, UserView } from '@playground/shared';
import { create } from 'zustand';
import { createApiClient } from '../lib/api';
import { API_URL } from '../lib/config';
import { isNative } from '../lib/platform';
import { localTokenStorage, secureTokenStorage } from '../lib/token-storage';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: Status;
  user: UserView | null;
  setUser: (user: UserView) => void;
}

export const useSession = create<SessionState>((set) => ({
  status: 'loading',
  user: null,
  setUser: (user) => set({ user }),
}));

const onSession = (auth: AuthResponse | null) =>
  useSession.setState(
    auth ? { status: 'signedIn', user: auth.user } : { status: 'signedOut', user: null },
  );

const signOutHooks: Array<() => Promise<void>> = [];
/** Work to do while still signed in, right before signing out. */
export const beforeSignOut = (hook: () => Promise<void>) => signOutHooks.push(hook);

export const api = createApiClient({
  baseUrl: API_URL,
  storage: isNative ? secureTokenStorage : localTokenStorage,
  onSession,
  beforeSignOut: async () => {
    await Promise.all(signOutHooks.map((hook) => hook().catch(() => undefined)));
  },
});

/** Restores a saved session once at startup. */
export async function bootSession() {
  await api.restore();
  if (useSession.getState().status === 'loading') onSession(null);
}
