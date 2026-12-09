import { FORTUNES, NOTE_COLORS, NOTE_MAX, type NoteView } from '@playground/shared';
import { type ReactNode, useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { errorText, useLocale, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { api } from '../../stores/session';
import { closeDesk } from './desks';
import { closeFishing, toggleFishing } from './fishingUi';
import { fortuneLevelName } from './fishNames';
import { localTimeZone, usePresence } from './presence';
import { WORLD } from './props/palette';
import { playSound } from './sound';
import { restartTour } from './Tour';
import {
  closeGame,
  closeUtil,
  loadNotes,
  toggleMap,
  toggleUtil,
  typing,
  useNotes,
  useUtilUi,
} from './utilUi';

/** Keeps the room's notice board loaded, and fetches it again whenever it changes. */
export function useNotesSync(room: string) {
  const version = usePresence((s) => s.notesVersion);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the board changes
  useEffect(() => {
    void loadNotes(room);
  }, [room, version]);
}

/** M map, B bag, N notes, T time, ? shortcuts, Esc closes. Quiet while typing. */
export function useUtilHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e)) return;
      if (e.key === '?') toggleUtil('help');
      else if (e.code === 'KeyM') toggleMap();
      else if (e.code === 'KeyB') toggleFishing('bag');
      else if (e.code === 'KeyN') toggleUtil('notes');
      else if (e.code === 'KeyT') toggleUtil('clock');
      else if (e.key === 'Escape') {
        closeUtil();
        closeFishing();
        closeGame();
        closeDesk();
        useUtilUi.setState({ map: false });
        return;
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** The open utility panel, if any. */
export function UtilityPanel({ room, selfName }: { room: string; selfName: string }) {
  const panel = useUtilUi((s) => s.panel);
  if (panel === 'notes') return <NotesPanel room={room} />;
  if (panel === 'clock') return <ClockPanel selfName={selfName} />;
  if (panel === 'help') return <ShortcutsPanel />;
  return null;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const t = useT();
  return (
    <Glass className="pointer-events-auto max-h-[60vh] w-full animate-rise overflow-y-auto p-3 sm:w-[26rem]">
      <div className="mb-2 flex items-center gap-2 pl-2">
        <h2 className="font-semibold">{title}</h2>
        <button
          type="button"
          onClick={closeUtil}
          aria-label={t('util.close')}
          className="ml-auto flex size-9 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
        >
          ✕
        </button>
      </div>
      {children}
    </Glass>
  );
}

// ── Notice board ───────────────────────────────────────────────────────────────

const noteColor = (i: number) => WORLD.notes[i % WORLD.notes.length] as string;

function NotesPanel({ room }: { room: string }) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const notes = useNotes((s) => s.notes);
  const loadError = useNotes((s) => s.error);
  const [text, setText] = useState('');
  const [color, setColor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pin = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.request<{ notes: NoteView[] }>(`/rooms/${room}/notes`, 'POST', {
        text,
        color,
      });
      useNotes.setState({ notes: res.notes });
      setText('');
      playSound('pin');
    } catch (err) {
      setError(errorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api.request(`/notes/${id}`, 'DELETE');
      useNotes.setState((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
    } catch (err) {
      setError(errorText(t, err));
    }
  };

  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <Panel title={`📌 ${t('notes.title')}`}>
      <form
        className="mb-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void pin();
        }}
      >
        <textarea
          value={text}
          maxLength={NOTE_MAX}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void pin();
            }
            if (e.key === 'Escape') closeUtil();
          }}
          placeholder={t('notes.placeholder')}
          className="w-full resize-none rounded-2xl border border-ink/10 px-3 py-2 text-sm outline-none focus:border-ink/30"
          style={{ background: noteColor(color) }}
        />
        <div className="flex items-center gap-1.5">
          {Array.from({ length: NOTE_COLORS }, (_, i) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed palette
              key={i}
              type="button"
              aria-label={t('notes.color', { n: i + 1 })}
              aria-pressed={color === i}
              onClick={() => setColor(i)}
              className={`size-6 rounded-full border-2 transition ${
                color === i ? 'border-ink' : 'border-transparent'
              }`}
              style={{ background: noteColor(i) }}
            />
          ))}
          <span className="ml-2 text-muted-dark text-xs">
            {t('notes.left', { n: NOTE_MAX - text.length })}
          </span>
          <button
            type="submit"
            disabled={!text.trim() || busy}
            className="ml-auto h-9 rounded-full bg-ink px-4 font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-30"
          >
            {t('notes.pin')}
          </button>
        </div>
        {error && <p className="px-1 text-lantern text-sm">{error}</p>}
      </form>
      {loadError ? <p className="px-1 text-lantern text-sm">{errorText(t, loadError)}</p> : null}
      {notes.length === 0 && !loadError && (
        <p className="rounded-2xl bg-ink/5 px-3 py-4 text-center text-muted-dark text-sm">
          {t('notes.empty')}
        </p>
      )}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {notes.map((n, i) => (
          <li
            key={n.id}
            className="relative rounded-xl px-3 pt-2.5 pb-2 shadow-sm"
            style={{
              background: noteColor(n.color),
              transform: `rotate(${((i % 3) - 1) * 0.8}deg)`,
            }}
          >
            <p className="whitespace-pre-wrap break-words text-ink text-sm">{n.text}</p>
            <p className="mt-1.5 flex items-center gap-1 text-ink/60 text-xs">
              <span className="truncate font-semibold">{n.authorName}</span>· {when(n.createdAt)}
              {n.mine && (
                <button
                  type="button"
                  onClick={() => void remove(n.id)}
                  className="ml-auto rounded-full px-2 py-0.5 font-semibold hover:bg-ink/10"
                >
                  {t('notes.remove')}
                </button>
              )}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ── Everyone's local time ──────────────────────────────────────────────────────

/** Minutes ahead of UTC in `tz` at `at`. */
function offsetMinutes(tz: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    return Math.round((local - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
  } catch {
    return null;
  }
}

const hours = (min: number) => {
  const h = Math.floor(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

function ClockPanel({ selfName }: { selfName: string }) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const players = usePresence((s) => s.players);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  const mine = localTimeZone() ?? 'UTC';
  const myOffset = offsetMinutes(mine, now) ?? 0;
  const people = [
    { id: 'self', name: selfName, tz: mine, self: true },
    ...Object.values(players).map((p) => ({ id: p.id, name: p.name, tz: p.tz, self: false })),
  ]
    .map((p) => ({ ...p, offset: p.tz ? offsetMinutes(p.tz, now) : null }))
    .sort((a, b) => (a.offset ?? 9999) - (b.offset ?? 9999) || a.name.localeCompare(b.name));

  return (
    <Panel title={`🕰️ ${t('clock.title')}`}>
      <ul className="space-y-1">
        {people.map((p) => {
          const time =
            p.tz && p.offset !== null
              ? now.toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-GB', {
                  timeZone: p.tz,
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '—';
          const hour =
            p.offset !== null
              ? (now.getUTCHours() + (now.getUTCMinutes() + p.offset) / 60 + 48) % 24
              : 12;
          const diff = p.offset === null ? null : p.offset - myOffset;
          return (
            <li
              key={p.id}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-sm ${
                p.self ? 'bg-ink text-cream' : 'bg-ink/5'
              }`}
            >
              <span className="text-base" aria-hidden>
                {hour >= 6 && hour < 18 ? '☀️' : '🌙'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {p.name}{' '}
                  {p.self && <span className="font-normal opacity-70">{t('clock.you')}</span>}
                </p>
                <p className="truncate text-xs opacity-70">
                  {p.tz ? p.tz.replace(/_/g, ' ') : t('clock.unknown')}
                  {diff !== null && !p.self && (
                    <>
                      {' · '}
                      {diff === 0
                        ? t('clock.same')
                        : t(diff > 0 ? 'clock.ahead' : 'clock.behind', { h: hours(diff) })}
                    </>
                  )}
                </p>
              </div>
              <span className="font-semibold text-lg tabular-nums">{time}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ── Shortcuts ──────────────────────────────────────────────────────────────────

const SHORTCUTS: Array<[keys: string[], label: MessageKey]> = [
  [['W', 'A', 'S', 'D'], 'help.move'],
  [['Shift'], 'help.run'],
  [['Q', 'E'], 'help.turn'],
  [['help.clickKey'], 'help.click'],
  [['F', '1', '2', '3'], 'help.act'],
  [['Enter'], 'help.chat'],
  [['M'], 'help.map'],
  [['B'], 'help.bag'],
  [['N'], 'help.notes'],
  [['T'], 'help.clock'],
  [['V'], 'help.voice'],
  [['R', '1–6'], 'help.react'],
  [['?'], 'help.help'],
  [['Esc'], 'help.close'],
];

function ShortcutsPanel() {
  const t = useT();
  return (
    <Panel title={`⌨️ ${t('help.title')}`}>
      <ul className="space-y-1.5 px-1">
        {SHORTCUTS.map(([keys, label]) => (
          <li key={label} className="flex items-center justify-between gap-2 text-sm">
            <span>{t(label)}</span>
            <span className="flex gap-1">
              {keys.map((k) => (
                <kbd
                  key={k}
                  className="min-w-7 rounded-lg border border-ink/15 bg-white/70 px-1.5 py-0.5 text-center font-mono font-semibold text-xs shadow-[0_1px_0_rgba(0,0,0,0.12)]"
                >
                  {k.startsWith('help.') ? t(k as MessageKey) : k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          closeUtil();
          restartTour();
        }}
        className="mt-3 h-9 w-full rounded-full border border-ink/15 font-semibold text-sm hover:bg-ink/5"
      >
        {t('tour.again')}
      </button>
    </Panel>
  );
}

// ── Fortune ────────────────────────────────────────────────────────────────────

const levelClass = { great: 'text-lantern', good: 'text-moss', fair: 'text-muted-dark' } as const;

/** The stick you drew: shown until closed (or for a while). */
export function FortuneCard() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const fortune = usePresence((s) => s.fortune);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!fortune) return;
    // Let the sticks rattle first.
    const show = setTimeout(() => setShown(fortune.n), 1400);
    const hide = setTimeout(() => setShown(null), 16_000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [fortune]);
  if (!fortune || shown !== fortune.n) return null;
  const f = FORTUNES[fortune.index];
  if (!f) return null;
  return (
    <Glass
      key={fortune.n}
      className="pointer-events-auto relative flex w-full max-w-sm animate-rise gap-4 p-4"
      role="status"
    >
      <div
        aria-hidden
        className="flex w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-[#c8a165] py-2 font-semibold text-[#7a2418] text-sm"
        style={{ writingMode: 'vertical-rl' }}
      >
        {t('fortune.number', { n: fortune.index + 1 })}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-muted-dark text-xs">{t('fortune.title')}</p>
        <p className={`font-semibold text-lg ${levelClass[f.level]}`}>
          {fortuneLevelName(f.level, locale)}
        </p>
        <p className="mt-1 text-sm leading-relaxed">{f[locale]}</p>
        <p className="mt-2 text-muted-dark text-xs">
          {fortune.again ? t('fortune.again') : t('fortune.footer')}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setShown(null)}
        aria-label={t('util.close')}
        className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
      >
        ✕
      </button>
    </Glass>
  );
}
