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

console.log('\n▶ smoke https://' + HOST);
const check = async (path, want, method = 'GET') => {
  const r = await fetch(`https://${HOST}${path}`, { method, redirect: 'manual' });
  const ok = want.includes(r.status);
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${method} ${path} → ${r.status}`);
  if (!ok) throw new Error(`smoke ${path}: ${r.status}, want ${want}`);
  return r;
};
await check('/', [200]);
await check('/api/config', [200]);
await check('/login', [200]);
await check('/zz-no-such-link-zz', [404]);
await check('/api/me', [401]);
console.log('\nDone.');
