// Назначить админа (или снять, или сбросить 2FA) — прямым запросом к D1 через scripts/wrangler.mjs.
// Скрытых бэкдоров в коде нет: флаг users.is_admin ставится только так.
//
//   node scripts/make-admin.mjs <телефон|email> [--remote]      — сделать админом (по умолчанию локальная БД)
//   node scripts/make-admin.mjs <телефон|email> --revoke [--remote]    — снять флаг, закрыть сеансы админки
//   node scripts/make-admin.mjs <телефон|email> --reset-2fa [--remote] — сбросить 2FA (потерян телефон и резервные коды)
//
// Вход в админку (root.qr2.uz) — по телефону и паролю, затем 2FA. Значения проверяются строго
// (телефон — только цифры, email — без кавычек), поэтому подстановка в SQL безопасна.
import { wrangler } from './wrangler.mjs';

const args = process.argv.slice(2);
const who = args.find((a) => !a.startsWith('--'));
const remote = args.includes('--remote');
const revoke = args.includes('--revoke');
const reset = args.includes('--reset-2fa');
if (!who) {
  console.error('usage: node scripts/make-admin.mjs <+998XXXXXXXXX | email> [--remote] [--revoke | --reset-2fa]');
  process.exit(2);
}

let where;
const digits = who.replace(/\D/g, '');
const phone = digits.length === 9 ? '998' + digits : digits;
if (/^998\d{9}$/.test(phone) && !who.includes('@')) {
  where = `phone = '${phone}' or id in (select user_id from auth_identities where provider = 'phone' and subject = '${phone}')`;
} else {
  const email = who.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) throw new Error('не похоже на телефон +998XXXXXXXXX или email: ' + who);
  where = `email = '${email}' or id in (select user_id from auth_identities where email = '${email}' or (provider = 'email' and subject = '${email}'))`;
}

function d1(sql) {
  const out = wrangler(['d1', 'execute', 'qr2-uz', remote ? '--remote' : '--local', '--json', '--command', `"${sql}"`], { capture: true });
  const json = JSON.parse(out.slice(out.indexOf('[')));
  return json[0]?.results ?? [];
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
  if (!u.phone || !u.has_password) console.warn('Внимание: вход в админку — по телефону и паролю, а у аккаунта их нет. Зарегистрируйтесь по телефону с паролем.');
  console.log(`Вход: ${remote ? 'https://root.qr2.uz' : 'http://root.localhost:5197'} → телефон и пароль → настройка 2FA.`);
}
