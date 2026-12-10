// Генерация QR на клиенте: матрица — qrcode-generator, отрисовка — стили прототипа
// (фирменный: слитые модули, внешние углы r=0.5, внутренние заполнены; квадраты; точки).
import qrcode from 'qrcode-generator';
import type { QrConfig } from './api';

export type QrStyle = 'brand' | 'square' | 'dots';
export type EyeStyle = 'rounded' | 'square' | 'circle';

export interface QrOpts { style: QrStyle; eyes: EyeStyle; fg: string; bg: string; eye: string; logo: boolean; frame: boolean; caption: string }

export const QR_DEFAULTS: QrOpts = { style: 'brand', eyes: 'rounded', fg: '#0a0a0b', bg: '#ffffff', eye: '', logo: false, frame: false, caption: 'Сканируй' };

export function qrOpts(c: QrConfig | null | undefined): QrOpts {
  return { ...QR_DEFAULTS, ...(c || {}) } as QrOpts;
}

const Q = 2; // тихая зона в модулях (минимум для сканеров с рамкой — 2, без рамки фон белый всё равно)
const f = (n: number) => Math.round(n * 1000) / 1000;

export interface QrGeom { n: number; total: number; data: string; eyesOuter: string; eyesInner: string; logoBox: number }

function rr(x: number, y: number, w: number, h: number, r: number): string {
  if (!r) return `M${x} ${y}h${w}v${h}h${-w}z`;
  return `M${f(x + r)} ${y}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${f(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${f(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}

export function qrGeom(text: string, o: Pick<QrOpts, 'style' | 'eyes' | 'logo'>): QrGeom {
  const qr = qrcode(0, o.logo ? 'H' : 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const N = qr.getModuleCount();
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
  // логотип ≈ 22 % стороны, нечётное число модулей по центру
  let lb = Math.round(N * 0.22);
  if (lb % 2 === 0) lb += 1;
  const l0 = (N - lb) / 2;
  const inLogo = (x: number, y: number) => o.logo && x >= l0 - 0.5 && x < l0 + lb - 0.5 && y >= l0 - 0.5 && y < l0 + lb - 0.5;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && !finder(x, y) && !inLogo(x, y) && qr.isDark(y, x);
  let d = '';
  if (o.style === 'brand') {
    const r = 0.5;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = x + Q, Y = y + Q;
      if (on(x, y)) {
        const tl = !on(x - 1, y) && !on(x, y - 1) ? r : 0, tr = !on(x + 1, y) && !on(x, y - 1) ? r : 0;
        const br = !on(x + 1, y) && !on(x, y + 1) ? r : 0, bl = !on(x - 1, y) && !on(x, y + 1) ? r : 0;
        d += `M${f(X + tl)} ${Y}H${f(X + 1 - tr)}${tr ? `A${r} ${r} 0 0 1 ${X + 1} ${f(Y + tr)}` : ''}V${f(Y + 1 - br)}${br ? `A${r} ${r} 0 0 1 ${f(X + 1 - br)} ${Y + 1}` : ''}H${f(X + bl)}${bl ? `A${r} ${r} 0 0 1 ${X} ${f(Y + 1 - bl)}` : ''}V${f(Y + tl)}${tl ? `A${r} ${r} 0 0 1 ${f(X + tl)} ${Y}` : ''}Z`;
      } else if (!finder(x, y) && !inLogo(x, y)) {
        // внутренние углы: светлый модуль, окружённый тёмными по двум сторонам и диагонали
        for (const [cx, cy, sx, sy] of [[X, Y, 1, 1], [X + 1, Y, -1, 1], [X + 1, Y + 1, -1, -1], [X, Y + 1, 1, -1]] as const) {
          const nx = sx === 1 ? x - 1 : x + 1, ny = sy === 1 ? y - 1 : y + 1;
          if (on(nx, y) && on(x, ny) && on(nx, ny)) d += `M${cx} ${cy}L${f(cx + sx * r)} ${cy}A${r} ${r} 0 0 ${sx * sy > 0 ? 0 : 1} ${cx} ${f(cy + sy * r)}Z`;
        }
      }
    }
  } else {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!on(x, y)) continue;
      const X = x + Q, Y = y + Q;
      d += o.style === 'dots' ? `M${f(X + 0.08)} ${f(Y + 0.5)}a.42 .42 0 1 0 .84 0a.42 .42 0 1 0 -.84 0z` : `M${X} ${Y}h1v1h-1z`;
    }
  }
  const R = o.eyes === 'circle' ? [3.5, 2.5, 1.5] : o.eyes === 'rounded' ? [2, 1.4, 0.8] : [0, 0, 0];
  let outer = '', inner = '';
  for (const [ox, oy] of [[0, 0], [N - 7, 0], [0, N - 7]]) {
    const X = ox + Q, Y = oy + Q;
    outer += rr(X, Y, 7, 7, R[0]) + rr(X + 1, Y + 1, 5, 5, R[1]);
    inner += rr(X + 2, Y + 2, 3, 3, R[2]);
  }
  return { n: N, total: N + 2 * Q, data: d, eyesOuter: outer, eyesInner: inner, logoBox: lb };
}

/** Относительная яркость и контраст по WCAG. */
function lum(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const v = parseInt(m[1], 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export function contrast(a: string, b: string): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const isInverted = (fg: string, bg: string) => lum(fg) > lum(bg);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** Самостоятельный SVG (для скачивания и печати). px — сторона квадрата QR. */
export function qrSvg(text: string, o: QrOpts, px = 1024): string {
  const g = qrGeom(text, o);
  const u = px / g.total; // пикселей на модуль
  const pad = o.frame ? Math.round(px / 24) : 0;
  const capH = o.frame ? Math.round(px / 14) + 2 * Math.round(px / 20) : 0;
  const W = px + 2 * pad, H = px + pad + capH;
  const eye = o.eye || o.fg;
  const lp = g.logoBox * u;
  const lx = pad + px / 2 - lp / 2, ly = pad + px / 2 - lp / 2;
  const logo = o.logo
    ? `<rect x="${f(lx)}" y="${f(ly)}" width="${f(lp)}" height="${f(lp)}" fill="${o.bg}"/><rect x="${f(lx + lp * 0.07)}" y="${f(ly + lp * 0.07)}" width="${f(lp * 0.86)}" height="${f(lp * 0.86)}" rx="${f(lp * 0.08)}" fill="${o.fg}"/><text x="${f(pad + px / 2)}" y="${f(ly + lp / 2)}" fill="${o.bg}" font-family="JetBrains Mono, ui-monospace, monospace" font-weight="600" font-size="${f(lp * 0.3)}" text-anchor="middle" dominant-baseline="central">qr2</text>`
    : '';
  const cap = o.frame
    ? `<text x="${f(W / 2)}" y="${f(pad + px + capH / 2)}" fill="${o.bg}" font-family="Inter, system-ui, sans-serif" font-weight="600" letter-spacing="${f(px / 14 * 0.04)}" font-size="${Math.round(px / 14)}" text-anchor="middle" dominant-baseline="central">${esc(o.caption)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
    + (o.frame ? `<rect width="${W}" height="${H}" rx="${f(px / 30)}" fill="${o.fg}"/>` : '')
    + `<rect x="${pad}" y="${pad}" width="${px}" height="${px}" rx="${o.frame ? f(px / 60) : 0}" fill="${o.bg}"/>`
    + `<g transform="translate(${pad} ${pad}) scale(${f(u)})"><path d="${g.data}" fill="${o.fg}"/><path d="${g.eyesOuter}" fill="${eye}" fill-rule="evenodd"/><path d="${g.eyesInner}" fill="${eye}"/></g>`
    + logo + cap + '</svg>';
}

export async function qrPng(text: string, o: QrOpts, px = 1024): Promise<Blob> {
  const svg = qrSvg(text, o, px);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('svg render failed')); img.src = url; });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Текст QR: короткая ссылка с меткой источника — сканы считаются отдельно от кликов. */
export const qrText = (shortUrl: string) => shortUrl + '?qr';
