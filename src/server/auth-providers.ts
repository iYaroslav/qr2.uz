// Внешние способы входа. Пока ключей нет — все выключены, кнопки в UI неактивны.
// SMS (Eskiz / Playmobile): SMS_PROVIDER + SMS_LOGIN + SMS_PASSWORD; Telegram Login: TELEGRAM_BOT_TOKEN + TELEGRAM_BOT_NAME;
// Google: GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET.
export interface SmsSender { send(phone: string, text: string): Promise<void> }

export interface AuthProviders {
  sms: SmsSender | null;
  telegram: { botName: string; botToken: string } | null;
  google: { clientId: string; clientSecret: string } | null;
}

export const NO_AUTH_PROVIDERS: AuthProviders = { sms: null, telegram: null, google: null };
