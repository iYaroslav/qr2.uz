// Демо-данные ТОЛЬКО для локальной БД (wrangler dev --local): ссылки и ~N кликов за 30 дней.
// node scripts/seed-local.mjs +998901112233 [clicks=3000]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const phone = (process.argv[2] || '').replace(/\D/g, '');
const N = Number(process.argv[3] || 3000);
if (!/^998\d{9}$/.test(phone)) throw new Error('usage: node scripts/seed-local.mjs +998XXXXXXXXX [clicks]');

function d1(sqlOrFile, isFile = false) {
  const args = ['wrangler', 'd1', 'execute', 'qr2-uz', '--local', '--json', isFile ? '--file' : '--command', sqlOrFile];
  const r = spawnSync('npx', args.map((a) => (/\s/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)), { shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('d1 execute failed: ' + r.stderr + r.stdout);
  return JSON.parse(r.stdout);
}

const u = d1(`select id from users where phone = '${phone}'`)[0].results[0];
if (!u) throw new Error('user not found — зарегистрируйтесь в приложении с этим телефоном');
const now = Math.floor(Date.now() / 1000);
const LINKS = [
  ['menu-cafe', 'https://bahor.uz/menu.pdf', 'Меню чайханы — QR на столах', '["меню","офлайн"]', 0.32],
  ['sale-dec', 'https://dilnoza-shop.uz/aksiya/dekabr?utm_source=instagram&utm_medium=bio&utm_campaign=dec', 'Декабрьская распродажа', '["акция","instagram"]', 0.24],
  ['tg-bot', 'https://t.me/dilnoza_shop_bot', 'Telegram-бот заказов', '["telegram"]', 0.16],
  ['insta-bio', 'https://dilnoza-shop.uz/?utm_source=instagram', 'Instagram bio', '["instagram"]', 0.12],
  ['catalog26', 'https://dilnoza-shop.uz/files/catalog-2026.pdf', 'Каталог 2026', '["каталог"]', 0.09],
  ['n3wq8a', 'https://dilnoza-shop.uz/katalog/naushniki', 'Наушники', '[]', 0.07],
];
const ids = [];
let sql = '';
const suffix = process.argv[4] || (phone === '998901112233' ? '' : '-' + phone.slice(-4));
LINKS.forEach(([slug0, url, title, tags], i) => {
  const slug = slug0 + suffix;
  const id = 'seed' + i + phone.slice(-4);
  ids.push(id);
  const qr = i < 2 ? `'{"style":"brand","eyes":"rounded","fg":"#0a0a0b","bg":"#ffffff","name":"${title}"}'` : 'NULL';
  sql += `INSERT OR IGNORE INTO links (id,user_id,slug,slug_key,custom_slug,url,title,tags,qr,qr_at,clicks,created_at,updated_at,disabled,blocked) VALUES ('${id}','${u.id}','${slug}','${slug}',1,'${url}','${title}','${tags}',${qr},${i < 2 ? now - 86400 * 20 : 'NULL'},0,${now - 86400 * (40 - i * 6)},${now - 86400 * (40 - i * 6)},0,0);\n`;
});
const pick = (arr) => { let r = Math.random(), acc = 0; for (const [v, w] of arr) { acc += w; if (r < acc) return v; } return arr[arr.length - 1][0]; };
const REG = [['tc', .38], ['to', .11], ['sa', .09], ['fe', .08], ['an', .06], ['nm', .05], ['bu', .04], ['qa', .04], ['su', .03], ['xo', .03], ['na', .02], ['ji', .02], ['si', .015], ['kk', .015], ['abroad', .03]];
const CTRY = [['RU', .4], ['KZ', .25], ['TR', .15], ['US', .1], ['KR', .1]];
const DEV = [['mobile', .82], ['desktop', .14], ['tablet', .04]];
const OS = { mobile: [['android', .68], ['ios', .32]], tablet: [['android', .5], ['ios', .5]], desktop: [['windows', .78], ['macos', .15], ['linux', .07]] };
const BR = [['chrome', .46], ['telegram', .18], ['safari', .14], ['instagram', .1], ['yandex', .07], ['other', .05]];
const REF = [['', .42], ['instagram.com', .22], ['t.me', .18], ['google.com', .08], ['facebook.com', .05], ['olx.uz', .05]];
const linkW = LINKS.map((l, i) => [i, l[4]]);
const rows = [];
const counts = new Array(LINKS.length).fill(0);
for (let k = 0; k < N; k++) {
  const daysAgo = Math.floor(Math.pow(Math.random(), 1.3) * 30);
  const ts = now - daysAgo * 86400 - Math.floor(Math.random() * 86400);
  const d = new Date((ts + 5 * 3600) * 1000);
  const li = pick(linkW);
  counts[li]++;
  const dev = pick(DEV), region = pick(REG);
  const src = li < 2 && Math.random() < 0.45 ? 'qr' : 'link';
  rows.push(`('${ids[li]}','${u.id}',${ts},'${d.toISOString().slice(0, 10)}',${d.getUTCHours()},'${src}','${region}','${region === 'abroad' ? pick(CTRY) : 'UZ'}','${dev}','${pick(OS[dev])}','${pick(BR)}','${src === 'qr' ? '' : pick(REF)}','v${Math.floor(Math.random() * N * 0.65)}')`);
}
for (let i = 0; i < rows.length; i += 400) sql += `INSERT INTO clicks (link_id,user_id,ts,day,hour,source,region,country,device,os,browser,referrer,visitor) VALUES ${rows.slice(i, i + 400).join(',')};\n`;
ids.forEach((id, i) => { sql += `UPDATE links SET clicks = clicks + ${counts[i]} WHERE id = '${id}';\n`; });
sql += `UPDATE users SET plan = 'start', plan_until = ${now + 86400 * 30}, company = 'Dilnoza Trade' WHERE id = '${u.id}';\n`;
const f = path.join(os.tmpdir(), 'qr2-seed.sql');
fs.writeFileSync(f, sql);
d1(f, true);
console.log(`seeded ${LINKS.length} links, ${N} clicks for ${phone} (plan → start)`);
