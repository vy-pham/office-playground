import { describe, expect, it } from 'vitest';
import { FocusTable } from '../realtime/focus';

const MIN = 60_000;

describe('focus table', () => {
  it('starts with the first sitter, alternates 25/5 while anyone sits, resets when empty', () => {
    let now = 1_000_000;
    const table = new FocusTable(() => now);
    expect(table.update(['seat:0:0'])).toBeNull();
    expect(table.update(['fchair:0'])).toEqual({
      phase: 'focus',
      endsAt: now + 25 * MIN,
      round: 1,
    });
    // Someone else joining does not restart it.
    now += 10 * MIN;
    expect(table.update(['fchair:0', 'fchair:3'])).toBeNull();
    now += 15 * MIN;
    expect(table.update(['fchair:3'])).toMatchObject({ phase: 'break', round: 1 });
    expect(table.state().endsAt).toBe(1_000_000 + 30 * MIN);
    now += 5 * MIN;
    expect(table.update(['fchair:3'])).toMatchObject({ phase: 'focus', round: 2 });
    expect(table.update([])).toEqual({ phase: 'idle', endsAt: null, round: 0 });
    expect(table.update([])).toBeNull();
  });
});
