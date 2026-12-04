import { type JoinRoomResponse, MAIN_ROOM, type UserView } from '@playground/shared';
import { type FormEvent, lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import { Button, FieldError, Input, Panel } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import { api } from '../../stores/session';
import { forgetInvite, navigate, useRoute } from './route';

const World = lazy(() => import('../world/World'));

type Gate =
  | { state: 'checking' }
  | { state: 'open' }
  | { state: 'password'; error: string | null }
  | { state: 'missing' }
  | { state: 'failed'; error: string };

/**
 * Lets you into the room in the address bar: the main courtyard always; a room if you are
 * a member, came with its invite link, or type its password.
 */
export function RoomGate({ user, loading }: { user: UserView; loading: ReactNode }) {
  const t = useT();
  const { room, invite } = useRoute();
  const [gate, setGate] = useState<Gate>({ state: room === MAIN_ROOM ? 'open' : 'checking' });

  // Re-check only when the room or the invite changes, not on language switches.
  // biome-ignore lint/correctness/useExhaustiveDependencies: t is only used for messages
  useEffect(() => {
    if (room === MAIN_ROOM) {
      setGate({ state: 'open' });
      return;
    }
    let cancelled = false;
    setGate({ state: 'checking' });
    api
      .request<JoinRoomResponse>(`/rooms/${encodeURIComponent(room)}/join`, 'POST', {
        invite: invite ?? undefined,
      })
      .then(() => {
        if (cancelled) return;
        if (invite) forgetInvite();
        setGate({ state: 'open' });
      })
      .catch((err) => {
        if (cancelled) return;
        if (invite) forgetInvite();
        if (err instanceof ApiError && err.status === 404) setGate({ state: 'missing' });
        else if (
          err instanceof ApiError &&
          (err.code === 'PASSWORD_REQUIRED' || err.code === 'WRONG_PASSWORD')
        ) {
          // A stale or wrong link falls back to asking for the password.
          setGate({ state: 'password', error: invite ? t('rooms.badInvite') : null });
        } else setGate({ state: 'failed', error: errorText(t, err) });
      });
    return () => {
      cancelled = true;
    };
  }, [room, invite]);

  if (gate.state === 'open' && user.character) {
    return (
      <Suspense fallback={loading}>
        <World key={room} room={room} user={user} character={user.character} />
      </Suspense>
    );
  }
  if (gate.state === 'checking') return loading;

  return (
    <div className="relative flex min-h-full items-center justify-center p-4">
      {gate.state === 'password' ? (
        <PasswordDialog
          room={room}
          error={gate.error}
          onJoined={() => setGate({ state: 'open' })}
          onError={(error) => setGate({ state: 'password', error })}
        />
      ) : (
        <Panel className="w-full max-w-md animate-rise space-y-5">
          <h1 className="font-semibold text-2xl tracking-tight">
            {gate.state === 'missing' ? t('rooms.missingTitle') : t('rooms.failedTitle')}
          </h1>
          <p className="text-muted">
            {gate.state === 'failed' ? gate.error : t('rooms.missing', { id: room })}
          </p>
          <Button className="w-full" onClick={() => navigate(MAIN_ROOM)}>
            {t('rooms.backToMain')}
          </Button>
        </Panel>
      )}
    </div>
  );
}

function PasswordDialog({
  room,
  error,
  onJoined,
  onError,
}: {
  room: string;
  error: string | null;
  onJoined: () => void;
  onError: (error: string) => void;
}) {
  const t = useT();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.request(`/rooms/${encodeURIComponent(room)}/join`, 'POST', { password });
      onJoined();
    } catch (err) {
      onError(errorText(t, err));
      setBusy(false);
    }
  };

  return (
    <Panel className="w-full max-w-md animate-rise">
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <h1 className="font-semibold text-2xl tracking-tight">{t('rooms.passwordTitle')}</h1>
          <p className="text-muted">{t('rooms.passwordSubtitle', { id: room })}</p>
        </div>
        <div className="space-y-2">
          <label htmlFor="roomPassword" className="font-medium text-muted text-sm">
            {t('rooms.password')}
          </label>
          <Input
            id="roomPassword"
            type="password"
            autoFocus
            required
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
        </div>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="ghost"
            className="flex-1"
            onClick={() => navigate(MAIN_ROOM)}
          >
            {t('rooms.backToMain')}
          </Button>
          <Button type="submit" className="flex-1" disabled={busy || password.length === 0}>
            {t('rooms.enter')}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
