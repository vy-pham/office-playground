import { ASK_TIMEOUT_MS } from '@playground/shared';
import { useEffect, useState } from 'react';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import { isBath, useAsks } from './asks';
import { answerAsk } from './presence';

/**
 * Hot tubs and beds: the requests to join us (yes / no), our own request while we wait,
 * and the answer we got.
 */
export function AskPanel() {
  const t = useT();
  const incoming = useAsks((s) => s.incoming);
  const waiting = useAsks((s) => s.waiting);
  const result = useAsks((s) => s.result);
  // Ticks once a second while we wait, so the countdown moves.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  const now = Date.now();

  if (incoming.length === 0 && !waiting && !result) return null;
  return (
    <div className="flex flex-col items-center gap-2" data-testid="asks">
      {incoming.map((a) => (
        <Glass
          key={a.from}
          className="pointer-events-auto flex animate-rise flex-wrap items-center justify-center gap-2 rounded-3xl p-1.5 pl-4"
          role="alertdialog"
          aria-label={t(isBath(a.seat) ? 'spa.askedBath' : 'spa.askedBed', { name: a.name })}
        >
          <span className="font-semibold text-sm">
            {t(isBath(a.seat) ? 'spa.askedBath' : 'spa.askedBed', { name: a.name })}
          </span>
          <button
            type="button"
            className="rounded-full bg-ink px-4 py-1.5 font-semibold text-paper text-sm"
            onClick={() => answerAsk(a.from, true)}
          >
            {t('spa.yes')}
          </button>
          <button
            type="button"
            className="rounded-full px-4 py-1.5 font-semibold text-sm hover:bg-ink/5"
            onClick={() => answerAsk(a.from, false)}
          >
            {t('spa.no')}
          </button>
        </Glass>
      ))}
      {waiting && (
        <Glass className="animate-rise px-5 py-2.5 text-sm" role="status">
          {t('spa.waiting', {
            name: waiting.name,
            s: String(Math.max(0, Math.ceil((waiting.since + ASK_TIMEOUT_MS - now) / 1000))),
          })}
        </Glass>
      )}
      {result && (
        <Glass key={result.n} className="animate-rise px-5 py-2.5 text-sm" role="status">
          {t(result.yes ? 'spa.letIn' : result.expired ? 'spa.noAnswer' : 'spa.saidNo', {
            name: result.name,
          })}
        </Glass>
      )}
    </div>
  );
}
