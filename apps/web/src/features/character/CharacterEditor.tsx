import {
  ACCESSORIES,
  BROWS,
  type Character,
  EYES,
  FACIAL_HAIR,
  HAIR_COLORS,
  HAIR_STYLES,
  MOUTHS,
  OUTFIT_COLORS,
  OUTFITS,
  randomCharacter,
  SKIN_TONES,
  type UserView,
} from '@playground/shared';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { Button, cn, FieldError } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { api, useSession } from '../../stores/session';
import { CharacterPreview } from './CharacterPreview';

type ChoiceField = 'eyes' | 'brows' | 'mouth' | 'facialHair' | 'hairStyle' | 'outfit' | 'accessory';
type ColourField = 'skin' | 'hairColor' | 'outfitColor';

/**
 * Full-screen character editor. `mode="create"` is the first-run step (no Cancel);
 * `mode="edit"` opens over the world and can be dismissed.
 */
export default function CharacterEditor({
  mode,
  initial,
  onClose,
}: {
  mode: 'create' | 'edit';
  initial: Character | null;
  onClose?: () => void;
}) {
  const t = useT();
  const setUser = useSession((s) => s.setUser);
  const titleId = useId();
  const [draft, setDraft] = useState<Character>(() => initial ?? randomCharacter());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof Character>(key: K, value: Character[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      setUser(await api.request<UserView>('/me/character', 'PUT', { character: draft }));
      onClose?.();
    } catch (err) {
      setError(errorText(t, err));
      setBusy(false);
    }
  };

  const choices = (field: ChoiceField, values: readonly string[]) => (
    <ChipGroup
      value={draft[field]}
      options={values.map((v) => ({ value: v, label: t(`opt.${field}.${v}` as MessageKey) }))}
      onChange={(v) => set(field, v as never)}
    />
  );

  const colours = (
    field: ColourField,
    palette: readonly string[],
    label: (i: number) => string,
  ) => (
    <SwatchGroup
      value={draft[field]}
      palette={palette}
      label={label}
      onChange={(i) => set(field, i)}
    />
  );

  return (
    <div className="safe-pad safe-pad-0 fixed inset-0 z-50 flex items-stretch justify-center bg-ink/45 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'flex h-full w-full max-w-6xl animate-rise flex-col gap-4 overflow-hidden bg-ink p-3 text-cream',
          'shadow-2xl shadow-ink/40 sm:h-[min(880px,100%)] sm:rounded-[32px] sm:border sm:border-white/5 sm:p-4',
          'lg:grid lg:grid-cols-[1.15fr_1fr]',
        )}
      >
        {/* Preview */}
        <div className="relative h-[38svh] min-h-60 shrink-0 overflow-hidden rounded-[24px] border border-white/5 bg-gradient-to-b from-[#28322b] to-[#1a211c] lg:h-auto">
          <div className="absolute inset-0">
            <CharacterPreview character={draft} />
          </div>
          <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center font-medium text-muted-dark text-sm">
            {t('character.dragToRotate')}
          </p>
        </div>

        {/* Options */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pt-2 sm:px-6 sm:pt-6">
            <header className="space-y-2 border-white/10 border-b pb-6">
              <h1 id={titleId} className="font-semibold text-3xl tracking-tight sm:text-4xl">
                {t(mode === 'create' ? 'character.titleCreate' : 'character.titleEdit')}
              </h1>
              <p className="text-muted sm:text-lg">{t('character.subtitle')}</p>
            </header>

            <Section title={t('character.skin')}>
              {colours('skin', SKIN_TONES, (i) => t('character.skinTone', { n: i + 1 }))}
            </Section>

            <Section title={t('character.face')}>
              <Field label={t('character.eyes')}>{choices('eyes', EYES)}</Field>
              <Field label={t('character.brows')}>{choices('brows', BROWS)}</Field>
              <Field label={t('character.mouth')}>{choices('mouth', MOUTHS)}</Field>
              <Field label={t('character.facialHair')}>{choices('facialHair', FACIAL_HAIR)}</Field>
            </Section>

            <Section title={t('character.hair')}>
              <Field label={t('character.style')}>{choices('hairStyle', HAIR_STYLES)}</Field>
              <Field label={t('character.colour')}>
                {colours('hairColor', HAIR_COLORS, (i) => t(`opt.hairColor.${i}` as MessageKey))}
              </Field>
            </Section>

            <Section title={t('character.outfit')}>
              <Field label={t('character.style')}>{choices('outfit', OUTFITS)}</Field>
              <Field label={t('character.colour')}>
                {colours('outfitColor', OUTFIT_COLORS, (i) =>
                  t(`opt.outfitColor.${i}` as MessageKey),
                )}
              </Field>
            </Section>

            <Section title={t('character.accessory')} last>
              {choices('accessory', ACCESSORIES)}
            </Section>
          </div>

          <footer className="space-y-3 border-white/10 border-t px-2 pt-4 pb-1 sm:px-6">
            <FieldError>{error}</FieldError>
            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={() => setDraft(randomCharacter())}>
                <ShuffleIcon />
                {t('character.randomise')}
              </Button>
              <div className="ml-auto flex items-center gap-2">
                {onClose && (
                  <Button variant="ghost" onClick={onClose} className="hidden sm:inline-flex">
                    {t('character.cancel')}
                  </Button>
                )}
                <Button onClick={() => void save()} disabled={busy}>
                  {busy ? t('common.working') : t('character.save')}
                </Button>
              </div>
            </div>
            {onClose && (
              <Button variant="link" onClick={onClose} className="w-full py-1 sm:hidden">
                {t('character.cancel')}
              </Button>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
  last,
}: {
  title: string;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <section className={cn('space-y-5 py-7', !last && 'border-white/10 border-b')}>
      <h2 className="font-semibold text-xl">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <p className="text-muted">{label}</p>
      {children}
    </div>
  );
}

function ChipGroup({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-12 rounded-full border px-5 font-medium transition',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream',
            value === o.value
              ? 'border-cream bg-cream text-ink'
              : 'border-white/15 text-cream hover:bg-white/5',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SwatchGroup({
  value,
  palette,
  label,
  onChange,
}: {
  value: number;
  palette: readonly string[];
  label: (index: number) => string;
  onChange: (index: number) => void;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      {palette.map((colour, i) => (
        <button
          key={colour}
          type="button"
          aria-pressed={value === i}
          aria-label={label(i)}
          title={label(i)}
          onClick={() => onChange(i)}
          className={cn(
            'size-10 rounded-full transition sm:size-11',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream',
            value === i ? 'ring-2 ring-cream ring-offset-4 ring-offset-ink' : 'hover:scale-105',
          )}
          style={{ backgroundColor: colour }}
        />
      ))}
    </div>
  );
}

function ShuffleIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 7h3.5a4 4 0 0 1 3.2 1.6l4.6 6.8a4 4 0 0 0 3.2 1.6H21" />
      <path d="M3 17h3.5a4 4 0 0 0 3.2-1.6l.8-1.2" />
      <path d="M13.5 9.8l.8-1.2A4 4 0 0 1 17.5 7H21" />
      <path d="M18 4l3 3-3 3" />
      <path d="M18 14l3 3-3 3" />
    </svg>
  );
}
