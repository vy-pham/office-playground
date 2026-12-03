import type { AuthResponse, RequestCodeResponse } from '@playground/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { Button, FieldError, Input, Notice, Panel } from '../../components/ui';
import { errorText, useLocale, useT } from '../../i18n';
import { APP_NAME } from '../../lib/config';
import { api } from '../../stores/session';
import { CodeInput } from './CodeInput';

type Step = { name: 'email' } | { name: 'code'; email: string; resendAt: number };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignIn() {
  const [step, setStep] = useState<Step>({ name: 'email' });
  return (
    <Panel className="w-full max-w-md animate-rise" key={step.name}>
      {step.name === 'email' ? (
        <EmailStep
          onSent={(email, res) =>
            setStep({ name: 'code', email, resendAt: Date.now() + res.resendAfterSeconds * 1000 })
          }
        />
      ) : (
        <CodeStep
          email={step.email}
          resendAt={step.resendAt}
          onResent={(resendAt) => setStep({ ...step, resendAt })}
          onBack={() => setStep({ name: 'email' })}
        />
      )}
    </Panel>
  );
}

function EmailStep({ onSent }: { onSent: (email: string, res: RequestCodeResponse) => void }) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const normalized = email.trim().toLowerCase();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.publicRequest<RequestCodeResponse>('/auth/request-code', {
        email: normalized,
        locale,
      });
      onSent(normalized, res);
    } catch (err) {
      setError(errorText(t, err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <Header title={t('signIn.title')} subtitle={t('signIn.subtitle')} />
      <div className="space-y-2">
        <label htmlFor="email" className="font-medium text-muted text-sm">
          {t('signIn.email')}
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('signIn.emailPlaceholder')}
          aria-invalid={!!error || undefined}
        />
        <FieldError>{error}</FieldError>
      </div>
      <Button type="submit" className="w-full" disabled={busy || !EMAIL_RE.test(normalized)}>
        {busy ? t('common.working') : t('signIn.sendCode')}
      </Button>
    </form>
  );
}

function CodeStep({
  email,
  resendAt,
  onResent,
  onBack,
}: {
  email: string;
  resendAt: number;
  onResent: (resendAt: number) => void;
  onBack: () => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const secondsLeft = useCountdown(resendAt);

  const verify = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.signIn(
        await api.publicRequest<AuthResponse>('/auth/verify', { email, code: value }),
      );
    } catch (err) {
      setError(errorText(t, err));
      setCode('');
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.publicRequest<RequestCodeResponse>('/auth/request-code', {
        email,
        locale,
      });
      setCode('');
      setNotice(t('code.sent'));
      onResent(Date.now() + res.resendAfterSeconds * 1000);
    } catch (err) {
      setError(errorText(t, err));
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void verify(code);
      }}
      className="space-y-6"
    >
      <Header title={t('code.title')} subtitle={t('code.subtitle', { email })} />
      <div className="space-y-3">
        <CodeInput
          value={code}
          onChange={setCode}
          onComplete={verify}
          disabled={busy}
          invalid={!!error}
        />
        <FieldError>{error}</FieldError>
        <Notice>{notice}</Notice>
      </div>
      <Button type="submit" className="w-full" disabled={busy || code.length < 6}>
        {busy ? t('common.working') : t('code.verify')}
      </Button>
      <div className="flex items-center justify-between text-sm">
        <Button variant="link" onClick={onBack}>
          {t('code.changeEmail')}
        </Button>
        <Button variant="link" disabled={secondsLeft > 0} onClick={() => void resend()}>
          {secondsLeft > 0 ? t('code.resendIn', { s: secondsLeft }) : t('code.resend')}
        </Button>
      </div>
    </form>
  );
}

export function Header({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 font-medium text-muted text-sm">
        <span className="inline-block size-2.5 rounded-full border-2 border-sage-deep" />
        {APP_NAME}
      </p>
      <h1 className="font-semibold text-3xl tracking-tight">{title}</h1>
      <p className="text-muted leading-relaxed wrap-anywhere">{subtitle}</p>
    </div>
  );
}

function useCountdown(until: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [until]);
  return Math.max(0, Math.ceil((until - now) / 1000));
}
