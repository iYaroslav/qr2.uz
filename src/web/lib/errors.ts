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
  provider_disabled: ['Этот способ входа пока недоступен.', 'Bu kirish usuli hozircha mavjud emas.'],
  state_invalid: ['Вход прервался или устарел. Начните заново.', 'Kirish to‘xtab qoldi yoki eskirdi. Qaytadan boshlang.'],
  cancelled: ['Вход отменён.', 'Kirish bekor qilindi.'],
  google_failed: ['Google не подтвердил вход. Попробуйте ещё раз.', 'Google kirishni tasdiqlamadi. Qayta urinib ko‘ring.'],
  telegram_invalid: ['Telegram не подтвердил вход или ссылка устарела. Попробуйте ещё раз.', 'Telegram kirishni tasdiqlamadi yoki havola eskirgan. Qayta urinib ko‘ring.'],
  token_invalid: ['Ссылка для входа неверна. Запросите новую.', 'Kirish havolasi noto‘g‘ri. Yangisini so‘rang.'],
  token_used: ['Эта ссылка уже использована. Запросите новую.', 'Bu havoladan allaqachon foydalanilgan. Yangisini so‘rang.'],
  token_expired: ['Срок ссылки истёк (15 минут). Запросите новую.', 'Havola muddati tugadi (15 daqiqa). Yangisini so‘rang.'],
  pending_expired: ['Время на регистрацию истекло. Войдите заново.', 'Ro‘yxatdan o‘tish vaqti tugadi. Qaytadan kiring.'],
  identity_taken: ['Этот способ входа уже привязан к другому аккаунту.', 'Bu kirish usuli boshqa akkauntga ulangan.'],
  already_linked: ['Эта почта уже привязана.', 'Bu pochta allaqachon ulangan.'],
  last_identity: ['Нельзя отвязать последний способ входа.', 'Oxirgi kirish usulini uzib bo‘lmaydi.'],
  user_blocked: ['Аккаунт заблокирован. Напишите в поддержку: support@qr2.uz.', 'Akkaunt bloklangan. Qo‘llab-quvvatlashga yozing: support@qr2.uz.'],
  code_invalid: ['Неверный код. Проверьте код в приложении или введите резервный.', 'Kod noto‘g‘ri. Ilovadagi kodni tekshiring yoki zaxira kodni kiriting.'],
  mfa_expired: ['Время на ввод кода истекло. Войдите заново.', 'Kod kiritish vaqti tugadi. Qaytadan kiring.'],
  mfa_already_set: ['Двухфакторная защита уже включена.', 'Ikki bosqichli himoya allaqachon yoqilgan.'],
  mfa_not_set: ['Двухфакторная защита не включена.', 'Ikki bosqichli himoya yoqilmagan.'],
  mfa_not_started: ['Сначала получите ключ: начните настройку заново.', 'Avval kalitni oling: sozlashni qaytadan boshlang.'],
  mfa_key_missing: ['Двухфакторная защита сейчас недоступна на сервере.', 'Ikki bosqichli himoya hozir serverda mavjud emas.'],
  no_password: ['Пароль не задан — вы входите другим способом.', 'Parol o‘rnatilmagan — siz boshqa usul bilan kirasiz.'],
};

export function errText(e: unknown, lang: Lang): string {
  const code = e instanceof ApiErr ? e.code : 'internal';
  const m = M[code];
  if (m) return m[lang === 'ru' ? 0 : 1];
  console.error('unmapped api error', e);
  return (M.internal as [string, string])[lang === 'ru' ? 0 : 1];
}
