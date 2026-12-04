import {
  type BagResponse,
  type CatchView,
  FISH_INFO,
  type FishKind,
  formatWeight,
  type LeaderboardResponse,
  nearWater,
} from '@playground/shared';
import { useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { errorText, useLocale, useT } from '../../i18n';
import { api } from '../../stores/session';
import { closeFishing, useFishingUi } from './fishingUi';
import { fishName, rarityName } from './fishNames';
import { player } from './input';
import { act, usePresence } from './presence';

/** A little fish in its species' colour. */
function FishIcon({ species, size = 28 }: { species: FishKind; size?: number }) {
  const color = FISH_INFO[species].color;
  return (
    <svg width={size} height={size * 0.6} viewBox="0 0 40 24" aria-hidden className="shrink-0">
      <ellipse cx="17" cy="12" rx="14" ry="8" fill={color} />
      <path d="M29 12 L39 4 L37 12 L39 20 Z" fill={color} />
      <circle cx="9" cy="10" r="1.8" fill="#1d1a17" />
    </svg>
  );
}

const rarityClass: Record<string, string> = {
  common: 'text-muted-dark',
  uncommon: 'text-moss',
  rare: 'text-lantern',
  legendary: 'text-ginkgo font-bold',
};

/** Your bag of fish and the anglers' board, in one panel with two tabs. */
export function FishingPanel() {
  const t = useT();
  const open = useFishingUi((s) => s.open);
  if (!open) return null;
  return (
    <Glass className="pointer-events-auto max-h-[60vh] w-full animate-rise overflow-y-auto p-3 sm:w-[24rem]">
      <div className="mb-2 flex items-center gap-1">
        {(['bag', 'board'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={open === tab}
            onClick={() => useFishingUi.setState({ open: tab })}
            className={`h-9 rounded-full px-4 font-semibold text-sm transition ${
              open === tab ? 'bg-ink text-cream' : 'hover:bg-ink/5'
            }`}
          >
            {t(tab === 'bag' ? 'fish.bag' : 'fish.board')}
          </button>
        ))}
        <button
          type="button"
          onClick={closeFishing}
          aria-label={t('fish.close')}
          className="ml-auto flex size-9 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
        >
          ✕
        </button>
      </div>
      {open === 'bag' ? <Bag /> : <Board />}
    </Glass>
  );
}

function useLoad<T>(path: string) {
  const t = useT();
  const version = usePresence((s) => s.bagVersion);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the bag changes
  useEffect(() => {
    let live = true;
    api
      .request<T>(path)
      .then((d) => live && setData(d))
      .catch((err) => live && setError(errorText(t, err)));
    return () => {
      live = false;
    };
  }, [path, version]);
  return { data, error };
}

/** Re-renders every second (to know whether you are by the water). */
function useSecond() {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
}

function Bag() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const { data, error } = useLoad<BagResponse>('/fishing/bag');
  useSecond();
  const byWater = nearWater(player);
  if (error) return <p className="px-1 text-lantern text-sm">{error}</p>;
  if (!data) return <p className="px-1 text-muted-dark text-sm">…</p>;
  return (
    <div className="space-y-2">
      <p className="px-1 text-muted-dark text-xs">
        {t('fish.bagCount', { n: data.fish.length, max: data.size })} ·{' '}
        {byWater ? t('fish.releaseHint') : t('fish.goToWater')}
      </p>
      {data.fish.length === 0 && (
        <p className="rounded-2xl bg-ink/5 px-3 py-4 text-center text-muted-dark text-sm">
          {t('fish.empty')}
        </p>
      )}
      <ul className="space-y-1">
        {data.fish.map((f) => (
          <FishRow key={f.id} fish={f} locale={locale}>
            <button
              type="button"
              disabled={!byWater}
              onClick={() => act(f.id, 'release')}
              className="h-8 shrink-0 rounded-full bg-ink px-3 font-semibold text-cream text-xs transition hover:bg-ink-2 disabled:opacity-30"
            >
              {t('act.release')}
            </button>
          </FishRow>
        ))}
      </ul>
    </div>
  );
}

function FishRow({
  fish,
  locale,
  children,
}: {
  fish: Pick<CatchView, 'species' | 'weightG'> & { caughtAt?: string };
  locale: 'vi' | 'en';
  children?: React.ReactNode;
}) {
  const rarity = FISH_INFO[fish.species].rarity;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-ink/5 px-3 py-2">
      <FishIcon species={fish.species} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-sm">{fishName(fish.species, locale)}</p>
        <p className={`text-xs ${rarityClass[rarity]}`}>{rarityName(rarity, locale)}</p>
      </div>
      <span className="font-semibold text-sm tabular-nums">
        {formatWeight(fish.weightG, locale)}
      </span>
      {children}
    </li>
  );
}

function Board() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const selfId = usePresence((s) => s.selfId);
  const { data, error } = useLoad<LeaderboardResponse>('/fishing/leaderboard');
  if (error) return <p className="px-1 text-lantern text-sm">{error}</p>;
  if (!data) return <p className="px-1 text-muted-dark text-sm">…</p>;
  const medal = (i: number) => ['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`;
  return (
    <div className="space-y-3">
      <section>
        <h3 className="px-1 pb-1 font-semibold text-sm">{t('fish.heaviest')}</h3>
        {data.heaviest.length === 0 && (
          <p className="px-1 text-muted-dark text-sm">{t('fish.noneYet')}</p>
        )}
        <ol className="space-y-1">
          {data.heaviest.map((h, i) => (
            <li
              key={h.userId}
              className={`flex items-center gap-2 rounded-2xl px-3 py-1.5 text-sm ${
                h.userId === selfId ? 'bg-ink text-cream' : 'bg-ink/5'
              }`}
            >
              <span className="w-6 text-center">{medal(i)}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{h.name}</span>
              <FishIcon species={h.species} size={22} />
              <span className="truncate text-xs opacity-80">{fishName(h.species, locale)}</span>
              <span className="font-semibold tabular-nums">{formatWeight(h.weightG, locale)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="px-1 pb-1 font-semibold text-sm">{t('fish.mostThisWeek')}</h3>
        {data.mostThisWeek.length === 0 && (
          <p className="px-1 text-muted-dark text-sm">{t('fish.noneYet')}</p>
        )}
        <ol className="space-y-1">
          {data.mostThisWeek.map((w, i) => (
            <li
              key={w.userId}
              className={`flex items-center gap-2 rounded-2xl px-3 py-1.5 text-sm ${
                w.userId === selfId ? 'bg-ink text-cream' : 'bg-ink/5'
              }`}
            >
              <span className="w-6 text-center">{medal(i)}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{w.name}</span>
              <span className="font-semibold tabular-nums">{t('fish.count', { n: w.count })}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** "Caught! Carp · 2.3 kg", for a few seconds after a catch. */
export function CatchCard() {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const caught = usePresence((s) => s.caught);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!caught) return;
    setShown(caught.n);
    const timer = setTimeout(() => setShown(null), 4500);
    return () => clearTimeout(timer);
  }, [caught]);
  if (!caught || shown !== caught.n) return null;
  const { fish } = caught;
  const rarity = FISH_INFO[fish.species].rarity;
  return (
    <Glass key={caught.n} className="flex animate-rise items-center gap-3 px-5 py-3" role="status">
      <FishIcon species={fish.species} size={44} />
      <div>
        <p className="font-semibold">{t('fish.caught')}</p>
        <p className="text-sm">
          {fishName(fish.species, locale)} · <b>{formatWeight(fish.weightG, locale)}</b> ·{' '}
          <span className={rarityClass[rarity]}>{rarityName(rarity, locale)}</span>
        </p>
      </div>
    </Glass>
  );
}
