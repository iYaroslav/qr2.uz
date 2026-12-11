// Внешние способы входа и отправка писем. Включаются секретами (worker.ts); без ключей провайдер = null,
// /api/config отдаёт false и кнопка в UI неактивна.
// SMS (Eskiz / Playmobile): SMS_PROVIDER + SMS_LOGIN + SMS_PASSWORD — ещё не подключено.
// Telegram Login: TELEGRAM_CLIENT_ID + TELEGRAM_CLIENT_SECRET; Google: GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET;
// письма (ссылка входа на почту): RESEND_API_KEY.
export interface SmsSender { send(phone: string, text: string): Promise<void> }

export interface AuthProviders {
  sms: SmsSender | null;
  telegram: { clientId: string; clientSecret: string } | null;
  google: { clientId: string; clientSecret: string } | null;
}

export const NO_AUTH_PROVIDERS: AuthProviders = { sms: null, telegram: null, google: null };

export interface MailMessage { to: string; subject: string; html: string; text: string }
export interface MailSender { send(msg: MailMessage): Promise<void> }

export const MAIL_FROM = 'QR2.uz <noreply@qr2.uz>';

/** Resend HTTP API: https://resend.com/docs/api-reference/emails/send-email */
export function resendMailSender(apiKey: string, fetchFn: typeof fetch, from = MAIL_FROM): MailSender {
  return {
    async send(msg) {
      const res = await fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      });
      if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    },
  };
}

/** Для локальной разработки: письмо не отправляется, текст (со ссылкой) пишется в лог. */
export function logMailSender(): MailSender {
  return {
    async send(msg) {
      console.log(`[mail] to=${msg.to} subject=${msg.subject}\n${msg.text}`);
    },
  };
}
