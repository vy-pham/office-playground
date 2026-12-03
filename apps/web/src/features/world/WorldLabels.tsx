import { COURTYARD_PROPS, GATE_INFO } from '@playground/shared';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { WorldLabel } from './labels';

const GATES = COURTYARD_PROPS.flatMap((p) => (p.kind === 'gate' && p.id !== 'main' ? [p] : []));

/** Gate signs and name tags, positioned by <LabelProjector> inside the canvas. */
export function WorldLabels({ selfName }: { selfName: string }) {
  const t = useT();
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {GATES.map((g) => (
        <WorldLabel key={g.id} id={`gate:${g.id}`} position={[g.x, 5.1, g.z]}>
          <div className="whitespace-nowrap rounded-2xl bg-paper/90 px-4 py-2 text-center text-ink shadow-lg shadow-ink/10">
            <p className="font-semibold">{t(`world.gate.${g.id}` as MessageKey)}</p>
            {!GATE_INFO[g.id].open && (
              <p className="text-muted-dark text-sm">{t('world.comingSoon')}</p>
            )}
          </div>
        </WorldLabel>
      ))}
      <WorldLabel id="self">
        <div className="mb-1 whitespace-nowrap rounded-full bg-ink px-3 py-1 font-semibold text-cream text-sm shadow">
          {selfName}
        </div>
      </WorldLabel>
    </div>
  );
}
