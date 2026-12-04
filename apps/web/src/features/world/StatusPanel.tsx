import {
  STATUS_DURATIONS,
  STATUS_KINDS,
  STATUS_NOTE_MAX,
  type StatusKind,
  type StatusView,
  type UserView,
} from '@playground/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { api, useSession } from '../../stores/session';

export const STATUS_EMOJI: Record<StatusKind | 'away', string> = {
  working: '💻',
  focus: '🎧',
  meeting: '📅',
  break: '☕',
  away: '💤',
};

/** Minutes left on a timed status (rounded up), or null. */
export function minutesLeft(s: StatusView, now = Date.now()): number | null {
  if (!s.until) return null;
  return Math.max(0, Math.ceil((new Date(s.until).getTime() - now) / 60_000));
}

/** Re-renders every 15 s so countdowns stay fresh. */
export function useTick(ms = 15_000) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export async function saveStatus(kind: StatusKind, note: string | null, minutes: number | null) {
  const user = await api.request<UserView>('/me/status', 'PUT', { kind, note, minutes });
  useSession.getState().setUser(user);
}

/** Pick what you are up to: a kind, an optional timer and an optional note. */
export function StatusPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const current = useSession((s) => s.user?.status);
  const [kind, setKind] = useState<StatusKind>(current?.kind ?? 'working');
  const [minutes, setMinutes] = useState<number | null>(kind === 'focus' ? 25 : null);
  const [note, setNote] = useState(current?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = (k: StatusKind) => {
    setKind(k);
    // Focus defaults to a pomodoro; the rest run until changed.
    setMinutes(k === 'focus' ? 25 : null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveStatus(kind, note.trim() || null, kind === 'working' ? null : minutes);
      onClose();
    } catch (err) {
      setError(errorText(t, err));
      setBusy(false);
    }
  };

  return (
    <Glass className="pointer-events-auto max-h-[60vh] w-full animate-rise overflow-y-auto p-3 sm:w-[22rem]">
      <form onSubmit={submit} className="space-y-3">
        <h2 className="px-1 font-semibold text-sm">{t('status.title')}</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {STATUS_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => pick(k)}
              className={`flex h-11 items-center gap-2 whitespace-nowrap rounded-2xl px-3 text-left font-semibold text-sm transition ${
                kind === k ? 'bg-ink text-cream' : 'bg-ink/5 hover:bg-ink/10'
              }`}
            >
              <span aria-hidden>{STATUS_EMOJI[k]}</span>
              {t(`status.${k}` as MessageKey)}
            </button>
          ))}
        </div>
        {kind !== 'working' && (
          <div className="flex flex-wrap gap-1.5">
            {[null, ...STATUS_DURATIONS].map((m) => (
              <button
                key={m ?? 'none'}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => setMinutes(m)}
                className={`h-8 rounded-full px-3 font-semibold text-xs transition ${
                  minutes === m ? 'bg-ink text-cream' : 'bg-ink/5 hover:bg-ink/10'
                }`}
              >
                {m === null ? t('status.noTimer') : t('status.minutes', { n: String(m) })}
              </button>
            ))}
          </div>
        )}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={STATUS_NOTE_MAX}
          placeholder={t('status.notePlaceholder')}
          aria-label={t('status.note')}
          className="h-10 w-full rounded-full border border-ink/10 bg-white/70 px-4 text-ink text-sm placeholder:text-muted-dark/70 focus:border-ink/30 focus:outline-none"
        />
        {error && <p className="px-1 text-lantern text-xs">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="h-10 w-full rounded-full bg-ink font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-40"
        >
          {t('status.save')}
        </button>
      </form>
    </Glass>
  );
}

/** "🎧 Focusing · 23 min left · End" while you are not simply working. */
export function StatusChip() {
  const t = useT();
  const status = useSession((s) => s.user?.status);
  useTick();
  if (!status || status.kind === 'working') return null;
  const left = minutesLeft(status);
  return (
    <Glass className="pointer-events-auto flex animate-rise items-center gap-2 py-1.5 pr-1.5 pl-4 text-sm">
      <span aria-hidden>{STATUS_EMOJI[status.kind]}</span>
      <span className="font-semibold">{t(`status.${status.kind}` as MessageKey)}</span>
      {status.note && <span className="max-w-40 truncate text-muted-dark">· {status.note}</span>}
      {left !== null && (
        <span className="text-muted-dark tabular-nums">
          · {t('status.left', { n: String(left) })}
        </span>
      )}
      <button
        type="button"
        onClick={() => void saveStatus('working', null, null)}
        className="h-8 rounded-full px-3 font-semibold text-muted-dark text-xs transition hover:bg-ink/5 hover:text-ink"
      >
        {t('status.end')}
      </button>
    </Glass>
  );
}
