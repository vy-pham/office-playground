import { type TetInfo, tetInfo } from '@playground/shared';
import { useEffect, useState } from 'react';
import { worldNow } from './sky/worldTime';

/** Where the world clock is in the Tết season (`?time=` previews it), or null. */
export const tetNow = (): TetInfo | null => tetInfo(worldNow());

/** The Tết season as it is now, checked every few seconds. */
export function useTet(): TetInfo | null {
  const [tet, setTet] = useState(tetNow);
  useEffect(() => {
    const id = setInterval(() => {
      const next = tetNow();
      setTet((prev) =>
        prev?.day === next?.day && prev?.year === next?.year && !!prev === !!next ? prev : next,
      );
    }, 5_000);
    return () => clearInterval(id);
  }, []);
  return tet;
}
