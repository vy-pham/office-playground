import type { Locale, UserView } from '@playground/shared';
import { useLocale } from '../i18n';
import { api, useSession } from '../stores/session';
import { cn } from './ui';

const OPTIONS: Locale[] = ['vi', 'en'];

export function LanguageSwitch({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();
  const signedIn = useSession((s) => s.status === 'signedIn');

  const choose = (next: Locale) => {
    setLocale(next);
    // Remember it on the account so emails and other devices use it too.
    if (signedIn) {
      void api
        .request<UserView>('/me', 'PATCH', { locale: next })
        .then((user) => useSession.getState().setUser(user))
        .catch(() => undefined);
    }
  };

  return (
    <fieldset className={cn('flex gap-1', className)}>
      <legend className="sr-only">Language</legend>
      {OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={locale === option}
          onClick={() => choose(option)}
          className={cn(
            'h-9 min-w-11 rounded-full px-3 font-semibold text-sm uppercase transition',
            locale === option ? 'bg-ink text-cream' : 'text-muted-dark hover:bg-ink/5',
          )}
        >
          {option}
        </button>
      ))}
    </fieldset>
  );
}
