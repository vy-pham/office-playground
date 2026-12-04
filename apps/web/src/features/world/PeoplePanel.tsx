import {
  type Character,
  DEFAULT_CHARACTER,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKIN_TONES,
} from '@playground/shared';
import { Glass } from '../../components/ui';
import { useT } from '../../i18n';
import { goTo, player } from './input';
import { remotes, usePresence } from './presence';

/** Who is in the courtyard. Click someone to walk over to them. */
export function PeoplePanel({ selfName, selfLook }: { selfName: string; selfLook: Character }) {
  const t = useT();
  const players = usePresence((s) => s.players);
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
          <span className="min-w-0 flex-1 truncate font-medium">{selfName}</span>
          <span className="text-muted-dark text-xs">{t('people.you')}</span>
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
              <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
              <span className="size-2 rounded-full bg-moss" aria-hidden />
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
