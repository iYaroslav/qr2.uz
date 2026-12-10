// Скриншоты ключевых экранов через общий shot.mjs + проверка «мусора» (выделение, drag картинок, tap-highlight).
// node scripts/shots.mjs <base-url> <out-dir>   (вход: env QR2_PHONE, QR2_PASSWORD; ссылка для статистики — первая по кликам;
// QR2_PAGES=links,qr — только эти экраны, QR2_SIZES=phone-light,desktop-dark — только эти размеры/темы)
import fs from 'node:fs';
import { launch } from 'file:///C:/Users/Windows 11/Documents/scripts/shot.mjs';

const base = process.argv[2] || 'https://qr2.uz';
const out = process.argv[3] || 'C:/Users/Windows 11/Documents/RemoteControl/runtime/shots/qr2';
const phone = process.env.QR2_PHONE, password = process.env.QR2_PASSWORD;
if (!phone || !password) throw new Error('set QR2_PHONE and QR2_PASSWORD');
const only = process.env.QR2_PAGES ? process.env.QR2_PAGES.split(',') : null; // напр. QR2_PAGES=links,qr
const onlySizes = process.env.QR2_SIZES ? process.env.QR2_SIZES.split(',') : null; // phone-light,desktop-dark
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

// Во весь рост: растягиваем окно по высоте страницы (captureBeyondViewport даёт ложный resize и мобильную вёрстку).
async function tallShot(p, sz, file) {
  const h = await p.eval('document.documentElement.scrollHeight');
  await p.viewport({ height: Math.min(8000, Math.max(sz.height, h)) });
  await p.eval('new Promise((r) => setTimeout(r, 300))');
  await p.shot(file);
  await p.viewport({ height: sz.height });
}

const b = await launch();
const report = [];
const sizes = [{ tag: 'phone', width: 390, height: 844, dpr: 2, mobile: true }, { tag: 'desktop', width: 1440, height: 900, dpr: 1, mobile: false }];
for (const sz of sizes) for (const theme of ['light', 'dark']) {
  if (onlySizes && !onlySizes.includes(`${sz.tag}-${theme}`)) continue;
  const p = await b.newPage({ width: sz.width, height: sz.height, dpr: sz.dpr, mobile: sz.mobile, theme });
  const tag = `${sz.tag}-${theme}`;
  await p.goto(base + '/', { waitFor: '#root > *' });
  if (!only || only.includes('landing')) {
    report.push({ page: 'landing', tag, ...(await p.eval(CHECK)) });
    await tallShot(p, sz, `${out}/landing-${tag}.png`);
  }
  const st = await p.eval(`fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: ${JSON.stringify(phone)}, password: ${JSON.stringify(password)} }) }).then((r) => r.status)`);
  if (st !== 200) throw new Error('login failed: ' + st);
  const top = await p.eval(`fetch('/api/links?sort=clicks&pageSize=1').then((r) => r.json()).then((j) => j.items[0] && j.items[0].id)`);
  if (!top) throw new Error('no links in account');
  const PAGES = [
    ['dashboard', '/app', '.content .kpi, .content .card'],
    ['links', '/app/links', '.content .card'],
    ['stats', `/app/links/${top}`, '.content .card'],
    ['editor', `/app/links/${top}/edit`, '.content input'],
    ['new', '/app/links/new', '.content input'],
    ['qr', '/app/qr', '.content .card'],
    ['qr-editor', `/app/qr?edit=${top}`, '.content .tabs'],
  ].filter(([name]) => !only || only.includes(name));
  for (const [name, path, waitFor] of PAGES) {
    await p.goto(base + path, { waitFor });
    await p.eval('new Promise((r) => setTimeout(r, 900))');
    report.push({ page: name, tag, ...(await p.eval(CHECK)) });
    await tallShot(p, sz, `${out}/${name}-${tag}.png`);
  }
  if (p.errors.length) report.push({ tag, errors: p.errors });
  await p.close();
}
await b.close();
fs.writeFileSync(`${out}/checks.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
