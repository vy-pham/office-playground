import { describe, expect, it } from 'vitest';
import { canChi, fireworksAt, lixiOpen, tetInfo } from './tet';

/** A Vietnamese wall-clock time (UTC+7). */
const vn = (s: string) => new Date(`${s}+07:00`);

describe('tết', () => {
  it('names the year', () => {
    expect(canChi(2027)).toBe('Đinh Mùi');
    expect(canChi(2026)).toBe('Bính Ngọ');
    expect(canChi(2024)).toBe('Giáp Thìn');
  });

  it('runs from 23 tháng Chạp to mùng 10, on Vietnamese time', () => {
    expect(tetInfo(vn('2026-12-09T12:00:00'))).toBeNull();
    expect(tetInfo(vn('2027-01-29T23:59:00'))).toBeNull();
    expect(tetInfo(vn('2027-01-30T00:00:00'))).toMatchObject({ year: 2027, day: -7 });
    expect(tetInfo(vn('2027-02-06T08:00:00'))).toMatchObject({ name: 'Đinh Mùi', day: 0 });
    expect(tetInfo(vn('2027-02-15T23:00:00'))).toMatchObject({ day: 9 });
    expect(tetInfo(vn('2027-02-16T00:00:00'))).toBeNull();
    // 17:30 UTC on the 5th is already 00:30 on mùng 1 in Vietnam.
    expect(tetInfo(new Date('2027-02-05T17:30:00Z'))).toMatchObject({ day: 0 });
    // Early-January Tết of the next year is found from late December.
    expect(tetInfo(vn('2028-01-19T10:00:00'))).toMatchObject({ year: 2028, day: -7 });
  });

  it('opens envelopes from mùng 1; fireworks at giao thừa and on the first evenings', () => {
    expect(lixiOpen(tetInfo(vn('2027-02-05T22:00:00')))).toBe(false);
    expect(lixiOpen(tetInfo(vn('2027-02-06T00:01:00')))).toBe(true);
    expect(fireworksAt(vn('2027-02-05T23:49:00'))).toBeNull();
    expect(fireworksAt(vn('2027-02-05T23:55:00'))).toBe('big');
    expect(fireworksAt(vn('2027-02-06T00:10:00'))).toBe('big');
    expect(fireworksAt(vn('2027-02-06T00:30:00'))).toBeNull();
    expect(fireworksAt(vn('2027-02-07T20:05:00'))).toBe('small');
    expect(fireworksAt(vn('2027-02-09T20:05:00'))).toBeNull();
  });
});
