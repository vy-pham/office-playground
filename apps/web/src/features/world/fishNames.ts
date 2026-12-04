import type { FishKind, Locale, Rarity } from '@playground/shared';
import { useLocale } from '../../i18n';

/** Fish names in both languages (also used outside React, for speech bubbles). */
const NAMES: Record<Locale, Record<FishKind, string>> = {
  vi: {
    ro: 'Cá rô',
    diec: 'Cá diếc',
    tre: 'Cá trê',
    chep: 'Cá chép',
    tram: 'Cá trắm',
    koi: 'Cá koi',
    vang: 'Cá vàng',
    chepVang: 'Cá chép vàng',
  },
  en: {
    ro: 'Climbing perch',
    diec: 'Crucian carp',
    tre: 'Walking catfish',
    chep: 'Carp',
    tram: 'Grass carp',
    koi: 'Koi',
    vang: 'Goldfish',
    chepVang: 'Golden carp',
  },
};

const RARITY: Record<Locale, Record<Rarity, string>> = {
  vi: { common: 'Thường gặp', uncommon: 'Khá hiếm', rare: 'Hiếm', legendary: 'Huyền thoại' },
  en: { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', legendary: 'Legendary' },
};

export const fishLocale = (): Locale => useLocale.getState().locale;
export const fishName = (kind: FishKind, locale: Locale = fishLocale()) => NAMES[locale][kind];
export const rarityName = (r: Rarity, locale: Locale = fishLocale()) => RARITY[locale][r];
