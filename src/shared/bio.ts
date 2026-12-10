// Link-in-bio: черновик редактора (BioEditor) и публичный ответ GET /api/bio/:slug (страница Bio).
// Публикация превращает черновик в BioPublic: скрытые блоки убираются, адреса проверяются, соцсети собираются в одну строку.
import { slugProblem } from './slug';

export type BioKind = 'link' | 'head' | 'text' | 'social' | 'div';
export interface BioDraftBlock { id: string; k: BioKind; label: string; url: string; vis: boolean; ig: string; tg: string; yt: string }
export interface BioDraft { v: 1; name: string; bio: string; dark: boolean; color: number; serif: boolean; slug: string; seo: string; foot: boolean; blocks: BioDraftBlock[]; savedAt: number }

export type BioSocial = 'instagram' | 'telegram' | 'youtube' | 'phone' | 'email' | 'site';
export type BioBlock = { kind: 'link'; label: string; url: string } | { kind: 'head'; label: string } | { kind: 'text'; label: string } | { kind: 'div' };
export interface BioPublic {
  slug: string; title: string; bio: string; avatar: string | null; theme: 'light' | 'dark' | null;
  socials: { kind: BioSocial; url: string }[]; blocks: BioBlock[]; branding: boolean;
  /** цвет главной кнопки из ограниченного набора; null — акцент темы */
  button: { bg: string; fg: string } | null;
  serif: boolean;
}

/** Цвета кнопок редактора: 0 — акцент темы, остальные проходят AA с белым текстом. */
export const BIO_COLORS: [string, string][] = [['var(--accent)', 'var(--accent-foreground)'], ['#18181b', '#ffffff'], ['#166534', '#ffffff'], ['#9a3412', '#ffffff'], ['#5b21b6', '#ffffff']];
export const BIO_DRAFT_MAX = 32_000;
export const BIO_BLOCKS_MAX = 50;

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const SAFE_URL = /^(https?:\/\/[^\s]+\.[^\s]+|tel:\+?[\d\s()-]{5,}|mailto:[^\s@]+@[^\s@]+)$/i;

function socialUrl(kind: 'instagram' | 'telegram' | 'youtube', raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return SAFE_URL.test(v) ? v : null;
  const h = v.replace(/^@/, '').replace(/^(www\.)?(instagram\.com|t\.me|telegram\.me|youtube\.com)\//i, '').replace(/^@/, '');
  if (!/^[A-Za-z0-9_.-]{2,64}$/.test(h)) return null;
  return kind === 'instagram' ? `https://instagram.com/${h}` : kind === 'telegram' ? `https://t.me/${h}` : `https://youtube.com/@${h}`;
}

export type BioPublishProblem = 'slug_empty' | 'slug_short' | 'slug_long' | 'slug_chars' | 'slug_reserved';

/** Черновик → публичная страница (без branding: он зависит от тарифа на момент показа). */
export function buildBioPublic(d: BioDraft): { page: Omit<BioPublic, 'branding'>; foot: boolean } | { problem: BioPublishProblem } {
  const slug = s(d.slug, 80);
  if (!slug) return { problem: 'slug_empty' };
  const sp = slugProblem(slug);
  if (sp) return { problem: ('slug_' + sp) as BioPublishProblem };
  const blocks: BioBlock[] = [];
  const socials: { kind: BioSocial; url: string }[] = [];
  for (const b of (Array.isArray(d.blocks) ? d.blocks : []).slice(0, BIO_BLOCKS_MAX)) {
    if (!b || typeof b !== 'object' || b.vis === false) continue;
    if (b.k === 'link') {
      const url = s(b.url, 2048), label = s(b.label, 80);
      if (label && SAFE_URL.test(url)) blocks.push({ kind: 'link', label, url });
    } else if (b.k === 'head' || b.k === 'text') {
      const label = s(b.label, b.k === 'head' ? 60 : 280);
      if (label) blocks.push({ kind: b.k, label });
    } else if (b.k === 'div') {
      blocks.push({ kind: 'div' });
    } else if (b.k === 'social') {
      for (const [k, v] of [['instagram', b.ig], ['telegram', b.tg], ['youtube', b.yt]] as const) {
        const url = socialUrl(k, s(v, 200));
        if (url && !socials.some((x) => x.url === url)) socials.push({ kind: k, url });
      }
    }
  }
  const ci = Number.isInteger(d.color) && d.color > 0 && d.color < BIO_COLORS.length ? d.color : 0;
  return {
    page: {
      slug, title: s(d.name, 60) || slug, bio: s(d.bio, 160), avatar: null, theme: d.dark ? 'dark' : 'light',
      socials, blocks, button: ci ? { bg: BIO_COLORS[ci][0], fg: BIO_COLORS[ci][1] } : null, serif: !!d.serif,
    },
    foot: d.foot !== false,
  };
}
