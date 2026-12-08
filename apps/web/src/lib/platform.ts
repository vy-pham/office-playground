import { Capacitor } from '@capacitor/core';

/** Running inside the iOS / Android app (Capacitor), not a browser. */
export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform() as 'ios' | 'android' | 'web';
