import { COURTYARD_PROPS, GATE_INFO } from '@playground/shared';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { WorldLabel } from './labels';
import { type Bubble, usePresence } from './presence';

const GATES = COURTYARD_PROPS.flatMap((p) => (p.kind === 'gate' && p.id !== 'main' ? [p] : []));

/** Gate signs and name tags, positioned by <LabelProjector> inside the canvas. */
export function WorldLabels({ selfName }: { selfName: string }) {
  const t = useT();
  const players = usePresence((s) => s.players);
  const bubbles = usePresence((s) => s.bubbles);
  const selfId = usePresence((s) => s.selfId);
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
      {Object.values(players).map((p) => (
        <WorldLabel key={p.id} id={`p:${p.id}`}>
          <NameTag name={p.name} bubble={bubbles[p.id]} />
        </WorldLabel>
      ))}
      {/* Last, so your own tag is drawn over anyone standing behind you. */}
      <WorldLabel id="self">
        <NameTag name={selfName} bubble={selfId ? bubbles[selfId] : undefined} self />
      </WorldLabel>
    </div>
  );
}

function NameTag({ name, bubble, self }: { name: string; bubble?: Bubble; self?: boolean }) {
  return (
    <div className="mb-1 flex flex-col items-center">
      {bubble && (
        <div
          key={bubble.id}
          className="relative mb-2 w-max max-w-64 animate-rise break-words rounded-2xl bg-paper px-3.5 py-2 text-center text-ink text-sm leading-snug shadow-lg shadow-ink/15"
        >
          {bubble.text}
          <span className="-bottom-1.5 -translate-x-1/2 absolute left-1/2 size-3 rotate-45 bg-paper" />
        </div>
      )}
      <div
        className={
          self
            ? 'whitespace-nowrap rounded-full bg-ink px-3 py-1 font-semibold text-cream text-sm shadow'
            : 'whitespace-nowrap rounded-full bg-paper/90 px-3 py-1 font-semibold text-ink text-sm shadow'
        }
      >
        {name}
      </div>
    </div>
  );
}
