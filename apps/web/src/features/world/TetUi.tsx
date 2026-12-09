import { CHU, fireworksAt } from '@playground/shared';
import { useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { usePresence } from './presence';
import { worldNow } from './sky/worldTime';
import { tetNow, useTet } from './tet';

/** "Mùng 1 Tết Đinh Mùi" / "3 days to Tết" for the greeting, or null out of season. */
export function useTetLine(): string | null {
  const t = useT();
  const tet = useTet();
  if (!tet) return null;
  if (tet.day < -1) return t('tet.soon', { n: -tet.day, name: tet.name });
  if (tet.day === -1) return t('tet.eve');
  return t('tet.day', { n: tet.day + 1, name: tet.name });
}

/** At giao thừa: the last ten seconds counted down, then a new-year greeting over the show. */
export function TetBanner() {
  const t = useT();
  const [, setN] = useState(0);
  const tet = useTet();
  useEffect(() => {
    if (!tet || tet.day > 0) return;
    const id = setInterval(() => setN((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [tet]);
  const now = tetNow();
  if (!now) return null;
  const toMidnight = 86_400_000 - now.clock;
  if (now.day === -1 && toMidnight <= 10_000) {
    return (
      <Glass className="animate-rise px-8 py-4 text-center" role="status">
        <p className="text-muted-dark text-sm">{t('tet.countdown')}</p>
        <p className="font-semibold text-5xl text-[#c8282a] tabular-nums">
          {Math.ceil(toMidnight / 1000)}
        </p>
      </Glass>
    );
  }
  if (now.day === 0 && fireworksAt(worldNow()) === 'big') {
    return (
      <Glass className="animate-rise px-6 py-3 text-center" role="status" data-testid="tet-banner">
        <p className="font-semibold text-[#c8282a] text-xl">
          🎆 {t('tet.happy', { name: now.name, year: now.year })}
        </p>
      </Glass>
    );
  }
  return null;
}

/** The red envelope you just opened, or the word the calligrapher wrote for you. */
export function TetCard() {
  const t = useT();
  const card = usePresence((s) => s.tetCard);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!card) return;
    const show = setTimeout(() => setShown(card.n), 900);
    const hide = setTimeout(() => setShown(null), 15_000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [card]);
  if (!card || shown !== card.n) return null;
  return (
    <Glass
      key={card.n}
      className="pointer-events-auto relative flex w-full max-w-sm animate-rise items-center gap-4 p-4"
      role="status"
      data-testid="tet-card"
    >
      {card.kind === 'lixi' ? (
        <>
          <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded-lg bg-[#c8282a] font-semibold text-2xl text-[#f2c14e] shadow-inner">
            福
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-muted-dark text-xs">{t('tet.lixiTitle')}</p>
            <p className="font-semibold text-[#c8282a] text-2xl">+{card.points}</p>
            <p className="mt-1 text-sm">{t('tet.lixiBody')}</p>
          </div>
        </>
      ) : (
        <>
          <div className="flex min-h-24 w-16 shrink-0 items-center justify-center rounded-lg border-2 border-[#f2c14e] bg-[#c8282a] px-1 py-3 text-center font-semibold font-serif text-[#f2c14e] text-xl italic leading-tight">
            {CHU[card.index]}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-muted-dark text-xs">{t('tet.wordTitle')}</p>
            <p className="font-semibold text-lg">{CHU[card.index]}</p>
            <p className="mt-1 text-sm leading-relaxed">
              {t(`tet.word.${card.index}` as MessageKey)}
            </p>
            {card.again && <p className="mt-2 text-muted-dark text-xs">{t('tet.wordAgain')}</p>}
          </div>
        </>
      )}
      <button
        type="button"
        onClick={() => setShown(null)}
        aria-label={t('util.close')}
        className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
      >
        ✕
      </button>
    </Glass>
  );
}
