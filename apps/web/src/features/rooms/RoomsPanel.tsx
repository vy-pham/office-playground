import {
  MAIN_ROOM,
  RoomIdSchema,
  type RoomInviteResponse,
  type RoomsResponse,
  type RoomView,
  roomLabel,
} from '@playground/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { create } from 'zustand';
import { Glass } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import { api } from '../../stores/session';
import { inviteLink, navigate, useRoute } from './route';

/** Which rooms popover is open over the world (and which room the settings are for). */
export const useRoomsUi = create<{
  open: 'rooms' | 'share' | 'settings' | null;
  target: RoomView | null;
}>(() => ({ open: null, target: null }));
export const toggleRoomsUi = (which: 'rooms' | 'share') =>
  useRoomsUi.setState((s) => ({ open: s.open === which ? null : which }));
/** The owner's tools for a room (toggles when it is already open for that room). */
export const toggleRoomSettings = (room: RoomView) =>
  useRoomsUi.setState((s) =>
    s.open === 'settings' && s.target?.id === room.id
      ? { open: null, target: null }
      : { open: 'settings', target: room },
  );

const FIELD =
  'h-10 w-full min-w-0 rounded-full border border-ink/10 bg-white/70 px-4 text-ink text-sm placeholder:text-muted-dark/70 focus:border-ink/30 focus:outline-none';
const DARK_BUTTON =
  'h-10 shrink-0 rounded-full bg-ink px-4 font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-40';

/** The rooms list (main courtyard first), entering one, creating one, deleting your own. */
export function RoomsPanel() {
  const t = useT();
  const current = useRoute((s) => s.room);
  const [data, setData] = useState<RoomsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api
      .request<RoomsResponse>('/rooms')
      .then(setData)
      .catch((err) => setError(errorText(t, err)));

  // biome-ignore lint/correctness/useExhaustiveDependencies: load once when opened
  useEffect(() => {
    void load();
  }, []);

  const go = (id: string) => {
    useRoomsUi.setState({ open: null });
    navigate(id);
  };

  return (
    <Glass className="pointer-events-auto flex max-h-[70vh] w-[min(24rem,calc(100vw-1.5rem))] animate-rise flex-col overflow-hidden">
      <h2 className="px-4 pt-3 pb-1 font-semibold text-sm">{t('rooms.title')}</h2>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2 text-sm">
        <RoomRow
          name={t('rooms.main')}
          detail={t('rooms.open')}
          online={data?.mainOnline}
          here={current === MAIN_ROOM}
          onEnter={() => go(MAIN_ROOM)}
        />
        {data?.rooms.map((r) => (
          <RoomRow
            key={r.id}
            name={roomLabel(r)}
            detail={[
              r.name ? r.id : null,
              r.owner ? t('rooms.yours') : t('rooms.by', { name: r.ownerName }),
            ]
              .filter(Boolean)
              .join(' · ')}
            description={r.description}
            onManage={r.owner ? () => toggleRoomSettings(r) : undefined}
            locked={!r.member}
            online={r.online}
            here={current === r.id}
            onEnter={() => go(r.id)}
            onDelete={r.owner ? () => remove(r) : undefined}
          />
        ))}
        {data && data.rooms.length === 0 && (
          <li className="px-2 py-1 text-muted-dark">{t('rooms.none')}</li>
        )}
      </ul>
      {error && <p className="px-4 pb-2 text-lantern text-xs">{error}</p>}
      <CreateRoom
        onCreated={(id) => {
          go(id);
          // Show the link to share right away.
          setTimeout(() => useRoomsUi.setState({ open: 'share' }), 0);
        }}
      />
    </Glass>
  );

  async function remove(room: RoomView) {
    try {
      await api.request(`/rooms/${encodeURIComponent(room.id)}`, 'DELETE');
      if (current === room.id) navigate(MAIN_ROOM);
      await load();
    } catch (err) {
      setError(errorText(t, err));
    }
  }
}

function RoomRow({
  name,
  detail,
  description,
  onManage,
  online,
  locked,
  here,
  onEnter,
  onDelete,
}: {
  name: string;
  detail: string;
  description?: string | null;
  onManage?: () => void;
  online?: number;
  locked?: boolean;
  here: boolean;
  onEnter: () => void;
  onDelete?: () => void;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex items-center gap-2 rounded-2xl px-2 py-1.5 hover:bg-ink/5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink/5">
        {locked ? <LockIcon /> : <DoorIcon />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-muted-dark text-xs">
          {detail}
          {online !== undefined && ` · ${t('rooms.online', { n: String(online) })}`}
        </span>
        {description && (
          <span className="block truncate text-muted-dark/80 text-xs italic">{description}</span>
        )}
      </span>
      {onManage && !confirming && (
        <button
          type="button"
          className="h-8 rounded-full px-3 font-semibold text-muted-dark text-xs hover:bg-ink/5 hover:text-ink"
          onClick={onManage}
        >
          {t('roomAdmin.manage')}
        </button>
      )}
      {onDelete &&
        (confirming ? (
          <button
            type="button"
            className="h-8 rounded-full bg-lantern px-3 font-semibold text-cream text-xs"
            onClick={onDelete}
          >
            {t('rooms.confirmDelete')}
          </button>
        ) : (
          <button
            type="button"
            className="h-8 rounded-full px-3 font-semibold text-muted-dark text-xs hover:bg-ink/5 hover:text-lantern"
            onClick={() => setConfirming(true)}
          >
            {t('rooms.delete')}
          </button>
        ))}
      {here ? (
        <span className="px-3 font-semibold text-moss text-xs">{t('rooms.here')}</span>
      ) : (
        <button type="button" className={`${DARK_BUTTON} h-8 px-3 text-xs`} onClick={onEnter}>
          {t('rooms.enter')}
        </button>
      )}
    </li>
  );
}

function CreateRoom({ onCreated }: { onCreated: (id: string) => void }) {
  const t = useT();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idOk = RoomIdSchema.safeParse(id).success;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.request<{ room: RoomView }>('/rooms', 'POST', { id, password });
      onCreated(res.room.id);
    } catch (err) {
      setError(errorText(t, err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 border-ink/10 border-t p-3">
      <p className="font-semibold text-sm">{t('rooms.create')}</p>
      <input
        className={FIELD}
        value={id}
        onChange={(e) => setId(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
        placeholder={t('rooms.idPlaceholder')}
        aria-label={t('rooms.id')}
        maxLength={32}
        autoComplete="off"
      />
      <div className="flex gap-2">
        <input
          className={FIELD}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('rooms.passwordPlaceholder')}
          aria-label={t('rooms.password')}
          maxLength={64}
          autoComplete="new-password"
        />
        <button
          type="submit"
          className={DARK_BUTTON}
          disabled={busy || !idOk || password.length < 4}
        >
          {t('rooms.createButton')}
        </button>
      </div>
      <p className={`text-xs ${error ? 'text-lantern' : 'text-muted-dark'}`}>
        {error ?? t('rooms.idHint')}
      </p>
    </form>
  );
}

/** The invite link for the room you are in, with a copy button. */
export function SharePanel({ room }: { room: string }) {
  const t = useT();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: fetch once per room
  useEffect(() => {
    api
      .request<RoomInviteResponse>(`/rooms/${encodeURIComponent(room)}/invite`)
      .then((r) => setLink(inviteLink(room, r.invite)))
      .catch((err) => setError(errorText(t, err)));
  }, [room]);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the field is selectable, so it can be copied by hand.
    }
  };

  return (
    <Glass className="pointer-events-auto w-[min(26rem,calc(100vw-1.5rem))] animate-rise space-y-2 p-4">
      <h2 className="font-semibold text-sm">{t('rooms.shareTitle', { id: room })}</h2>
      <p className="text-muted-dark text-xs">{t('rooms.shareHint')}</p>
      <div className="flex gap-2">
        <input
          className={FIELD}
          readOnly
          value={link ?? ''}
          aria-label={t('rooms.shareTitle', { id: room })}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button type="button" className={DARK_BUTTON} disabled={!link} onClick={copy}>
          {copied ? t('rooms.copied') : t('rooms.copy')}
        </button>
      </div>
      {error && <p className="text-lantern text-xs">{error}</p>}
    </Glass>
  );
}

function LockIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function DoorIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01" />
    </svg>
  );
}
