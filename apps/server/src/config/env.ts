import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean),
  );

const DEV_JWT_SECRET = 'dev-only-secret-do-not-use-in-production!!';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    APP_NAME: z.string().default('Office Playground'),
    DATABASE_URL: z.string().optional(),
    /** Where PGlite keeps its files when DATABASE_URL is unset. Unset = in memory. */
    PGLITE_DIR: z.string().optional(),
    JWT_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
    CORS_ORIGINS: csv,
    SMTP_URL: z.string().optional(),
    MAIL_FROM: z.string().default('Office Playground <no-reply@localhost>'),
    ALLOWED_EMAIL_DOMAINS: csv,
    TRUST_PROXY: z.coerce.number().int().default(0),
    /** Push to Android: the Firebase service-account JSON (as is or base64). */
    FCM_SERVICE_ACCOUNT: z.string().optional(),
    /** Push to iOS: an APNs auth key (.p8) and the app's bundle id. */
    APNS_KEY_ID: z.string().optional(),
    APNS_TEAM_ID: z.string().optional(),
    APNS_PRIVATE_KEY: z.string().optional(),
    APNS_BUNDLE_ID: z.string().optional(),
    /** Voice chat: a LiveKit server (`wss://…`) and an API key / secret pair for it. */
    LIVEKIT_URL: z.string().optional(),
    LIVEKIT_API_KEY: z.string().optional(),
    LIVEKIT_API_SECRET: z.string().optional(),
    LIVEKIT_ROOM_PREFIX: z.string().default('playground-'),
    /** Pretend colleagues walking about the main room (0 = none). */
    BOTS: z.coerce.number().int().min(0).max(30).default(10),
    /** false = the sandbox server (apps run from Xcode); true for TestFlight / App Store. */
    APNS_PRODUCTION: z
      .enum(['true', 'false', '1', '0'])
      .default('false')
      .transform((v) => v === 'true' || v === '1'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (env.JWT_SECRET === DEV_JWT_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'Set a real secret' });
    }
    if (!env.DATABASE_URL) {
      ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Required in production' });
    }
    if (!env.SMTP_URL) {
      ctx.addIssue({ code: 'custom', path: ['SMTP_URL'], message: 'Required in production' });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Validates the environment. Fails fast on bad config. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
