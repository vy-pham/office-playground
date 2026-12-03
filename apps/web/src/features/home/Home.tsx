import type { UserView } from '@playground/shared';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import { Glass } from '../../components/ui';
import { useLocale, useT } from '../../i18n';
import { APP_NAME } from '../../lib/config';
import { api } from '../../stores/session';

/** Placeholder until the 3D world lands: greeting card + top bar, laid out like the world HUD. */
export function Home({ user }: { user: UserView }) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12
      ? 'home.greeting.morning'
      : hour < 18
        ? 'home.greeting.afternoon'
        : 'home.greeting.evening';
  const date = now.toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="relative min-h-full p-4 sm:p-6">
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
        <Glass className="max-w-lg animate-rise px-6 py-5">
          <p className="flex items-center gap-2 font-medium text-muted-dark text-sm">
            <span className="inline-block size-2.5 rounded-full border-2 border-moss" />
            {APP_NAME}
          </p>
          <h1 className="mt-1 font-semibold text-2xl tracking-tight sm:text-3xl">
            {t(greeting, { name: user.displayName ?? '' })}
          </h1>
          <p className="mt-1 text-muted-dark capitalize">{date}</p>
          <p className="mt-3 text-ink/80 leading-relaxed">{t('home.soon')}</p>
        </Glass>

        <Glass className="flex items-center gap-2 self-end rounded-full p-1.5 sm:self-auto">
          <LanguageSwitch />
          <span className="mx-1 h-6 w-px bg-ink/10" />
          <span className="max-w-40 truncate px-2 font-medium text-sm" title={user.email}>
            {user.displayName}
          </span>
          <button
            type="button"
            className="h-9 shrink-0 whitespace-nowrap rounded-full px-4 font-semibold text-muted-dark text-sm transition hover:bg-ink/5 hover:text-ink"
            onClick={() => void api.signOut()}
          >
            {t('home.signOut')}
          </button>
        </Glass>
      </div>
    </div>
  );
}
