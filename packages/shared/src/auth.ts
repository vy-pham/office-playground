import { z } from 'zod';
import type { Character } from './character';
import type { StatusView } from './status';

/** Keep in sync with the regex in VerifyCodeBodySchema. */
export const LOGIN_CODE_LENGTH = 6;

export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const LocaleSchema = z.enum(['vi', 'en']);
export type Locale = z.infer<typeof LocaleSchema>;

export const RequestCodeBodySchema = z.object({
  email: EmailSchema,
  locale: LocaleSchema.optional(),
});
export type RequestCodeBody = z.infer<typeof RequestCodeBodySchema>;

export interface RequestCodeResponse {
  /** Seconds the client must wait before asking for another code. */
  resendAfterSeconds: number;
  /** Seconds the code stays valid. */
  expiresInSeconds: number;
}

export const VerifyCodeBodySchema = z.object({
  email: EmailSchema,
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Must be 6 digits'),
});
export type VerifyCodeBody = z.infer<typeof VerifyCodeBodySchema>;

export const RefreshBodySchema = z.object({
  refreshToken: z.string().min(20).max(200),
});
export type RefreshBody = z.infer<typeof RefreshBodySchema>;

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[^<>]+$/, 'No angle brackets');

export const UpdateMeBodySchema = z
  .object({
    displayName: DisplayNameSchema.optional(),
    locale: LocaleSchema.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type UpdateMeBody = z.infer<typeof UpdateMeBodySchema>;

export interface UserView {
  id: string;
  email: string;
  /** null until the user finishes onboarding. */
  displayName: string | null;
  locale: Locale;
  /** null until the user creates their character. */
  character: Character | null;
  status: StatusView;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  /** Unix ms. Refresh a little before this. */
  accessTokenExpiresAt: number;
  refreshToken: string;
  user: UserView;
}
