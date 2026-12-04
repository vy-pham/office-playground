import type { Locale } from '@playground/shared';
import type { MailMessage } from './mailer';

const COPY = {
  vi: {
    subject: (code: string, app: string) => `${code} là mã đăng nhập ${app} của bạn`,
    intro: 'Mã đăng nhập của bạn:',
    expiry: (minutes: number) => `Mã có hiệu lực trong ${minutes} phút và chỉ dùng được một lần.`,
    ignore: 'Nếu bạn không yêu cầu mã này, hãy bỏ qua email.',
  },
  en: {
    subject: (code: string, app: string) => `${code} is your ${app} sign-in code`,
    intro: 'Your sign-in code:',
    expiry: (minutes: number) => `It expires in ${minutes} minutes and works once.`,
    ignore: "If you didn't ask for this code, you can ignore this email.",
  },
} satisfies Record<Locale, unknown>;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function loginCodeEmail(input: {
  to: string;
  code: string;
  locale: Locale;
  appName: string;
  expiresInMinutes: number;
}): MailMessage {
  const t = COPY[input.locale];
  const app = escapeHtml(input.appName);
  const text = [t.intro, '', input.code, '', t.expiry(input.expiresInMinutes), t.ignore].join('\n');
  const html = `<!doctype html>
<html><body style="margin:0;background:#eef0e6;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#1c2420">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px;padding:32px">
        <tr><td style="font-size:14px;color:#5b6b5f">${app}</td></tr>
        <tr><td style="padding-top:16px;font-size:16px">${t.intro}</td></tr>
        <tr><td style="padding:16px 0;font-size:36px;font-weight:700;letter-spacing:8px">${input.code}</td></tr>
        <tr><td style="font-size:14px;color:#5b6b5f">${t.expiry(input.expiresInMinutes)}<br>${t.ignore}</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { to: input.to, subject: t.subject(input.code, input.appName), text, html };
}
