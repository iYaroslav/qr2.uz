// Повторяемый деплой qr2.uz в Cloudflare: npm run deploy [-- --skip-tests]
// 1) тесты API  2) typecheck + сборка фронта  3) миграции D1 (remote)
// 4) секрет HASH_SECRET (создаётся один раз, значение нигде не печатается)  5) wrangler deploy  6) смоук прода.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { wrangler } from './wrangler.mjs';

const args = process.argv.slice(2);
const HOST = process.env.QR2_HOST || 'qr2.uz';

function run(cmd, a) {
  console.log(`\n▶ ${cmd} ${a.join(' ')}`);
  const r = spawnSync(cmd, a, { stdio: 'inherit', shell: true });
  if (r.status !== 0) throw new Error(`${cmd} ${a.join(' ')} failed (${r.status})`);
}

if (!args.includes('--skip-tests')) run('npx', ['vitest', 'run']);
run('npm', ['run', 'build']);

console.log('\n▶ D1 migrations (remote)');
wrangler(['d1', 'migrations', 'apply', 'qr2-uz', '--remote']);

console.log('\n▶ deploy');
wrangler(['deploy']);

// Секрет ставится после первого деплоя (воркер должен существовать); дальше он уже есть.
console.log('\n▶ secrets');
const list = JSON.parse(wrangler(['secret', 'list', '--format', 'json'], { capture: true }) || '[]');
if (!list.some((s) => s.name === 'HASH_SECRET')) {
  wrangler(['secret', 'put', 'HASH_SECRET'], { input: crypto.randomBytes(32).toString('base64url') + '\n', capture: true });
  console.log('HASH_SECRET created');
} else console.log('HASH_SECRET present');
// Ключ шифрования 2FA админки не создаём сами: его копия должна храниться у владельца (README, «Администрирование»).
if (!list.some((s) => s.name === 'ADMIN_TOTP_KEY')) console.warn('WARN ADMIN_TOTP_KEY is not set — admin 2FA setup returns 503 (node scripts/wrangler.mjs secret put ADMIN_TOTP_KEY)');
else console.log('ADMIN_TOTP_KEY present');

console.log('\n▶ smoke https://' + HOST);
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const check = async (path, want, method = 'GET', host = HOST, ua = BROWSER) => {
  const r = await fetch(`https://${host}${path}`, { method, redirect: 'manual', headers: { 'user-agent': ua } });
  const ok = want.includes(r.status);
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${method} ${host}${path}${ua === BROWSER ? '' : ' [' + ua.slice(0, 24) + ']'} → ${r.status}`);
  if (!ok) throw new Error(`smoke ${host}${path}: ${r.status}, want ${want}`);
  return r;
};
await check('/', [200]);
await check('/api/config', [200]);
await check('/login', [200]);
await check('/zz-no-such-link-zz', [404]);
await check('/api/me', [401]);
await check('/admin', [404]);
await check('/api/admin/reports', [404]);
await check('/', [200], 'GET', HOST, GOOGLEBOT);

// Админка на своём поддомене (сертификат нового custom domain может появиться не сразу — ждём до 5 минут).
const ADMIN = process.env.QR2_ADMIN_HOST || 'root.' + HOST;
for (let i = 0; ; i++) {
  try { await fetch(`https://${ADMIN}/robots.txt`, { headers: { 'user-agent': BROWSER } }); break; } catch (e) {
    if (i >= 30) throw new Error(`${ADMIN} unreachable: ${e.message}`);
    console.log(`… ${ADMIN} not ready yet (${e.cause?.code || e.message}), retry in 10 s`);
    await new Promise((r) => setTimeout(r, 10_000));
  }
}
const home = await check('/', [200], 'GET', ADMIN);
if (!(await home.text()).includes('noindex')) throw new Error('admin html without robots meta');
const xr = home.headers.get('x-robots-tag') || '';
console.log(`${xr.includes('noindex') ? 'OK  ' : 'FAIL'} x-robots-tag: ${xr}`);
if (!xr.includes('noindex')) throw new Error('admin x-robots-tag missing');
const robots = await (await check('/robots.txt', [200], 'GET', ADMIN)).text();
if (!robots.includes('Disallow: /')) throw new Error('admin robots.txt: ' + robots);
await check('/api/admin/reports', [401, 403], 'GET', ADMIN);
await check('/', [403], 'GET', ADMIN, GOOGLEBOT);
await check('/api/me', [404], 'GET', ADMIN);
console.log('\nDone.');
