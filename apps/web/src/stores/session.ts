import type { AuthResponse, UserView } from '@playground/shared';
import { create } from 'zustand';
import { createApiClient } from '../lib/api';
import { API_URL } from '../lib/config';
import { localTokenStorage } from '../lib/token-storage';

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

export const api = createApiClient({ baseUrl: API_URL, storage: localTokenStorage, onSession });

/** Restores a saved session once at startup. */
export async function bootSession() {
  await api.restore();
  if (useSession.getState().status === 'loading') onSession(null);
}
