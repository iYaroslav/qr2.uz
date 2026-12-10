// Человеческие тексты для кодов ошибок API.
import { ApiErr } from './api';
import type { Lang } from './prefs';

const M: Record<string, [string, string]> = {
  network: ['Нет соединения. Проверьте интернет и повторите.', 'Aloqa yo‘q. Internetni tekshirib, qayta urining.'],
  internal: ['Ошибка сервера. Мы уже разбираемся — повторите позже.', 'Server xatosi. Keyinroq qayta urining.'],
  unauthorized: ['Сессия истекла — войдите снова.', 'Sessiya tugadi — qayta kiring.'],
  rate_limited: ['Слишком много попыток. Подождите и повторите.', 'Juda ko‘p urinish. Biroz kutib, qayta urining.'],
  phone_invalid: ['Проверьте номер: +998 и 9 цифр.', 'Raqamni tekshiring: +998 va 9 ta raqam.'],
  phone_taken: ['Этот номер уже зарегистрирован — войдите.', 'Bu raqam allaqachon ro‘yxatdan o‘tgan — kiring.'],
  password_short: ['Пароль — не короче 8 символов.', 'Parol kamida 8 ta belgidan iborat bo‘lsin.'],
  consent_required: ['Нужно согласие с условиями и политикой.', 'Shartlar va siyosatga rozilik kerak.'],
  bad_credentials: ['Неверный номер или пароль.', 'Raqam yoki parol noto‘g‘ri.'],
  bad_password: ['Неверный пароль.', 'Parol noto‘g‘ri.'],
  url_empty: ['Вставьте адрес назначения.', 'Manzilni kiriting.'],
  url_invalid: ['Похоже, это не адрес сайта.', 'Bu sayt manziliga o‘xshamaydi.'],
  url_scheme: ['Поддерживаются только ссылки http и https.', 'Faqat http va https havolalar qo‘llab-quvvatlanadi.'],
  url_loop: ['Нельзя сокращать ссылки на QR2.uz.', 'QR2.uz havolalarini qisqartirib bo‘lmaydi.'],
  url_local: ['Локальные адреса недоступны снаружи.', 'Lokal manzillar tashqaridan ochilmaydi.'],
  url_long: ['Адрес длиннее 2048 символов.', 'Manzil 2048 belgidan uzun.'],
  slug_taken: ['Занят — выберите другой слаг', 'Band — boshqa slag tanlang'],
  slug_reserved: ['Зарезервировано системой', 'Tizim tomonidan band qilingan'],
  slug_short: ['Минимум 3 символа', 'Kamida 3 ta belgi'],
  slug_long: ['Максимум 64 символа', 'Ko‘pi bilan 64 ta belgi'],
  slug_chars: ['Только латиница, цифры, - и _', 'Faqat lotin harflari, raqamlar, - va _'],
  limit_links: ['Лимит ссылок на этот месяц исчерпан.', 'Bu oy uchun havolalar limiti tugadi.'],
  limit_custom_slug: ['Лимит своих слагов на этот месяц исчерпан.', 'Bu oy uchun o‘z slaglaringiz limiti tugadi.'],
  limit_tags: ['Лимит тегов на вашем тарифе исчерпан.', 'Tarifingizdagi teglar limiti tugadi.'],
  limit_qr: ['Лимит QR-кодов на этот месяц исчерпан.', 'Bu oy uchun QR-kodlar limiti tugadi.'],
  plan_required: ['Доступно на платном тарифе.', 'Pullik tarifda mavjud.'],
  expires_past: ['Дата уже прошла.', 'Sana allaqachon o‘tgan.'],
  payments_unavailable: ['Оплата скоро будет доступна.', 'To‘lov tez orada ishga tushadi.'],
  not_found: ['Не найдено.', 'Topilmadi.'],
  email_invalid: ['Проверьте email.', 'Emailni tekshiring.'],
  email_taken: ['Этот email уже используется.', 'Bu email band.'],
};

export function errText(e: unknown, lang: Lang): string {
  const code = e instanceof ApiErr ? e.code : 'internal';
  const m = M[code];
  if (m) return m[lang === 'ru' ? 0 : 1];
  console.error('unmapped api error', e);
  return (M.internal as [string, string])[lang === 'ru' ? 0 : 1];
}
