import type { AreaId } from '@playground/shared';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { usePresence } from './presence';

/**
 * Going through a gate: the screen fades out while the next area loads, then back in with
 * the name of the place for a moment.
 */
export function AreaFade() {
  const t = useT();
  const travelling = usePresence((s) => s.travelling);
  const area = usePresence((s) => s.area);
  const [title, setTitle] = useState<AreaId | null>(null);
  const first = useRef(true);

  useEffect(() => {
    // Not on the first arrival (the page just loaded), only when the area changes.
    if (first.current) {
      first.current = false;
      return;
    }
    setTitle(area);
    const timer = setTimeout(() => setTitle(null), 2200);
    return () => clearTimeout(timer);
  }, [area]);

  const shown = travelling ?? title;
  return (
    <>
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-0 bg-[#1f2a22] transition-opacity ${
          travelling ? 'opacity-100 duration-300' : 'opacity-0 duration-700'
        }`}
      />
      <div
        role="status"
        className={`pointer-events-none fixed inset-x-0 top-[38%] text-center transition-opacity duration-500 ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {shown && (
          <div
            className={`inline-block rounded-2xl px-7 py-3 text-cream ${travelling ? '' : 'bg-ink/55'}`}
          >
            <p className="text-cream/75 text-sm">
              {t(travelling ? 'area.goingTo' : 'area.welcome')}
            </p>
            <p className="font-semibold text-3xl">{t(`area.${shown}` as MessageKey)}</p>
          </div>
        )}
      </div>
    </>
  );
}
