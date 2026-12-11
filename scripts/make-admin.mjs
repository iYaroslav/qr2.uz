// Назначить админа (или снять, или сбросить 2FA) — прямым запросом к D1 через scripts/wrangler.mjs.
// Скрытых бэкдоров в коде нет: флаг users.is_admin ставится только так.
//
//   node scripts/make-admin.mjs <телефон|email> [--remote]      — сделать админом (по умолчанию локальная БД)
//   node scripts/make-admin.mjs tg:<telegram_id> [--remote]     — найти по Telegram-идентификатору (только цифры)
//   node scripts/make-admin.mjs id:<users.id> [--remote]        — найти по id пользователя (A-Z a-z 0-9 _ -)
//   node scripts/make-admin.mjs --list-telegram [--remote]      — показать пользователей с привязанным Telegram
//                                                                 (id, имя, telegram id, is_admin); ничего не меняет
//   node scripts/make-admin.mjs <телефон|email> --revoke [--remote]    — снять флаг, закрыть сеансы админки
//   node scripts/make-admin.mjs <телефон|email> --reset-2fa [--remote] — сбросить 2FA (потерян телефон и резервные коды)
//
// Вход в админку (root.qr2.uz) — по телефону и паролю или через Telegram (у админа должна быть привязка), затем 2FA. Значения проверяются строго
// (телефон — только цифры, email — без кавычек), поэтому подстановка в SQL безопасна.
import { wrangler } from './wrangler.mjs';

const args = process.argv.slice(2);
const who = args.find((a) => !a.startsWith('--'));
const remote = args.includes('--remote');
const listTg = args.includes('--list-telegram');
const revoke = args.includes('--revoke');
const reset = args.includes('--reset-2fa');
if (!who && !listTg) {
  console.error('usage: node scripts/make-admin.mjs <+998XXXXXXXXX | email | tg:<id> | id:<user id>> [--remote] [--revoke | --reset-2fa]\n       node scripts/make-admin.mjs --list-telegram [--remote]');
  process.exit(2);
}

function d1(sql) {
  const out = wrangler(['d1', 'execute', 'qr2-uz', remote ? '--remote' : '--local', '--json', '--command', `"${sql}"`], { capture: true });
  const json = JSON.parse(out.slice(out.indexOf('[')));
  return json[0]?.results ?? [];
}

if (listTg) {
  const rows = d1("select u.id, u.name, i.subject as telegram_id, u.is_admin, u.blocked_at is not null as blocked from auth_identities i join users u on u.id = i.user_id where i.provider = 'telegram' order by u.created_at");
  if (!rows.length) console.log('Пользователей с Telegram нет.');
  for (const r of rows) console.log(`${r.id}	${r.name || '(без имени)'}	tg:${r.telegram_id}	is_admin=${r.is_admin}${r.blocked ? '	BLOCKED' : ''}`);
  process.exit(0);
}

let where;
const digits = who.replace(/\D/g, '');
const phone = digits.length === 9 ? '998' + digits : digits;
if (who.startsWith('tg:')) {
  const tg = who.slice(3);
  if (!/^\d{1,20}$/.test(tg)) throw new Error('tg:<telegram_id> — только цифры: ' + who);
  where = `id in (select user_id from auth_identities where provider = 'telegram' and subject = '${tg}')`;
} else if (who.startsWith('id:')) {
  const uid = who.slice(3);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(uid)) throw new Error('id:<users.id> — только A-Z a-z 0-9 _ -: ' + who);
  where = `id = '${uid}'`;
} else if (/^998\d{9}$/.test(phone) && !who.includes('@')) {
  where = `phone = '${phone}' or id in (select user_id from auth_identities where provider = 'phone' and subject = '${phone}')`;
} else {
  const email = who.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) throw new Error('не похоже на телефон +998XXXXXXXXX, email, tg:<id> или id:<user id>: ' + who);
  where = `email = '${email}' or id in (select user_id from auth_identities where email = '${email}' or (provider = 'email' and subject = '${email}'))`;
}

const found = d1(`select id, name, phone, email, is_admin, password_hash is not null as has_password, blocked_at from users where ${where}`);
if (!found.length) throw new Error(`пользователь не найден (${remote ? 'прод' : 'локальная БД'}): сначала зарегистрируйтесь на сайте`);
if (found.length > 1) throw new Error('нашлось несколько аккаунтов — укажите телефон: ' + found.map((u) => u.id).join(', '));
const u = found[0];
if (!/^[A-Za-z0-9_-]+$/.test(u.id)) throw new Error('unexpected user id');
const label = `${u.name || '(без имени)'} ${u.phone ? '+' + u.phone : ''} ${u.email || ''}`.trim();

if (revoke) {
  d1(`update users set is_admin = 0 where id = '${u.id}'; delete from sessions where user_id = '${u.id}' and kind = 'admin'`);
  console.log(`Флаг админа снят: ${label}`);
} else if (reset) {
  d1(`delete from admin_backup_codes where user_id = '${u.id}'; delete from admin_totp where user_id = '${u.id}'; delete from sessions where user_id = '${u.id}' and kind = 'admin'`);
  console.log(`2FA сброшена: ${label}. При следующем входе в админку — настройка заново.`);
} else {
  d1(`update users set is_admin = 1 where id = '${u.id}'`);
  console.log(`Админ: ${label}`);
  if (u.blocked_at) console.warn('Внимание: аккаунт заблокирован — войти не получится.');
  if ((!u.phone || !u.has_password) && !who.startsWith('tg:')) console.warn('Внимание: вход по паролю невозможен (нет телефона/пароля); остаётся вход через Telegram, если он привязан.');
  console.log(`Вход: ${remote ? 'https://root.qr2.uz' : 'http://root.localhost:5197'} → телефон и пароль или «Войти через Telegram» → настройка 2FA.`);
}
