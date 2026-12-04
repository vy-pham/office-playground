import { Suspense, useEffect } from 'react';
import { Backdrop } from './components/Backdrop';
import { LanguageSwitch } from './components/LanguageSwitch';
import { Glass } from './components/ui';
import { ChooseName } from './features/auth/ChooseName';
import { SignIn } from './features/auth/SignIn';
import { CharacterEditor } from './features/character/lazy';
import { RoomGate } from './features/rooms/RoomGate';
import { useLocale, useT } from './i18n';
import { bootSession, useSession } from './stores/session';

/**
 * Signed out → sign in → pick a name → create a character → the courtyard (or the room in
 * the address bar; a shared link survives signing in because the address is kept).
 */
export function App() {
  const t = useT();
  const { status, user } = useSession();
  const locale = useLocale((s) => s.locale);

  useEffect(() => {
    void bootSession();
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  if (status === 'signedIn' && user?.displayName && user.character) {
    return (
      <>
        <Backdrop />
        <RoomGate user={user} loading={<Centered>{t('world.loading')}</Centered>} />
      </>
    );
  }

  if (status === 'signedIn' && user?.displayName) {
    return (
      <>
        <Backdrop />
        <Suspense fallback={<Centered>{t('character.loading')}</Centered>}>
          <CharacterEditor mode="create" initial={null} />
        </Suspense>
      </>
    );
  }

  return (
    <>
      <Backdrop />
      <div className="relative flex min-h-full flex-col p-4 sm:p-6">
        <Glass className="self-end rounded-full p-1.5">
          <LanguageSwitch />
        </Glass>
        <main className="flex flex-1 items-center justify-center py-8">
          {status === 'loading' ? (
            <p className="text-ink/70">{t('common.loading')}</p>
          ) : status === 'signedIn' ? (
            <ChooseName />
          ) : (
            <SignIn />
          )}
        </main>
      </div>
    </>
  );
}

function Centered({ children }: { children: string }) {
  return (
    <div className="relative flex min-h-full items-center justify-center text-ink/70">
      {children}
    </div>
  );
}
