import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { MAIN_ROOM, roomPath } from '@playground/shared';
import { PUSH_ENABLED } from '../../lib/config';
import { platform } from '../../lib/platform';
import { api, beforeSignOut, useSession } from '../../stores/session';
import { useRoomsUi } from '../rooms/RoomsPanel';
import { openPath } from '../rooms/route';
import { useFishingUi } from '../world/fishingUi';
import { useUtilUi } from '../world/utilUi';
import { linkPath } from './links';

/**
 * What only the iOS / Android app does: hide the splash screen, Android's Back button,
 * links that open the app (`officeplayground://r/<id>#k=…` or the web address), and push
 * notifications.
 */
export function startNative() {
  void SplashScreen.hide();
  void App.addListener('backButton', onBack);
  void App.addListener('appUrlOpen', ({ url }) => openLink(url));
  // Opened from a link while the app was closed.
  void App.getLaunchUrl().then((launch) => launch?.url && openLink(launch.url));
  if (PUSH_ENABLED) startPush();
}

// ── Back button ───────────────────────────────────────────────────────────────

/** Back closes what is open (keyboard, panel, dialog), then the previous room, then leaves. */
function onBack({ canGoBack }: { canGoBack: boolean }) {
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
    el.blur();
    return;
  }
  const util = useUtilUi.getState();
  const panelOpen =
    util.panel !== null ||
    util.map ||
    useFishingUi.getState().open !== null ||
    useRoomsUi.getState().open !== null ||
    document.querySelector('[role="dialog"], [aria-modal="true"]') !== null;
  if (panelOpen) {
    useRoomsUi.setState({ open: null });
    // The same as pressing Esc: every panel and dialog listens for it.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
    return;
  }
  if (canGoBack && window.location.pathname !== '/') window.history.back();
  else void App.minimizeApp();
}

// ── Links ─────────────────────────────────────────────────────────────────────

function openLink(url: string) {
  const path = linkPath(url);
  if (path) openPath(path);
}

// ── Push notifications ────────────────────────────────────────────────────────

let deviceToken: string | null = null;

function startPush() {
  void PushNotifications.addListener('registration', ({ value }) => {
    deviceToken = value;
    void sendToken();
  });
  void PushNotifications.addListener('registrationError', (err) =>
    console.warn('[push] registration failed', err.error),
  );
  // Tapping a notification opens the room it is about.
  void PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const room = (notification.data as { room?: unknown } | undefined)?.room;
    if (typeof room === 'string') openPath(roomPath(room || MAIN_ROOM));
  });

  // Ask once signed in (the permission prompt makes sense to people by then).
  useSession.subscribe((s, prev) => {
    if (s.status === 'signedIn' && prev.status !== 'signedIn') void enablePush();
  });
  if (useSession.getState().status === 'signedIn') void enablePush();

  beforeSignOut(async () => {
    const token = deviceToken;
    deviceToken = null;
    if (token) await api.request('/me/push-token', 'DELETE', { token });
    await PushNotifications.unregister();
  });
}

async function enablePush() {
  let perm = await PushNotifications.checkPermissions();
  if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
    perm = await PushNotifications.requestPermissions();
  }
  if (perm.receive !== 'granted') return;
  await PushNotifications.register();
}

async function sendToken() {
  if (!deviceToken || useSession.getState().status !== 'signedIn') return;
  try {
    await api.request('/me/push-token', 'PUT', { token: deviceToken, platform });
  } catch (err) {
    console.warn('[push] could not save the device token', err);
  }
}
