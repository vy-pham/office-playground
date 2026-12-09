import {
  BREAK_MINUTES,
  FOCUS_MINUTES,
  type FocusView,
  IDLE_FOCUS,
  isFocusSeat,
} from '@playground/shared';

/**
 * The office's focus table: one pomodoro for everyone at it. Starts when the first person
 * sits down, alternates 25 minutes of focus and 5 of break while anyone is seated, and
 * resets once the table is empty.
 */
export class FocusTable {
  private view: FocusView = IDLE_FOCUS;

  constructor(private readonly now: () => number) {}

  state(): FocusView {
    return this.view;
  }

  /** Moves the clock on, given who sits where; returns the new view when it changed. */
  update(seats: Iterable<string>): FocusView | null {
    let seated = 0;
    for (const seat of seats) if (isFocusSeat(seat)) seated++;
    const now = this.now();
    const v = this.view;
    let next: FocusView | null = null;
    if (seated === 0) {
      if (v.phase !== 'idle') next = IDLE_FOCUS;
    } else if (v.phase === 'idle') {
      next = { phase: 'focus', endsAt: now + FOCUS_MINUTES * 60_000, round: 1 };
    } else if (v.endsAt !== null && now >= v.endsAt) {
      next =
        v.phase === 'focus'
          ? { phase: 'break', endsAt: v.endsAt + BREAK_MINUTES * 60_000, round: v.round }
          : { phase: 'focus', endsAt: v.endsAt + FOCUS_MINUTES * 60_000, round: v.round + 1 };
    }
    if (next) this.view = next;
    return next;
  }
}
