import {
  type Character,
  DEFAULT_CHARACTER,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKIN_TONES,
  type StatusView,
} from '@playground/shared';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { useSession } from '../../stores/session';
import { goTo, player } from './input';
import { remotes, usePresence } from './presence';
import { minutesLeft, STATUS_EMOJI, useTick } from './StatusPanel';

/** Who is in the courtyard. Click someone to walk over to them. */
export function PeoplePanel({ selfName, selfLook }: { selfName: string; selfLook: Character }) {
  const t = useT();
  const players = usePresence((s) => s.players);
  const selfStatus = useSession((s) => s.user?.status);
  const selfAway = usePresence((s) => s.selfAway);
  useTick();
  const others = Object.values(players).sort((a, b) => a.name.localeCompare(b.name));

  const walkTo = (id: string) => {
    const p = remotes.get(id);
    if (!p) return;
    // Stop a step short, on our side of them.
    const dx = player.x - p.x;
    const dz = player.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    goTo({ x: p.x + (dx / d) * 1.1, z: p.z + (dz / d) * 1.1 });
  };

  return (
    <Glass className="pointer-events-auto flex max-h-[45vh] w-full animate-rise flex-col overflow-hidden sm:w-72">
      <h2 className="px-4 pt-3 pb-1 font-semibold text-sm">
        {t('people.title', { n: String(others.length + 1) })}
      </h2>
      <ul className="flex-1 overflow-y-auto p-2 text-sm">
        <li className="flex items-center gap-3 rounded-2xl px-2 py-1.5">
          <Avatar look={selfLook} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {selfName}{' '}
              <span className="font-normal text-muted-dark text-xs">({t('people.you')})</span>
            </span>
            <StatusLine status={selfStatus} away={selfAway} />
          </span>
        </li>
        {others.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => walkTo(p.id)}
              title={t('people.walkTo', { name: p.name })}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition hover:bg-ink/5"
            >
              <Avatar look={p.character ?? DEFAULT_CHARACTER} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {p.name}
                  {p.voice !== 'off' && (
                    <span className="ml-1.5 text-xs" aria-hidden>
                      {p.voice === 'muted' ? '🔇' : '🎙️'}
                    </span>
                  )}
                </span>
                <StatusLine status={p.status} away={p.away} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {others.length === 0 && (
        <p className="px-4 pb-3 text-muted-dark text-sm">{t('people.alone')}</p>
      )}
    </Glass>
  );
}

/** "🎧 Focusing · Review PR · 23 min left", or "💤 Away". */
function StatusLine({ status, away }: { status?: StatusView; away?: boolean }) {
  const t = useT();
  if (!status) return null;
  const left = minutesLeft(status);
  const parts = [
    away ? t('status.away') : t(`status.${status.kind}` as MessageKey),
    status.note,
    left !== null ? t('status.left', { n: String(left) }) : null,
  ].filter(Boolean);
  return (
    <span className={`block truncate text-xs ${away ? 'text-muted-dark/70' : 'text-muted-dark'}`}>
      <span aria-hidden>{away ? STATUS_EMOJI.away : STATUS_EMOJI[status.kind]}</span>{' '}
      {parts.join(' · ')}
    </span>
  );
}

/** A tiny flat portrait: hair over face over outfit, in the character's colours. */
function Avatar({ look }: { look: Character }) {
  const bald = look.hairStyle === 'bald';
  return (
    <span
      aria-hidden
      className="relative inline-block size-8 shrink-0 overflow-hidden rounded-full"
      style={{ background: OUTFIT_COLORS[look.outfitColor] }}
    >
      <span
        className="absolute top-1 left-1/2 size-5 -translate-x-1/2 rounded-full"
        style={{ background: SKIN_TONES[look.skin] }}
      />
      {!bald && (
        <span
          className="absolute top-0.5 left-1/2 h-2.5 w-5.5 -translate-x-1/2 rounded-t-full"
          style={{ background: HAIR_COLORS[look.hairColor] }}
        />
      )}
    </span>
  );
}
