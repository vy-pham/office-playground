/**
 * Bàn tập trung: one long table in the office where everyone works to the same pomodoro.
 * The first person to sit down starts 25 minutes of focus, then 5 minutes of break, and
 * round again while anyone is still at the table; when the table is empty it resets.
 * The server keeps the clock; people at the table get the matching status.
 */

export const FOCUS_MINUTES = 25;
export const BREAK_MINUTES = 5;

export type FocusPhase = 'idle' | 'focus' | 'break';

export interface FocusView {
  phase: FocusPhase;
  /** Epoch ms the phase ends (null when idle). */
  endsAt: number | null;
  /** Which focus round this is (1 for the first; 0 when idle). */
  round: number;
}

export const IDLE_FOCUS: FocusView = { phase: 'idle', endsAt: null, round: 0 };

/** Chairs at the focus table have ids `fchair:<n>`. */
export const isFocusSeat = (seat: string | null | undefined) => !!seat?.startsWith('fchair:');
