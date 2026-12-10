import {
  ROOM_DESCRIPTION_MAX,
  ROOM_NAME_MAX,
  type RoomInviteResponse,
  type RoomMembersResponse,
  type RoomView,
  roomLabel,
} from '@playground/shared';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import { api } from '../../stores/session';
import { loadRoomInfo } from './roomInfo';
import { inviteLink } from './route';

const FIELD =
  'h-10 w-full min-w-0 rounded-full border border-ink/10 bg-white/70 px-4 text-ink text-sm placeholder:text-muted-dark/70 focus:border-ink/30 focus:outline-none';
const DARK =
  'h-10 shrink-0 rounded-full bg-ink px-4 font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-40';
const SMALL = 'h-8 shrink-0 rounded-full px-3 font-semibold text-xs transition disabled:opacity-40';

/**
 * The owner's tools for one room: its name and description, a new password, a fresh invite
 * link (old ones stop working), and who is in it: take someone out, keep them out, let
 * them back.
 */
export function RoomSettings({ room, onClose }: { room: RoomView; onClose: () => void }) {
  const t = useT();
  const path = `/rooms/${encodeURIComponent(room.id)}`;
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const report = (err: unknown) => {
    setDone(null);
    setError(errorText(t, err));
  };
  const ok = (message: string) => {
    setError(null);
    setDone(message);
  };

  return (
    <Glass
      className="pointer-events-auto flex max-h-[75vh] w-[min(26rem,calc(100vw-1.5rem))] animate-rise flex-col overflow-hidden short:max-h-[85vh]"
      role="dialog"
      aria-label={t('roomAdmin.title', { id: roomLabel(room) })}
      data-testid="room-settings"
    >
      <div className="flex items-center gap-2 px-4 pt-3 pb-1">
        <h2 className="min-w-0 flex-1 truncate font-semibold text-sm">
          {t('roomAdmin.title', { id: roomLabel(room) })}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="h-8 rounded-full px-3 text-muted-dark text-xs hover:bg-ink/5"
        >
          {t('util.close')}
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pt-2 text-sm">
        <NameForm
          room={room}
          path={path}
          onDone={() => ok(t('roomAdmin.saved'))}
          onError={report}
        />
        <PasswordForm
          path={path}
          onDone={() => ok(t('roomAdmin.passwordChanged'))}
          onError={report}
        />
        <InviteReset room={room} path={path} onError={report} />
        <Members path={path} onError={report} />
        {(error || done) && (
          <p className={`text-xs ${error ? 'text-lantern' : 'text-moss'}`} role="status">
            {error ?? done}
          </p>
        )}
      </div>
    </Glass>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">{title}</h3>
      {hint && <p className="text-muted-dark text-xs">{hint}</p>}
      {children}
    </section>
  );
}

function NameForm({
  room,
  path,
  onDone,
  onError,
}: {
  room: RoomView;
  path: string;
  onDone: () => void;
  onError: (err: unknown) => void;
}) {
  const t = useT();
  const [name, setName] = useState(room.name ?? '');
  const [description, setDescription] = useState(room.description ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.request(path, 'PATCH', { name, description });
      await loadRoomInfo(room.id);
      onDone();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={t('roomAdmin.nameTitle')}>
      <form onSubmit={submit} className="space-y-2">
        <input
          className={FIELD}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('roomAdmin.namePlaceholder', { id: room.id })}
          aria-label={t('roomAdmin.name')}
          maxLength={ROOM_NAME_MAX}
        />
        <div className="flex gap-2">
          <input
            className={FIELD}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('roomAdmin.descriptionPlaceholder')}
            aria-label={t('roomAdmin.description')}
            maxLength={ROOM_DESCRIPTION_MAX}
          />
          <button type="submit" className={DARK} disabled={busy}>
            {t('roomAdmin.save')}
          </button>
        </div>
      </form>
    </Section>
  );
}

function PasswordForm({
  path,
  onDone,
  onError,
}: {
  path: string;
  onDone: () => void;
  onError: (err: unknown) => void;
}) {
  const t = useT();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.request(`${path}/password`, 'PUT', { password });
      setPassword('');
      onDone();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={t('roomAdmin.passwordTitle')} hint={t('roomAdmin.passwordHint')}>
      <form onSubmit={submit} className="flex gap-2">
        <input
          className={FIELD}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('roomAdmin.newPassword')}
          aria-label={t('roomAdmin.newPassword')}
          maxLength={64}
          autoComplete="new-password"
        />
        <button type="submit" className={DARK} disabled={busy || password.length < 4}>
          {t('roomAdmin.change')}
        </button>
      </form>
    </Section>
  );
}

function InviteReset({
  room,
  path,
  onError,
}: {
  room: RoomView;
  path: string;
  onError: (err: unknown) => void;
}) {
  const t = useT();
  const [link, setLink] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const reset = async () => {
    setConfirming(false);
    try {
      const res = await api.request<RoomInviteResponse>(`${path}/invite`, 'POST');
      setLink(inviteLink(room.id, res.invite));
    } catch (err) {
      onError(err);
    }
  };
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The field is selectable: copy by hand.
    }
  };
  return (
    <Section title={t('roomAdmin.inviteTitle')} hint={t('roomAdmin.inviteHint')}>
      {link ? (
        <div className="flex gap-2">
          <input
            className={FIELD}
            readOnly
            value={link}
            aria-label={t('roomAdmin.newLink')}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className={DARK} onClick={copy}>
            {copied ? t('rooms.copied') : t('rooms.copy')}
          </button>
        </div>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs">{t('roomAdmin.inviteConfirm')}</span>
          <button type="button" className={`${SMALL} bg-lantern text-cream`} onClick={reset}>
            {t('roomAdmin.inviteYes')}
          </button>
          <button
            type="button"
            className={`${SMALL} text-muted-dark hover:bg-ink/5`}
            onClick={() => setConfirming(false)}
          >
            {t('roomAdmin.cancel')}
          </button>
        </div>
      ) : (
        <button type="button" className={DARK} onClick={() => setConfirming(true)}>
          {t('roomAdmin.inviteReset')}
        </button>
      )}
    </Section>
  );
}

function Members({ path, onError }: { path: string; onError: (err: unknown) => void }) {
  const t = useT();
  const [data, setData] = useState<RoomMembersResponse | null>(null);
  /** `${action}:${userId}` waiting for a second click. */
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = () =>
    api.request<RoomMembersResponse>(`${path}/members`).then(setData).catch(onError);

  // biome-ignore lint/correctness/useExhaustiveDependencies: load once per room
  useEffect(() => {
    void load();
  }, [path]);

  const act = async (method: 'DELETE' | 'PUT', url: string) => {
    setConfirming(null);
    try {
      await api.request(url, method);
      await load();
    } catch (err) {
      onError(err);
    }
  };

  const ask = (key: string, label: string, run: () => void, danger = false) =>
    confirming === key ? (
      <button type="button" className={`${SMALL} bg-lantern text-cream`} onClick={run}>
        {t('roomAdmin.sure')}
      </button>
    ) : (
      <button
        type="button"
        className={`${SMALL} text-muted-dark hover:bg-ink/5 ${danger ? 'hover:text-lantern' : 'hover:text-ink'}`}
        onClick={() => setConfirming(key)}
      >
        {label}
      </button>
    );

  return (
    <Section title={t('roomAdmin.membersTitle', { n: String(data?.members.length ?? 0) })}>
      <ul className="space-y-1" data-testid="room-members">
        {data?.members.map((m) => (
          <li key={m.id} className="flex items-center gap-2 rounded-2xl px-2 py-1 hover:bg-ink/5">
            <span
              className={`size-2 shrink-0 rounded-full ${m.online ? 'bg-moss' : 'bg-ink/15'}`}
              title={m.online ? t('roomAdmin.online') : t('roomAdmin.offline')}
            />
            <span className="min-w-0 flex-1 truncate">
              {m.name || '—'}
              {m.owner && (
                <span className="ml-1 text-muted-dark text-xs">({t('roomAdmin.owner')})</span>
              )}
            </span>
            {!m.owner && (
              <>
                {ask(`out:${m.id}`, t('roomAdmin.remove'), () =>
                  act('DELETE', `${path}/members/${m.id}`),
                )}
                {ask(
                  `ban:${m.id}`,
                  t('roomAdmin.ban'),
                  () => act('PUT', `${path}/bans/${m.id}`),
                  true,
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-dark text-xs">{t('roomAdmin.removeHint')}</p>
      {data && data.banned.length > 0 && (
        <>
          <h4 className="pt-1 font-semibold text-xs">{t('roomAdmin.bannedTitle')}</h4>
          <ul className="space-y-1" data-testid="room-banned">
            {data.banned.map((b) => (
              <li key={b.id} className="flex items-center gap-2 rounded-2xl px-2 py-1">
                <span className="min-w-0 flex-1 truncate text-muted-dark">{b.name || '—'}</span>
                <button
                  type="button"
                  className={`${SMALL} text-muted-dark hover:bg-ink/5 hover:text-ink`}
                  onClick={() => act('DELETE', `${path}/bans/${b.id}`)}
                >
                  {t('roomAdmin.unban')}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}
