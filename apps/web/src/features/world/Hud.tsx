import type { UserView } from '@playground/shared';
import { useEffect, useState } from 'react';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import { Button, Glass } from '../../components/ui';
import { useLocale, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { APP_NAME } from '../../lib/config';
import { api } from '../../stores/session';
import { useWorldUi } from './input';
import { Joystick } from './Joystick';

const coarsePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Everything drawn over the 3D view. The layer ignores the pointer except on its panels. */
export function Hud({ user, onEditCharacter }: { user: UserView; onEditCharacter: () => void }) {
  const t = useT();
  const nearGate = useWorldUi((s) => s.nearGate);
  const [touch, setTouch] = useState(coarsePointer);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const onChange = () => setTouch(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-5">
      <div className="flex flex-col-reverse items-start gap-3 sm:flex-row sm:justify-between">
        <Greeting name={user.displayName ?? ''} />
        <Glass className="pointer-events-auto flex items-center gap-2 self-end rounded-full p-1.5 sm:self-auto">
          <LanguageSwitch />
          <span className="mx-1 h-6 w-px bg-ink/10" />
          <span
            className="max-w-28 truncate px-2 font-medium text-sm sm:max-w-40"
            title={user.email}
          >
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

      <div className="flex flex-col items-center gap-3">
        {nearGate && nearGate !== 'main' && (
          <Glass className="animate-rise px-5 py-3 text-center" role="status">
            {t('world.gatePrompt', { name: t(`world.gate.${nearGate}` as MessageKey) })}
          </Glass>
        )}
        <div className="flex w-full items-end justify-between gap-3">
          {touch ? <Joystick label={t('world.joystick')} /> : <span />}
          <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
            {!touch && (
              <Glass className="hidden px-4 py-2 text-muted-dark text-sm md:block">
                {t('world.hint')}
              </Glass>
            )}
            <Button variant="dark" className="pointer-events-auto" onClick={onEditCharacter}>
              {t('home.changeCharacter')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Greeting({ name }: { name: string }) {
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
    <Glass className="pointer-events-auto max-w-md animate-rise px-5 py-4">
      <p className="flex items-center gap-2 font-medium text-muted-dark text-sm">
        <span className="inline-block size-2.5 rounded-full border-2 border-moss" />
        {APP_NAME}
      </p>
      <h1 className="mt-1 font-semibold text-xl tracking-tight sm:text-2xl">
        {t(greeting, { name })}
      </h1>
      <p className="mt-0.5 text-muted-dark text-sm">
        <span className="capitalize">{date}</span> · {t('world.area.courtyard')}
      </p>
    </Glass>
  );
}
