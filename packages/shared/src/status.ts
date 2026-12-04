import { z } from 'zod';

/**
 * What someone is up to, shown next to their name: working, heads-down focus, in a meeting,
 * or on a break. Optionally with a short note and an end time (then it goes back to
 * "working" by itself). "Away" is separate and automatic (tab hidden or idle).
 */

export const STATUS_KINDS = ['working', 'focus', 'meeting', 'break'] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export const STATUS_NOTE_MAX = 60;
/** Timer choices offered by the picker (minutes). */
export const STATUS_DURATIONS = [15, 25, 50, 90] as const;

export const SetStatusBodySchema = z.object({
  kind: z.enum(STATUS_KINDS),
  note: z
    .string()
    .trim()
    .max(STATUS_NOTE_MAX)
    .regex(/^[^<>]*$/)
    .nullish()
    .transform((v) => (v ? v : null)),
  /** Ends after this many minutes; omitted/null = until changed. Not for "working". */
  minutes: z
    .number()
    .int()
    .min(1)
    .max(8 * 60)
    .nullish(),
});
export type SetStatusBody = z.input<typeof SetStatusBodySchema>;

export interface StatusView {
  kind: StatusKind;
  note: string | null;
  /** ISO time it ends, or null. */
  until: string | null;
}

export const DEFAULT_STATUS: StatusView = { kind: 'working', note: null, until: null };

/** The status as it stands at `now`: an expired timer means back to work. */
export function currentStatus(s: StatusView, now: Date): StatusView {
  return s.until && new Date(s.until) <= now ? DEFAULT_STATUS : s;
}
