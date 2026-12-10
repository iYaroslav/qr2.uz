#!/usr/bin/env node
// Сборка знака QR2.uz: favicon, иконки приложения, brand/*.svg и React-данные знака из одной геометрии.
//
//   node scripts/brand/build-icons.mjs
//
// Знак — синяя плитка #2357C9 с настоящим QR (https://qr2.uz, версия 4, 33×33, ECC H, маска 5),
// в центре которого белая плашка с вырезанной «2» 9×15 модулей. Матрица ниже снята с icon-mark.svg
// дизайнера (design-import 2026-12-10-qr2-v01, генератор _qrround.build(4, 5, '9x15', 0, 0, 1)),
// модули скруглены так же (roundedPath, k = 0.5). Это тот же знак, что в логотипе на OG-превью.
// Знак одинаковый в светлой и тёмной теме.
//
// На 48 px и меньше QR превращается в кашу, поэтому там упрощённый вариант того же знака:
// 3 глаза по углам, крупнее плашка с «2» по центру, немного модулей из той же матрицы.
// 32 и 16 px нарисованы по пикселям (без сглаживания), 48 px — модули 2 px со скруглением.
//
// Пишет: src/web/components/brand-mark.ts, src/web/public/{favicon.svg,favicon.ico,favicon-*.png,
// icon-192.png,icon-512.png,icon-maskable-512.png,apple-touch-icon.png,logo-a-*.svg},
// src/web/public/brand/{icon-mark*.svg,logo-a-*.svg}, brand/icon-512.png.
// Растр — sharp (librsvg), он уже есть в node_modules.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = join(ROOT, 'src/web/public');
const BLUE = '#2357C9';
const ON = '#FFFFFF';
const LIGHT = { fg: '#0A0A0B', muted: '#5F5F68' };
const DARK = { fg: '#F4F4F5', muted: '#A1A1AA' };
const ROUND_K = 0.5; // радиус скругления модуля, доля модуля
const PAD = 3; // синие поля вокруг кода, модулей (меньше 3 нельзя — перестаёт читаться)
const RADIUS = 0.18; // скругление плитки, доля стороны

// prettier-ignore
const REAL = [
  '#######.##.#..#.#.##.##.#.#######',
  '#.....#...#.#.....#.....#.#.....#',
  '#.###.#.#...#.####...#.##.#.###.#',
  '#.###.#...#.##..#####.###.#.###.#',
  '#.###.#.#.#..##.##........#.###.#',
  '#.....#..#.#.........####.#.....#',
  '#######.#.#.#.#.#.#.#.#.#.#######',
  '........##....#....###.#.........',
  '.....##....#############..#.#.#.#',
  '#.##.#.#.#####.....####.##.###.#.',
  '#.###.###.###.......##...###...#.',
  '.##..#..##.#...###...##.#.##.#.#.',
  '..#.######.#..#####..####.#.#####',
  '..###..#..##..#####..##.###...#.#',
  '.##.#.#.#..#######...##.#....###.',
  '#.##...##..######...##.####.#.#..',
  '###.####.#.#####...###.#...#.####',
  '##..#..###.####...####.###.##....',
  '..#..##.######...#####.#...#.##..',
  '.#.##....#.##...######.##.#####.#',
  '.##...#.##.#...########..#####.##',
  '#...##.....#..#########.#.#.#.###',
  '#..#..######.........#.....##....',
  '#.........##.........##.#.....##.',
  '##...##...###################..##',
  '........#..##.##...####.#...#.###',
  '#######....#.##.#.#...#.#.#.####.',
  '#.....#.#....##.#....####...#.##.',
  '#.###.#..######....#.############',
  '#.###.#....#.#...#.#.....#.###...',
  '#.###.#..#.#..#....###......##.##',
  '#.....#......######.#..#.#...#...',
  '#######..#####..#.#.######....##.',
].map((r) => [...r].map((c) => c === '#'));

const num = (v) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};

/** Объединение модулей: выпуклые углы скруглены, вогнутые стыки залиты (порт qrround.rounded_path). */
function roundedPath(m, x0, y0, s, k = ROUND_K) {
  const N = m.length;
  const r = s * k;
  const on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y][x];
  const f = num;
  const out = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const X = x0 + x * s;
      const Y = y0 + y * s;
      if (on(x, y)) {
        const tl = !on(x - 1, y) && !on(x, y - 1) ? r : 0;
        const tr = !on(x + 1, y) && !on(x, y - 1) ? r : 0;
        const br = !on(x + 1, y) && !on(x, y + 1) ? r : 0;
        const bl = !on(x - 1, y) && !on(x, y + 1) ? r : 0;
        let p = `M${f(X + tl)} ${f(Y)}H${f(X + s - tr)}`;
        if (tr) p += `A${f(tr)} ${f(tr)} 0 0 1 ${f(X + s)} ${f(Y + tr)}`;
        p += `V${f(Y + s - br)}`;
        if (br) p += `A${f(br)} ${f(br)} 0 0 1 ${f(X + s - br)} ${f(Y + s)}`;
        p += `H${f(X + bl)}`;
        if (bl) p += `A${f(bl)} ${f(bl)} 0 0 1 ${f(X)} ${f(Y + s - bl)}`;
        p += `V${f(Y + tl)}`;
        if (tl) p += `A${f(tl)} ${f(tl)} 0 0 1 ${f(X + tl)} ${f(Y)}`;
        out.push(p + 'Z');
      } else {
        for (const [cx, cy, ix, iy] of [[X, Y, 1, 1], [X + s, Y, -1, 1], [X + s, Y + s, -1, -1], [X, Y + s, 1, -1]]) {
          const nx = ix === 1 ? x - 1 : x + 1;
          const ny = iy === 1 ? y - 1 : y + 1;
          if (on(nx, y) && on(x, ny) && on(nx, ny)) {
            const sweep = ix * iy > 0 ? 0 : 1;
            out.push(`M${f(cx)} ${f(cy)}L${f(cx + ix * r)} ${f(cy)}A${f(r)} ${f(r)} 0 0 ${sweep} ${f(cx)} ${f(cy + iy * r)}Z`);
          }
        }
      }
    }
  }
  return out.join('');
}

/** Квадратные модули без сглаживания (для 16/32 px). */
const squarePath = (m, x0, y0, s) =>
  m.flatMap((row, y) => row.map((v, x) => (v ? `M${num(x0 + x * s)} ${num(y0 + y * s)}h${num(s)}v${num(s)}h${num(-s)}z` : ''))).join('');

const svgDoc = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${num(w)}" height="${num(h)}" viewBox="0 0 ${num(w)} ${num(h)}">${body}</svg>\n`;

/** Основной знак (настоящий QR) в квадрате S. full — синий фон на весь квадрат (iOS, maskable); scale — доля под плитку/код. */
function markBody(S, { full = false, scale = 1, radius = RADIUS, x = 0, y = 0 } = {}) {
  const N = REAL.length;
  const inner = S * scale;
  const o = (S - inner) / 2;
  const m = inner / (N + 2 * PAD);
  const bg = full
    ? `<rect x="${num(x)}" y="${num(y)}" width="${num(S)}" height="${num(S)}" fill="${BLUE}"/>`
    : `<rect x="${num(x + o)}" y="${num(y + o)}" width="${num(inner)}" height="${num(inner)}" rx="${num(inner * radius)}" fill="${BLUE}"/>`;
  return bg + `<path d="${roundedPath(REAL, x + o + PAD * m, y + o + PAD * m, m)}" fill="${ON}"/>`;
}

// ---------- упрощённые варианты для 16/32/48 px ----------
const grid = (n) => Array.from({ length: n }, () => Array(n).fill(false));
function putFinder(g, fx, fy, size) {
  // кольцо + «глаз»: 7 → 7:5:3, 5 → 5:3:1
  const e = size === 7 ? [2, 4] : [2, 2];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const ring = x === 0 || y === 0 || x === size - 1 || y === size - 1;
    const eye = x >= e[0] && x <= e[1] && y >= e[0] && y <= e[1];
    g[fy + y][fx + x] = ring || eye;
  }
}
function putPlate(g, px, py, glyph) {
  // белая плашка (глиф + поле 1 модуль) с вырезанной «2», как в основном знаке
  const gh = glyph.length;
  const gw = glyph[0].length;
  for (let y = 0; y < gh + 2; y++) for (let x = 0; x < gw + 2; x++) {
    const inGlyph = x >= 1 && y >= 1 && x <= gw && y <= gh && glyph[y - 1][x - 1] === '#';
    g[py + y][px + x] = !inGlyph;
  }
}
/** Данные из настоящей матрицы, ужатые до n×n выбрасыванием центральных строк/столбцов (их всё равно закрывает плашка). */
function realData(n) {
  const cut = REAL.length - n;
  const lo = Math.floor((n - 0) / 2);
  const map = (t) => (t < lo ? t : t + cut);
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => REAL[map(y)][map(x)]));
}
function clearRect(g, x0, y0, w, h) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (g[y] && x < g.length) g[y][x] = false;
}

// «2» для мелких размеров
const G2_16 = ['.##.', '#..#', '...#', '...#', '..#.', '.#..', '#...', '####'];
const G2_32 = ['.######.', '########', '##....##', '......##', '.....###', '....###.', '...###..', '..###...', '.###....', '###.....', '########', '########'];
const G2_48 = ['.####.', '##..##', '....##', '...##.', '..##..', '.##...', '##....', '######'];

function small16() {
  // 16 px: без данных — три глаза 3×3 и плашка с «2»
  const g = grid(14); // поле 1 px
  for (const [fx, fy] of [[0, 0], [11, 0], [0, 11]]) for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g[fy + y][fx + x] = true;
  putPlate(g, 4, 2, G2_16); // 6×10, по центру
  return svgDoc(16, 16, `<rect width="16" height="16" rx="3" fill="${BLUE}"/><path d="${squarePath(g, 1, 1, 1)}" fill="${ON}" shape-rendering="crispEdges"/>`);
}
function small32() {
  // 32 px: модуль 1 px, 28×28 из настоящей матрицы, глаза 7×7, плашка 10×14 по центру
  const n = 28;
  const g = realData(n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // данные пореже: на 1 px полная плотность сливается в серый шум
    if (g[y][x] && (x + y) % 2 === 1) g[y][x] = false;
  }
  for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) { clearRect(g, fx - 1, fy - 1, 9, 9); putFinder(g, fx, fy, 7); }
  clearRect(g, 8, 6, 12, 16);
  putPlate(g, 9, 7, G2_32);
  return svgDoc(32, 32, `<rect width="32" height="32" rx="6" fill="${BLUE}"/><path d="${squarePath(g, 2, 2, 1)}" fill="${ON}" shape-rendering="crispEdges"/>`);
}
function small48() {
  // 48 px: модуль 2 px, 22×22 из настоящей матрицы, скругление как у основного знака
  const n = 22;
  const g = realData(n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x] && (x + y) % 2 === 1) g[y][x] = false;
  for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) { clearRect(g, fx - 1, fy - 1, 9, 9); putFinder(g, fx, fy, 7); }
  clearRect(g, 6, 5, 10, 12);
  putPlate(g, 7, 6, G2_48);
  return svgDoc(48, 48, `<rect width="48" height="48" rx="${num(48 * RADIUS)}" fill="${BLUE}"/><path d="${roundedPath(g, 2, 2, 2)}" fill="${ON}"/>`);
}

// ---------- логотип: «QR» + знак + «.uz» (контуры Rubik из логотипа дизайнера) ----------
function logo(theme) {
  const src = readFileSync(join(PUB, 'brand/logo-a-light.svg'), 'utf8');
  const mm = src.match(/^<svg[^>]*width="([\d.]+)" height="([\d.]+)"[^>]*>(<path d="[^"]+") fill="[^"]+"\/><g transform="translate\(([\d.]+),([\d.]+)\)"><rect [^>]*width="([\d.]+)"[^]*?<\/g>(<path d="[^"]+") fill="[^"]+"\/><\/svg>/);
  if (!mm) throw new Error('logo-a-light.svg: неожиданная структура');
  const [, W, H, qr, tx, ty, th, uz] = mm;
  return svgDoc(+W, +H, `${qr} fill="${theme.fg}"/><g transform="translate(${tx},${ty})">${markBody(+th)}</g>${uz} fill="${theme.muted}"/>`);
}

// ---------- ICO (PNG внутри) ----------
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.buf)]);
}

const png = (svg, w, h = w, flatten) => {
  let s = sharp(Buffer.from(svg), { density: 72 }).resize(w, h);
  if (flatten) s = s.flatten({ background: flatten });
  return s.png({ compressionLevel: 9, palette: false }).toBuffer();
};
const write = (rel, data) => {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, data);
  console.log('  ' + rel);
};

// React: один компонент знака рисует эту геометрию (viewBox в модулях: 39×39).
const VB = REAL.length + 2 * PAD;
write('src/web/components/brand-mark.ts',
  '// Сгенерировано scripts/brand/build-icons.mjs — не править руками.\n' +
  '// Знак QR2.uz: синяя плитка с настоящим QR (https://qr2.uz) и «2» в центре; viewBox в модулях.\n' +
  `export const MARK_VIEWBOX = ${VB};\n` +
  `export const MARK_RADIUS = ${num(VB * RADIUS)};\n` +
  `export const MARK_BLUE = '${BLUE}';\n` +
  `export const MARK_PATH = '${roundedPath(REAL, PAD, PAD, 1)}';\n`);

const mark512 = svgDoc(512, 512, markBody(512));
write('src/web/public/brand/icon-mark.svg', mark512);
write('src/web/public/brand/icon-mark-dark.svg', mark512); // тот же синий знак и в тёмной теме
for (const [name, theme] of [['light', LIGHT], ['dark', DARK]]) {
  const s = logo(theme);
  write(`src/web/public/brand/logo-a-${name}.svg`, s);
  write(`src/web/public/logo-a-${name}.svg`, s);
}

const sv16 = small16(), sv32 = small32(), sv48 = small48();
write('src/web/public/favicon.svg', sv32);
const f16 = await png(sv16, 16), f32 = await png(sv32, 32), f48 = await png(sv48, 48);
write('src/web/public/favicon-16x16.png', f16);
write('src/web/public/favicon-32x32.png', f32);
write('src/web/public/favicon-48x48.png', f48);
write('src/web/public/favicon.ico', ico([{ size: 16, buf: f16 }, { size: 32, buf: f32 }, { size: 48, buf: f48 }]));

const i512 = await png(mark512, 512);
write('src/web/public/icon-192.png', await png(mark512, 192));
write('src/web/public/icon-512.png', i512);
write('brand/icon-512.png', i512);
// maskable: синий во весь квадрат, код внутри безопасного круга (80 %): сторона кода ≤ 0.8/√2 ≈ 0.566
write('src/web/public/icon-maskable-512.png', await png(svgDoc(512, 512, markBody(512, { full: true, scale: 0.62 })), 512));
// iOS скругляет сам и не любит прозрачность
write('src/web/public/apple-touch-icon.png', await png(svgDoc(180, 180, markBody(180, { full: true, scale: 0.94 })), 180, 180, BLUE));

if (process.argv.includes('--sheet')) {
  // сводка для проверки глазами: favicon 16/32/48 (×1 и ×4), 192, 512, maskable — на светлом и тёмном фоне
  const out = process.argv[process.argv.indexOf('--sheet') + 1];
  const items = [
    ['16', 'favicon-16x16.png', 16], ['16 ×4', 'favicon-16x16.png', 64], ['32', 'favicon-32x32.png', 32], ['32 ×4', 'favicon-32x32.png', 128],
    ['48', 'favicon-48x48.png', 48], ['48 ×3', 'favicon-48x48.png', 144], ['192', 'icon-192.png', 192], ['512 ½', 'icon-512.png', 256],
    ['maskable ½', 'icon-maskable-512.png', 256], ['apple 180', 'apple-touch-icon.png', 180],
  ];
  const rowH = 300;
  const W = items.reduce((a, [, , s]) => a + s + 40, 40);
  const comps = [];
  const labels = [];
  for (const [ri, bg, fg] of [[0, '#FAFAFA', '#0A0A0B'], [1, '#0B0B0D', '#F4F4F5']]) {
    let x = 40;
    for (const [label, file, s] of items) {
      const buf = await sharp(join(PUB, file)).resize(s, s, { kernel: label.includes('×') ? 'nearest' : 'lanczos3' }).png().toBuffer();
      const top = ri * rowH + 40 + (220 - s) / 2;
      comps.push({ input: buf, left: x, top: Math.round(top) });
      labels.push(`<text x="${x}" y="${ri * rowH + 285}" font-family="Segoe UI, Arial" font-size="16" fill="${fg}">${label}</text>`);
      x += s + 40;
    }
    labels.unshift(`<rect x="0" y="${ri * rowH}" width="${W}" height="${rowH}" fill="${bg}"/>`);
  }
  const base = await sharp(Buffer.from(svgDoc(W, rowH * 2, labels.join('')))).png().toBuffer();
  await sharp(base).composite(comps).png().toFile(out);
  console.log('  sheet → ' + out);
}
