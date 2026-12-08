import { isNative } from './platform';

export const API_URL: string = import.meta.env.VITE_API_URL || '/api';
export const APP_NAME: string = import.meta.env.VITE_APP_NAME || 'Office Playground';

/**
 * Where the web app lives, for links people share (room invites). In the browser that is
 * this page; the mobile app runs from a local origin, so it uses `VITE_PUBLIC_URL` (or the
 * API's origin) instead.
 */
export const PUBLIC_URL: string = (() => {
  const explicit = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  if (explicit) return explicit.replace(/\/$/, '');
  if (isNative && /^https?:\/\//.test(API_URL)) return new URL(API_URL).origin;
  return window.location.origin;
})();

/** Push notifications in the mobile app (needs Firebase / APNs set up, see README). */
export const PUSH_ENABLED: boolean = import.meta.env.VITE_PUSH === '1';
