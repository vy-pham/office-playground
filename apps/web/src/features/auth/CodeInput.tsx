import { LOGIN_CODE_LENGTH } from '@playground/shared';
import { type ClipboardEvent, type KeyboardEvent, useEffect, useRef } from 'react';
import { cn } from '../../components/ui';
import { useT } from '../../i18n';

/**
 * One box per digit. Typing moves forward, Backspace moves back, and pasting (or the
 * phone's one-time-code autofill) fills every box at once.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete: (code: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const t = useT();
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: LOGIN_CODE_LENGTH }, (_, i) => value[i] ?? '');

  const focus = (i: number) =>
    refs.current[Math.max(0, Math.min(i, LOGIN_CODE_LENGTH - 1))]?.focus();

  // Boxes lose focus while disabled (code being checked). When they come back empty
  // (wrong code), put the cursor in the first box so the user can just type again.
  const wasDisabled = useRef(disabled);
  useEffect(() => {
    if (wasDisabled.current && !disabled && value === '') refs.current[0]?.focus();
    wasDisabled.current = disabled;
  }, [disabled, value]);

  const setFrom = (index: number, incoming: string) => {
    const clean = incoming.replace(/\D/g, '');
    if (!clean) return;
    const next = (value.slice(0, index) + clean).slice(0, LOGIN_CODE_LENGTH);
    onChange(next);
    focus(next.length);
    if (next.length === LOGIN_CODE_LENGTH) onComplete(next);
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[i]) onChange(value.slice(0, i));
      else if (i > 0) {
        onChange(value.slice(0, i - 1));
        focus(i - 1);
      }
    } else if (e.key === 'ArrowLeft') focus(i - 1);
    else if (e.key === 'ArrowRight') focus(i + 1);
  };

  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    setFrom(i, e.clipboardData.getData('text'));
  };

  return (
    <fieldset className="flex justify-between gap-2">
      <legend className="sr-only">{t('code.label')}</legend>
      {digits.map((digit, i) => (
        <input
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length list of positions
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={digit}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          // biome-ignore lint/a11y/noAutofocus: the code step exists only to type this code
          autoFocus={i === 0}
          maxLength={i === 0 ? LOGIN_CODE_LENGTH : 1}
          aria-label={t('code.digit', { n: i + 1 })}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setFrom(Math.min(i, value.length), e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={(e) => onPaste(i, e)}
          className={cn(
            'h-14 w-full min-w-0 rounded-2xl border bg-ink-3 text-center font-semibold text-2xl text-cream',
            'focus:border-cream/70 focus:outline-none disabled:opacity-50',
            invalid ? 'border-[#f2a593]/70' : 'border-white/10',
          )}
        />
      ))}
    </fieldset>
  );
}
