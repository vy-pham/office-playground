import { create } from 'zustand';

/**
 * Asking to join someone in a hot tub or a bed, and being asked. The server decides; this
 * only keeps what to show.
 */
export interface Ask {
  from: string;
  name: string;
  seat: string;
}

export interface AskResult {
  yes: boolean;
  name: string;
  expired: boolean;
  n: number;
}

export const useAsks = create<{
  /** People asking to join us (we were in first). */
  incoming: Ask[];
  /** Our own request: who we wait for, and since when (ms). */
  waiting: { seat: string; name: string; since: number } | null;
  /** The answer to our request, shown for a few seconds. */
  result: AskResult | null;
}>(() => ({ incoming: [], waiting: null, result: null }));

let resultTimer: ReturnType<typeof setTimeout> | undefined;
let seq = 0;

export function asked(ask: Ask) {
  useAsks.setState((s) => ({
    incoming: [...s.incoming.filter((a) => a.from !== ask.from), ask],
  }));
}

export function askGone(from: string) {
  useAsks.setState((s) => ({ incoming: s.incoming.filter((a) => a.from !== from) }));
}

export function asking(seat: string, name: string) {
  useAsks.setState({ waiting: { seat, name, since: Date.now() }, result: null });
}

export function answered(yes: boolean, name: string, expired: boolean) {
  seq += 1;
  useAsks.setState({ waiting: null, result: { yes, name, expired, n: seq } });
  clearTimeout(resultTimer);
  resultTimer = setTimeout(() => useAsks.setState({ result: null }), 4000);
}

/** Left the area or lost the connection: nothing pending any more. */
export function clearAsks() {
  clearTimeout(resultTimer);
  useAsks.setState({ incoming: [], waiting: null, result: null });
}

/** Is this seat in a tub (or else a bed)? */
export const isBath = (seat: string) => seat.startsWith('bath:');
