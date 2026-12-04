import type { UserView } from '@playground/shared';
import { type FormEvent, useState } from 'react';
import { Button, FieldError, Input, Panel } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import { api, useSession } from '../../stores/session';
import { Header } from './SignIn';

/** First sign-in only: pick the name shown above your character. */
export function ChooseName() {
  const t = useT();
  const setUser = useSession((s) => s.setUser);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setUser(await api.request<UserView>('/me', 'PATCH', { displayName: trimmed }));
    } catch (err) {
      setError(errorText(t, err));
      setBusy(false);
    }
  };

  return (
    <Panel className="w-full max-w-md animate-rise">
      <form onSubmit={submit} className="space-y-6">
        <Header title={t('name.title')} subtitle={t('name.subtitle')} />
        <div className="space-y-2">
          <label htmlFor="displayName" className="font-medium text-muted text-sm">
            {t('name.label')}
          </label>
          <Input
            id="displayName"
            autoFocus
            required
            minLength={2}
            maxLength={32}
            autoComplete="nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('name.placeholder')}
          />
          <FieldError>{error}</FieldError>
        </div>
        <Button
          type="submit"
          className="w-full"
          disabled={busy || trimmed.length < 2 || /[<>]/.test(trimmed)}
        >
          {busy ? t('common.working') : t('name.save')}
        </Button>
      </form>
    </Panel>
  );
}
