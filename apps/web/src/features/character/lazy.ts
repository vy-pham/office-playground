import { lazy } from 'react';

/** three.js is heavy: load it only once someone is signed in and needs a character. */
export const CharacterEditor = lazy(() => import('./CharacterEditor'));

export const CharacterPreview = lazy(() =>
  import('./CharacterPreview').then((m) => ({ default: m.CharacterPreview })),
);
