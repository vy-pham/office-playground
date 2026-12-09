/**
 * Tết Nguyên Đán. The garden dresses up for Lunar New Year by itself: from 23 tháng Chạp
 * (when the Kitchen Gods leave, a week before Tết) to mùng 10. Fireworks at giao thừa
 * (midnight into mùng 1) and on the first evenings; red envelopes (lì xì) from the
 * apricot tree from mùng 1; a calligrapher at the đình gives a word for the new year.
 * All on Vietnamese time (UTC+7), whatever the viewer's time zone.
 */

/** Mùng 1 Tết (Vietnam) by Gregorian year. */
export const TET_DATES: Record<number, string> = {
  2026: '2026-02-17',
  2027: '2027-02-06',
  2028: '2028-01-26',
  2029: '2029-02-13',
  2030: '2030-02-03',
  2031: '2031-01-23',
  2032: '2032-02-11',
  2033: '2033-01-31',
  2034: '2034-02-19',
  2035: '2035-02-08',
  2036: '2036-01-28',
};

/** Days before mùng 1 the season starts (23 tháng Chạp), and the last day (mùng 10). */
export const TET_FROM = -7;
export const TET_UNTIL = 9;

const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

/** The lunar year's name, e.g. 2027 → "Đinh Mùi". */
export const canChi = (year: number) => `${CAN[(year + 6) % 10]} ${CHI[(year + 8) % 12]}`;

export interface TetInfo {
  /** The Gregorian year of this Tết. */
  year: number;
  /** "Đinh Mùi". */
  name: string;
  /** Days from mùng 1 (0 = mùng 1, −1 = tất niên / giao thừa eve). */
  day: number;
  /** Ms since local (Vietnam) midnight. */
  clock: number;
}

/** Where `now` falls in the Tết season, or null outside it. */
export function tetInfo(now: Date | number): TetInfo | null {
  const vn = new Date((typeof now === 'number' ? now : now.valueOf()) + VN_OFFSET_MS);
  const y = vn.getUTCFullYear();
  const today = Date.UTC(y, vn.getUTCMonth(), vn.getUTCDate());
  const clock = vn.valueOf() - today;
  // Tết falls in late January or February: this year's, or next year's when late December.
  for (const year of [y, y + 1]) {
    const date = TET_DATES[year];
    if (!date) continue;
    const day = Math.round((today - Date.parse(`${date}T00:00:00Z`)) / DAY_MS);
    if (day >= TET_FROM && day <= TET_UNTIL) return { year, name: canChi(year), day, clock };
  }
  return null;
}

/** Red envelopes are handed out from mùng 1. */
export const lixiOpen = (t: TetInfo | null) => !!t && t.day >= 0;

/**
 * Fireworks: the big show around giao thừa (23:50 on the eve to 00:20 on mùng 1), and a
 * small one 20:00–20:15 on the evenings of mùng 1 to mùng 3.
 */
export function fireworksAt(now: Date | number): 'big' | 'small' | null {
  const t = tetInfo(now);
  if (!t) return null;
  const minute = t.clock / 60_000;
  if ((t.day === -1 && minute >= 23 * 60 + 50) || (t.day === 0 && minute < 20)) return 'big';
  if (t.day >= 0 && t.day <= 2 && minute >= 20 * 60 && minute < 20 * 60 + 15) return 'small';
  return null;
}

/** Lì xì amounts in play points: lucky numbers, the big ones rarer. */
export const LIXI_POINTS = [8, 8, 18, 18, 28, 28, 38, 68, 88] as const;

/**
 * Xin chữ: the words the calligrapher writes. One a day per person, chosen like the
 * fortune sticks (by person and day), so asking again gives the same word.
 */
export const CHU = [
  'Phúc',
  'Lộc',
  'Thọ',
  'An',
  'Tâm',
  'Nhẫn',
  'Đức',
  'Tài',
  'Trí',
  'Hiếu',
  'Nghĩa',
  'Tín',
  'Hòa',
  'Thành',
  'Vui',
  'Bình An',
] as const;
