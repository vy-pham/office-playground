import type { Locale } from '@playground/shared';
import { create } from 'zustand';
import { ApiError } from '../lib/api';
import { errorKey, MESSAGES, type MessageKey } from './messages';

const KEY = 'playground.locale';

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'vi' || saved === 'en') return saved;
  } catch {
    // storage blocked
  }
  return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

export const useLocale = create<{ locale: Locale; setLocale: (l: Locale) => void }>((set) => ({
  locale: initialLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(KEY, locale);
    } catch {
      // storage blocked
    }
    document.documentElement.lang = locale;
    set({ locale });
  },
}));

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function useT(): Translate {
  const locale = useLocale((s) => s.locale);
  return (key, vars) =>
    MESSAGES[locale][key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? ''));
}

/** A user-facing message for anything thrown by the API client. */
export function errorText(t: Translate, err: unknown): string {
  if (!(err instanceof ApiError)) return t('error.INTERNAL');
  if (err.status === 0) return t('error.NETWORK');
  const details = err.body.details as Record<string, number> | undefined;
  if (err.code === 'CODE_INVALID' && typeof details?.attemptsLeft === 'number') {
    return t('error.CODE_INVALID_LEFT', { n: details.attemptsLeft });
  }
  if (err.code === 'RESEND_TOO_SOON') {
    return t('error.RESEND_TOO_SOON', { s: details?.retryAfterSeconds ?? 60 });
  }
  return t(errorKey(err.code));
}
