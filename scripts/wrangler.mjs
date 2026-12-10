// Запуск wrangler с ключами Cloudflare из runtime/secrets/cloudflare.env (значения не печатаются и не пишутся на диск).
// Использование: node scripts/wrangler.mjs <аргументы wrangler>
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

export const SECRETS = process.env.QR2_CF_ENV || 'C:/Users/Windows 11/Documents/RemoteControl/runtime/secrets/cloudflare.env';

export function cfEnv() {
  const text = fs.readFileSync(SECRETS, 'utf8');
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf('=');
    if (i > 0 && !line.trimStart().startsWith('#')) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  for (const k of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) if (!env[k]) throw new Error(`${k} missing in ${SECRETS}`);
  return { CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID };
}

export function wrangler(args, opts = {}) {
  const r = spawnSync('npx', ['wrangler', ...args], { stdio: [opts.input !== undefined ? 'pipe' : 'inherit', opts.capture ? 'pipe' : 'inherit', 'inherit'], shell: true, env: { ...process.env, ...cfEnv(), WRANGLER_SEND_METRICS: 'false' }, input: opts.input, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`wrangler ${args.join(' ')} failed with code ${r.status}`);
  return r.stdout;
}

import { fileURLToPath } from 'node:url';
import path from 'node:path';
if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  wrangler(process.argv.slice(2));
}
