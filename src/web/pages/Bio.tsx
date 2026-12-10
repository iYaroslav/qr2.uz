// Публичная link-in-bio страница /b/:slug — порт prototype/Bio.dc.html. Данные: GET /api/bio/:slug.
// 404 → «Страница не найдена», другая ошибка → «Повторить». Подпись «Сделано в qr2.uz» — когда branding=true (бесплатный тариф).
import { Link, useParams } from 'react-router';
import { useT } from '../lib/prefs';
import { ApiErr } from '../lib/api';
import { useApi } from '../lib/useApi';
import { I, Img, Logo } from '../components/ui';
import { useTitle } from '../components/Public';
import '../styles/pages-public.css';

export type BioSocial = 'instagram' | 'telegram' | 'youtube' | 'phone' | 'email' | 'site';
export type BioBlock =
  | { kind: 'link'; label: string; url: string }
  | { kind: 'head'; label: string }
  | { kind: 'text'; label: string }
  | { kind: 'div' };

export interface BioPublic {
  slug: string;
  title: string;
  bio: string;
  avatar: string | null;
  /** тема, выбранная автором; null — как у посетителя */
  theme: 'light' | 'dark' | null;
  socials: { kind: BioSocial; url: string }[];
  blocks: BioBlock[];
  branding: boolean;
  /** цвет главной кнопки из набора редактора; null — акцент темы (формат — src/shared/bio.ts) */
  button?: { bg: string; fg: string } | null;
  serif?: boolean;
}

const T = {
  ru: {
    links: 'Ссылки', madeIn: 'Сделано в', emptyTitle: 'Здесь пока пусто', emptyText: 'Автор ещё не добавил ссылки.', loading: 'Загрузка',
    nfTitle: 'Страница не найдена', nfText: 'Возможно, в адресе опечатка или автор удалил страницу.', create: 'Создать свою страницу',
    errTitle: 'Не удалось загрузить страницу', errText: 'Проверьте интернет и попробуйте ещё раз.', retry: 'Повторить',
    social: { instagram: 'Instagram', telegram: 'Telegram', youtube: 'YouTube', phone: 'Позвонить', email: 'Написать на почту', site: 'Сайт' } as Record<BioSocial, string>,
  },
  uz: {
    links: 'Havolalar', madeIn: 'Yaratildi:', emptyTitle: 'Hozircha bo‘sh', emptyText: 'Muallif hali havola qo‘shmagan.', loading: 'Yuklanmoqda',
    nfTitle: 'Sahifa topilmadi', nfText: 'Ehtimol, manzilda xato bor yoki muallif sahifani o‘chirgan.', create: 'O‘z sahifangizni yarating',
    errTitle: 'Sahifani yuklab bo‘lmadi', errText: 'Internetni tekshirib, qayta urinib ko‘ring.', retry: 'Qayta urinish',
    social: { instagram: 'Instagram', telegram: 'Telegram', youtube: 'YouTube', phone: 'Qo‘ng‘iroq qilish', email: 'Pochtaga yozish', site: 'Sayt' } as Record<BioSocial, string>,
  },
};

const SOCIAL_ICON: Record<BioSocial, string> = { instagram: 'instagram', telegram: 'send', youtube: 'youtube', phone: 'phone', email: 'mail', site: 'globe' };

/** Иконка кнопки по адресу назначения. */
function linkIcon(url: string): string {
  if (/^tel:/i.test(url)) return 'phone';
  if (/^mailto:/i.test(url)) return 'mail';
  let host = '', path = '';
  try { const u = new URL(url); host = u.hostname.replace(/^www\./, ''); path = u.pathname; } catch { return 'link'; }
  if (host === 't.me' || host === 'telegram.me') return 'send';
  if (host.endsWith('instagram.com')) return 'instagram';
  if (host.endsWith('youtube.com') || host === 'youtu.be') return 'youtube';
  if (host.startsWith('maps.') || host.includes('2gis.') || (/^(google|yandex)\./.test(host) && path.startsWith('/maps'))) return 'pin';
  return 'link';
}

/** Только http(s), tel:, mailto: — остальное (javascript: и т. п.) не открываем. */
function safeHref(url: string): string | undefined {
  return /^(https?:|tel:|mailto:)/i.test(url) ? url : undefined;
}

function initials(s: string): string {
  return s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || 'QR';
}

function Frame({ theme, serif, children }: { theme?: 'light' | 'dark' | null; serif?: boolean; children: React.ReactNode }) {
  return (
    <div className="stage">
      <div className={theme === 'dark' ? 'dark' : theme === 'light' ? 'qr' : undefined} style={{ ...(serif ? { fontFamily: "Georgia, 'Times New Roman', serif" } : {}), background: 'var(--surface)', color: 'var(--foreground)', minHeight: '100dvh', padding: '48px 16px 32px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div className="col g6" style={{ width: '100%', maxWidth: 480, alignItems: 'center' }}>{children}</div>
      </div>
    </div>
  );
}

function Made({ t }: { t: typeof T.ru }) {
  return (
    <Link to="/" className="row g2 t12 muted" style={{ marginTop: 24, textDecoration: 'none' }}>{t.madeIn} <Logo to={null} size={14} style={{ lineHeight: '20px' }} /></Link>
  );
}

export default function Bio() {
  const t = useT(T);
  const { slug = '' } = useParams();
  const { data, error, loading, reload } = useApi<BioPublic>('/bio/' + encodeURIComponent(slug));
  useTitle(data ? data.title + ' — qr2.uz' : loading ? 'qr2.uz' : (error instanceof ApiErr && error.status === 404 ? t.nfTitle : t.errTitle) + ' — qr2.uz');

  if (loading && !data) {
    return (
      <Frame>
        <div className="col g3 w100" style={{ alignItems: 'center' }} aria-busy="true" aria-label={t.loading}>
          <div className="sk" style={{ width: 80, height: 80, borderRadius: 999 }} />
          <div className="sk sk-line l" style={{ width: 160 }} />
          <div className="sk sk-line" style={{ width: 240 }} />
        </div>
        <div className="col g3 w100">{[1, 2, 3, 4].map((x) => <div key={x} className="sk" style={{ height: 56 }} />)}</div>
      </Frame>
    );
  }

  if (error || !data) {
    const nf = error instanceof ApiErr && error.status === 404;
    return (
      <Frame>
        <div className="card w100 empty">
          <span className="ico"><I n={nf ? 'unlink' : 'wifi-off'} s={20} /></span>
          <p className="fw6">{nf ? t.nfTitle : t.errTitle}</p>
          <p className="muted">{nf ? t.nfText : t.errText}</p>
          {nf ? <Link to="/signup" className="btn btn-primary">{t.create}</Link> : <button type="button" className="btn btn-outline" onClick={() => void reload()}><I n="refresh" />{t.retry}</button>}
        </div>
        <Made t={t} />
      </Frame>
    );
  }

  const links = data.blocks.filter((b) => b.kind === 'link');
  let firstLink = true;
  return (
    <Frame theme={data.theme} serif={data.serif}>
      <div className="col g3" style={{ alignItems: 'center', textAlign: 'center' }}>
        {data.avatar ? <Img className="bio-avatar" src={data.avatar} alt="" /> : <span className="avatar lg" aria-hidden="true">{initials(data.title)}</span>}
        <div className="col g1">
          <h1 className="t20 fw7">{data.title}</h1>
          {data.bio && <p className="muted" style={{ whiteSpace: 'pre-line' }}>{data.bio}</p>}
        </div>
        {data.socials.length > 0 && (
          <div className="row g1 wrap jc">
            {data.socials.map((s) => {
              const href = s.kind === 'phone' && !s.url.startsWith('tel:') ? 'tel:' + s.url.replace(/[^\d+]/g, '') : s.kind === 'email' && !s.url.startsWith('mailto:') ? 'mailto:' + s.url : s.url;
              return <a key={s.kind + s.url} href={safeHref(href)} className="btn btn-ghost btn-icon tap" aria-label={t.social[s.kind]} rel="noopener"><I n={SOCIAL_ICON[s.kind]} s={20} /></a>;
            })}
          </div>
        )}
      </div>

      {links.length > 0 ? (
        <nav className="col g3 w100" aria-label={t.links}>
          {data.blocks.map((b, i) => {
            if (b.kind === 'head') return <p key={i} className="t12 muted upper fw6" style={{ marginTop: 8 }}>{b.label}</p>;
            if (b.kind === 'text') return <p key={i} className="t12 muted center" style={{ whiteSpace: 'pre-line' }}>{b.label}</p>;
            if (b.kind === 'div') return <div key={i} className="hr" style={{ margin: '4px 0' }} />;
            const primary = firstLink;
            firstLink = false;
            return (
              <a key={i} href={safeHref(b.url)} className={(primary ? (data.button ? 'btn' : 'btn btn-primary') : 'btn btn-outline') + ' w100 bio-link'} style={primary && data.button ? { background: data.button.bg, color: data.button.fg, borderColor: 'transparent' } : undefined} rel="noopener">
                <span className="row g3 minw0"><I n={linkIcon(b.url)} s={20} /><span className="trunc">{b.label}</span></span><I n="chev-r" />
              </a>
            );
          })}
        </nav>
      ) : (
        <div className="card w100 empty"><span className="ico"><I n="link" s={20} /></span><p className="fw6">{t.emptyTitle}</p><p className="muted">{t.emptyText}</p></div>
      )}

      {data.branding && <Made t={t} />}
    </Frame>
  );
}
