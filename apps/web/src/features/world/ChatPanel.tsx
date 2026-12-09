import { CHAT_MAX_LENGTH } from '@playground/shared';
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Glass } from '../../components/ui';
import { useLocale, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import {
  say,
  setChatChannel,
  setChatOpen,
  setShowRoomChat,
  usePresence,
  visibleChat,
} from './presence';

/**
 * Chat: this area's lines, plus room-wide ones unless switched off. A select picks where
 * the next line goes. Enter opens it and focuses the box; Enter sends; Esc goes back to walking. */
export function ChatPanel() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const all = usePresence((s) => s.chat);
  const showRoomChat = usePresence((s) => s.showRoomChat);
  const chat = useMemo(() => visibleChat({ chat: all, showRoomChat }), [all, showRoomChat]);
  const channel = usePresence((s) => (s.showRoomChat ? s.chatChannel : 'area'));
  const area = usePresence((s) => s.area);
  const areaName = (a: string) => t(`area.${a}` as MessageKey);
  const selfId = usePresence((s) => s.selfId);
  const online = usePresence((s) => s.status === 'online');
  const slowDown = usePresence((s) => s.slowDown);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when messages arrive
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (say(text)) {
      setText('');
      // Back to walking; Enter again to type the next line.
      inputRef.current?.blur();
    }
  };

  const time = (at: number) =>
    new Date(at).toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <Glass className="pointer-events-auto flex max-h-[45vh] w-full animate-rise flex-col overflow-hidden sm:w-96">
      <div className="flex items-center gap-2 px-4 pt-3 pb-1">
        <h2 className="truncate font-semibold text-sm">
          {t('chat.title')} · {areaName(area)}
        </h2>
        <label className="ml-auto flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-muted-dark text-xs">
          <input
            type="checkbox"
            checked={showRoomChat}
            onChange={(e) => setShowRoomChat(e.target.checked)}
            className="accent-moss"
          />
          {t('chat.showRoom')}
        </label>
        <button
          type="button"
          className="rounded-full px-2 text-muted-dark text-sm hover:bg-ink/5 hover:text-ink"
          onClick={() => setChatOpen(false)}
        >
          {t('chat.close')}
        </button>
      </div>
      <ol ref={listRef} className="min-h-16 flex-1 space-y-1.5 overflow-y-auto px-4 py-2 text-sm">
        {chat.length === 0 && <li className="text-muted-dark">{t('chat.empty')}</li>}
        {chat.map((m) => (
          <li key={m.id} className="break-words leading-snug">
            <span className="mr-1.5 text-muted-dark text-xs tabular-nums">{time(m.at)}</span>
            {m.channel === 'room' && (
              <span className="mr-1.5 rounded-full bg-lantern/20 px-1.5 py-px font-semibold text-[10px] text-ink/70">
                {t('chat.roomTag')}
                {m.area !== area && ` · ${areaName(m.area)}`}
              </span>
            )}
            <span className={m.from === selfId ? 'font-semibold text-moss' : 'font-semibold'}>
              {m.name}
            </span>
            <span className="text-ink/90">: {m.text}</span>
          </li>
        ))}
      </ol>
      {slowDown && <p className="px-4 pb-1 text-lantern text-xs">{t('chat.slowDown')}</p>}
      <form onSubmit={submit} className="flex gap-2 border-ink/10 border-t p-2">
        {showRoomChat && (
          <select
            value={channel}
            onChange={(e) => setChatChannel(e.target.value === 'room' ? 'room' : 'area')}
            aria-label={t('chat.channel')}
            title={t('chat.channel')}
            className="h-10 w-28 shrink-0 rounded-full border border-ink/10 bg-white/70 px-3 text-ink text-sm focus:border-ink/30 focus:outline-none"
          >
            <option value="area">{t('chat.toArea', { area: areaName(area) })}</option>
            <option value="room">{t('chat.toRoom')}</option>
          </select>
        )}
        <input
          ref={inputRef}
          data-chat
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
          maxLength={CHAT_MAX_LENGTH}
          disabled={!online}
          placeholder={t(channel === 'room' ? 'chat.placeholderRoom' : 'chat.placeholder')}
          aria-label={t(channel === 'room' ? 'chat.placeholderRoom' : 'chat.placeholder')}
          className="h-10 min-w-0 flex-1 rounded-full border border-ink/10 bg-white/70 px-4 text-ink placeholder:text-muted-dark/70 focus:border-ink/30 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!online || !text.trim()}
          className="h-10 shrink-0 rounded-full bg-ink px-4 font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-40"
        >
          {t('chat.send')}
        </button>
      </form>
    </Glass>
  );
}

/** Enter (while not typing somewhere) opens the chat and puts the cursor in it. */
export function useChatHotkey() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
      e.preventDefault();
      setChatOpen(true);
      // Already open: just focus the box.
      requestAnimationFrame(() =>
        document.querySelector<HTMLInputElement>('input[data-chat]')?.focus(),
      );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
