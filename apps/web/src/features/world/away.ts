import { setAway } from './presence';

/** Idle this long (no keys, mouse or touch) counts as away. */
const IDLE_MS = 5 * 60_000;
/** A hidden tab counts as away after this long (a quick tab switch does not). */
const HIDDEN_MS = 60_000;

/**
 * Marks you "away" when the tab has been hidden for a minute or nobody has touched it for
 * five; any activity brings you back. Returns a cleanup function.
 */
export function bindAway(): () => void {
  let lastActive = Date.now();
  let hiddenSince: number | null = document.hidden ? Date.now() : null;

  const active = () => {
    lastActive = Date.now();
    setAway(false);
  };
  const visibility = () => {
    if (document.hidden) hiddenSince = Date.now();
    else {
      hiddenSince = null;
      active();
    }
  };
  const check = () => {
    const now = Date.now();
    const hidden = hiddenSince !== null && now - hiddenSince > HIDDEN_MS;
    setAway(hidden || now - lastActive > IDLE_MS);
  };

  const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
  for (const e of events) window.addEventListener(e, active, { passive: true });
  document.addEventListener('visibilitychange', visibility);
  const timer = setInterval(check, 10_000);
  return () => {
    for (const e of events) window.removeEventListener(e, active);
    document.removeEventListener('visibilitychange', visibility);
    clearInterval(timer);
  };
}
