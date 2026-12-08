import type { Env } from '../../config/env';
import type { PushSenders } from './push.service';
import { createApnsSender, createFcmSender, parseServiceAccount } from './senders';

/** Senders for the platforms configured in the environment (none in development). */
export function sendersFromEnv(env: Env): PushSenders {
  const senders: PushSenders = {};
  if (env.FCM_SERVICE_ACCOUNT) {
    senders.android = createFcmSender(parseServiceAccount(env.FCM_SERVICE_ACCOUNT));
  }
  if (env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_PRIVATE_KEY && env.APNS_BUNDLE_ID) {
    senders.ios = createApnsSender({
      keyId: env.APNS_KEY_ID,
      teamId: env.APNS_TEAM_ID,
      privateKey: env.APNS_PRIVATE_KEY,
      bundleId: env.APNS_BUNDLE_ID,
      production: env.APNS_PRODUCTION,
    });
  }
  return senders;
}
