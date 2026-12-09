import { DESK_DECOR, DESK_DECOR_MAX, type DeskDecor } from '@playground/shared';
import { Glass } from '../../components/ui';
import { errorText, useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { useSession } from '../../stores/session';
import { claimDesk, closeDesk, releaseDesk, setDeskDecor, useDesks } from './desks';

export const DECOR_EMOJI: Record<DeskDecor, string> = {
  plant: '🪴',
  cactus: '🌵',
  mug: '☕',
  frame: '🖼️',
  lamp: '💡',
  books: '📚',
  duck: '🦆',
  globe: '🌍',
};

/** The desk you sit at: take it, put things on it, or give it up. */
export function DeskPanel({ room }: { room: string }) {
  const t = useT();
  const id = useDesks((s) => s.open);
  const desk = useDesks((s) => (s.open ? s.desks[s.open] : undefined));
  const hasOther = useDesks((s) => {
    const me = useSession.getState().user?.id;
    return Object.values(s.desks).some((d) => d.ownerId === me && d.id !== s.open);
  });
  const busy = useDesks((s) => s.busy);
  const error = useDesks((s) => s.error);
  const me = useSession((s) => s.user?.id);
  if (!id) return null;
  const number = Number(id.slice(5)) + 1;
  const mine = !!desk && desk.ownerId === me;

  const toggle = (item: DeskDecor) => {
    if (!desk) return;
    const has = desk.decor.includes(item);
    if (!has && desk.decor.length >= DESK_DECOR_MAX) return;
    void setDeskDecor(room, id, has ? desk.decor.filter((d) => d !== item) : [...desk.decor, item]);
  };

  return (
    <Glass
      className="pointer-events-auto w-full animate-rise p-3 sm:w-[26rem]"
      data-testid="desk-panel"
    >
      <div className="mb-2 flex items-center gap-2 pl-2">
        <h2 className="font-semibold">🖥️ {t('desk.title', { n: number })}</h2>
        <button
          type="button"
          onClick={closeDesk}
          aria-label={t('util.close')}
          className="ml-auto flex size-9 items-center justify-center rounded-full text-muted-dark hover:bg-ink/5"
        >
          ✕
        </button>
      </div>
      <div className="space-y-3 px-2 pb-1">
        {!desk && (
          <>
            <p className="text-muted-dark text-sm">{t(hasOther ? 'desk.freeMove' : 'desk.free')}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void claimDesk(room, id)}
              className="h-10 w-full rounded-full bg-ink font-semibold text-cream text-sm transition hover:bg-ink-2 disabled:opacity-40"
            >
              {t(hasOther ? 'desk.move' : 'desk.claim')}
            </button>
          </>
        )}
        {desk && !mine && (
          <p className="text-muted-dark text-sm">{t('desk.owned', { name: desk.ownerName })}</p>
        )}
        {mine && desk && (
          <>
            <p className="text-sm">{t('desk.yours')}</p>
            <div>
              <p className="mb-1.5 text-muted-dark text-xs">
                {t('desk.decor', { n: desk.decor.length, max: DESK_DECOR_MAX })}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {DESK_DECOR.map((item) => {
                  const on = desk.decor.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={on}
                      disabled={busy || (!on && desk.decor.length >= DESK_DECOR_MAX)}
                      onClick={() => toggle(item)}
                      className={`flex flex-col items-center gap-0.5 rounded-xl border py-2 text-xs transition disabled:opacity-40 ${
                        on
                          ? 'border-ink bg-ink text-cream'
                          : 'border-ink/10 bg-paper/60 hover:bg-paper'
                      }`}
                    >
                      <span className="text-xl">{DECOR_EMOJI[item]}</span>
                      {t(`desk.item.${item}` as MessageKey)}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void releaseDesk(room, id)}
              className="h-9 w-full rounded-full text-muted-dark text-sm transition hover:bg-ink/5 disabled:opacity-40"
            >
              {t('desk.release')}
            </button>
          </>
        )}
        {!!error && <p className="text-red-700 text-sm">{errorText(t, error)}</p>}
      </div>
    </Glass>
  );
}
