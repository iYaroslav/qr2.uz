// Скриншоты ключевых экранов через общий shot.mjs + проверка «мусора» (выделение, drag картинок, tap-highlight).
// node scripts/shots.mjs <base-url> <out-dir>   (вход: env QR2_PHONE, QR2_PASSWORD; ссылка для статистики — первая по кликам)
import fs from 'node:fs';
import { launch } from 'file:///C:/Users/Windows 11/Documents/scripts/shot.mjs';

const base = process.argv[2] || 'https://qr2.uz';
const out = process.argv[3] || 'C:/Users/Windows 11/Documents/RemoteControl/runtime/shots/qr2';
const phone = process.env.QR2_PHONE, password = process.env.QR2_PASSWORD;
if (!phone || !password) throw new Error('set QR2_PHONE and QR2_PASSWORD');
fs.mkdirSync(out, { recursive: true });

const CHECK = `(() => {
  const cs = getComputedStyle(document.body);
  const imgs = [...document.images];
  const p = document.querySelector('p, h1, span');
  return {
    userSelect: getComputedStyle(p || document.body).userSelect || cs.webkitUserSelect,
    tapHighlight: getComputedStyle(document.documentElement).webkitTapHighlightColor,
    touchCallout: getComputedStyle(document.documentElement).webkitTouchCallout,
    imgs: imgs.length,
    imgsDraggable: imgs.filter((i) => i.draggable).length,
    inputSelect: (() => { const i = document.querySelector('input'); return i ? getComputedStyle(i).userSelect : 'n/a'; })(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
})()`;

const b = await launch();
const report = [];
const sizes = [{ tag: 'phone', width: 390, height: 844, dpr: 2, mobile: true }, { tag: 'desktop', width: 1440, height: 900, dpr: 1, mobile: false }];
for (const sz of sizes) for (const theme of ['light', 'dark']) {
  const p = await b.newPage({ width: sz.width, height: sz.height, dpr: sz.dpr, mobile: sz.mobile, theme });
  const tag = `${sz.tag}-${theme}`;
  await p.goto(base + '/', { waitFor: '#root .logo' });
  await p.shot(`${out}/landing-${tag}.png`, { full: true });
  report.push({ page: 'landing', tag, ...(await p.eval(CHECK)) });
  const st = await p.eval(`fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: ${JSON.stringify(phone)}, password: ${JSON.stringify(password)} }) }).then((r) => r.status)`);
  if (st !== 200) throw new Error('login failed: ' + st);
  const top = await p.eval(`fetch('/api/links?sort=clicks&pageSize=1').then((r) => r.json()).then((j) => j.items[0] && j.items[0].id)`);
  if (!top) throw new Error('no links in account');
  await p.goto(base + '/app', { waitFor: '.content .kpi, .content .card' });
  await p.eval('new Promise((r) => setTimeout(r, 800))');
  await p.shot(`${out}/dashboard-${tag}.png`, { full: true });
  report.push({ page: 'dashboard', tag, ...(await p.eval(CHECK)) });
  await p.goto(`${base}/app/links/${top}`, { waitFor: '.content .card' });
  await p.eval('new Promise((r) => setTimeout(r, 800))');
  await p.shot(`${out}/stats-${tag}.png`, { full: true });
  report.push({ page: 'stats', tag, ...(await p.eval(CHECK)) });
  await p.goto(`${base}/app/links/${top}/edit`, { waitFor: '.content input' });
  await p.eval('new Promise((r) => setTimeout(r, 800))');
  await p.shot(`${out}/editor-${tag}.png`, { full: true });
  report.push({ page: 'editor', tag, ...(await p.eval(CHECK)) });
  if (p.errors.length) report.push({ tag, errors: p.errors });
  await p.close();
}
await b.close();
fs.writeFileSync(`${out}/checks.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
