import {
  COFFEE,
  COFFEE_DRIP_MS,
  type PlayerView,
  SIPS,
  TEA,
  TEA_CUPS_PER_POT,
  TEA_STEEP_MS,
  TEA_TABLES,
  TEAPOT_LIFETIME_MS,
} from '@playground/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { TeaHouse } from '../realtime/tea';

let clock: number;
let tea: TeaHouse;
const table = TEA_TABLES[0]?.id ?? '';

const person = (id: string): PlayerView => ({
  id,
  name: id,
  character: null,
  x: 0,
  z: 0,
  facing: 0,
  speed: 0,
  seat: null,
  holding: null,
  cup: null,
  fishing: null,
  status: { kind: 'working', note: null, until: null },
  away: false,
  voice: 'off',
  tz: null,
});

beforeEach(() => {
  clock = 1_000_000;
  tea = new TeaHouse(() => clock);
});

describe('tea', () => {
  it('a pot steeps, then everyone pours until it is empty', () => {
    const brewer = person('a');
    expect(tea.brewTea(brewer)).toEqual({
      table,
      pot: { readyAt: clock + TEA_STEEP_MS, cups: TEA_CUPS_PER_POT },
    });
    // Brewing leaves the hands free; a second pot is not needed yet.
    expect(brewer.holding).toBeNull();
    expect(tea.brewTea(person('b'))).toBe('POT_FULL');
    expect(tea.pourTea(brewer, table)).toBe('NOT_READY');

    clock += TEA_STEEP_MS;
    const people = Array.from({ length: TEA_CUPS_PER_POT + 1 }, (_, i) => person(`p${i}`));
    for (let i = 0; i < TEA_CUPS_PER_POT; i++) {
      const left = tea.pourTea(people[i] as PlayerView, table);
      expect(left === null ? 0 : (left as { cups: number }).cups).toBe(TEA_CUPS_PER_POT - i - 1);
      expect(people[i]).toMatchObject({ holding: TEA, cup: { kind: TEA, sips: SIPS.tea } });
    }
    expect(tea.pourTea(people[TEA_CUPS_PER_POT] as PlayerView, table)).toBe('POT_EMPTY');
    expect(tea.state()).toEqual({});
    // The table is free for a new pot.
    expect(typeof tea.brewTea(brewer)).toBe('object');
  });

  it('cannot pour with full hands, and the pot keeps its cup', () => {
    tea.brewTea(person('a'));
    clock += TEA_STEEP_MS;
    const busy = { ...person('b'), holding: 'stick:0' };
    expect(tea.pourTea(busy, table)).toBe('HANDS_FULL');
    expect(tea.state()[table]?.cups).toBe(TEA_CUPS_PER_POT);
  });

  it('a pot nobody finishes goes cold and is cleared away', () => {
    tea.brewTea(person('a'));
    clock += TEAPOT_LIFETIME_MS + 1;
    expect(tea.clearCold()).toEqual([table]);
    expect(tea.state()).toEqual({});
    expect(tea.clearCold()).toEqual([]);
  });

  it('a phin drips before it can be drunk, then lasts a few sips', () => {
    const me = person('a');
    expect(tea.brewCoffee(me)).toBeUndefined();
    expect(me).toMatchObject({ holding: COFFEE, cup: { readyAt: clock + COFFEE_DRIP_MS } });
    expect(tea.brewCoffee(me)).toBe('HANDS_FULL');
    expect(tea.drink(me)).toBe('NOT_READY');

    clock += COFFEE_DRIP_MS;
    for (let i = 1; i < SIPS.coffee; i++) {
      expect(tea.drink(me)).toBeUndefined();
      expect(me.cup?.sips).toBe(SIPS.coffee - i);
    }
    // The last sip empties the glass.
    expect(tea.drink(me)).toBeUndefined();
    expect(me).toMatchObject({ holding: null, cup: null });
    expect(tea.drink(me)).toBe('GONE');
  });
});
