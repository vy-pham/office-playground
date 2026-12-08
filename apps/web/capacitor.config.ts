import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The mobile app packs the built web app (`dist/`). It talks to the API at `VITE_API_URL`,
 * which must then be an absolute https URL (see README, "App mobile").
 *
 * Live reload on a phone: `CAP_SERVER_URL=http://<your LAN IP>:5173 pnpm cap run android`.
 */
const liveReload = process.env.CAP_SERVER_URL;

const config: CapacitorConfig = {
  appId: process.env.CAP_APP_ID ?? 'com.officeplayground.app',
  appName: 'Office Playground',
  webDir: 'dist',
  ...(liveReload ? { server: { url: liveReload, cleartext: true } } : {}),
  plugins: {
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    SplashScreen: { launchAutoHide: false, backgroundColor: '#c5cfb1' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};

export default config;
