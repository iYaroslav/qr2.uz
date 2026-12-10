// Оболочка кабинета: Sidebar (240 / 68 на планшете), Topbar, BottomBar на телефоне, поиск Ctrl/Cmd+K, drawer.
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Dialog as D } from 'radix-ui';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, type LinksPage } from '../lib/api';
import { fmtPhone, fmtNum } from '../lib/format';
import { I, Logo, Menu, MenuItem, MenuSep } from './ui';
import { Toasts } from '../lib/toast';

export type NavKey = 'dashboard' | 'links' | 'qr' | 'pages' | 'domains' | 'billing' | 'settings';

const NAV: [NavKey, string, string, string, string][] = [
  ['dashboard', '/app', 'dashboard', 'Дашборд', 'Panel'],
  ['links', '/app/links', 'link', 'Ссылки', 'Havolalar'],
  ['qr', '/app/qr', 'qr', 'QR-коды', 'QR-kodlar'],
  ['pages', '/app/pages', 'page', 'Страницы', 'Sahifalar'],
  ['domains', '/app/domains', 'globe', 'Домены', 'Domenlar'],
  ['billing', '/app/billing', 'card', 'Тарифы и оплата', 'Tariflar va to‘lov'],
  ['settings', '/app/settings', 'settings', 'Настройки', 'Sozlamalar'],
];

export const PLAN_NAMES: Record<string, [string, string]> = { free: ['Бесплатный', 'Bepul'], start: ['Старт', 'Start'], business: ['Бизнес', 'Biznes'], pro: ['Про', 'Pro'] };

function useUsage() {
  const me = useMe();
  const { lang } = usePrefs();
  const used = me.usage.linksMonth, max = me.limits.linksPerMonth;
  const pct = Math.min(100, Math.round((used / Math.max(1, max) * 100)));
  return { used, max, pct, level: used >= max ? 'full' : used / max >= 0.9 ? 'warn' : 'normal', plan: PLAN_NAMES[me.user.plan][lang === 'ru' ? 0 : 1] };
}

function initials(name: string, phone: string | null): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length >= 2) return (p[0][0] + p[1][0]).toUpperCase();
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return (phone || '??').slice(-2);
}

function activeKey(path: string): NavKey {
  const hit = [...NAV].reverse().find(([, href]) => href !== '/app' && path.startsWith(href));
  return hit ? hit[0] : 'dashboard';
}

function Sidebar({ active }: { active: NavKey }) {
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  const u = useUsage();
  return (
    <aside className="sidebar">
      <Logo to="/app" style={{ height: 40, padding: '0 12px', marginBottom: 12 }} />
      <nav className="col g1" aria-label={ru ? 'Разделы кабинета' : 'Kabinet bo‘limlari'}>
        {NAV.map(([k, href, icon, r, z]) => (
          <Link key={k} to={href} className={'nav-item' + (k === active ? ' is-on' : '')} aria-current={k === active ? 'page' : undefined} title={ru ? r : z}>
            <I n={icon} s={20} /><span className="nl">{ru ? r : z}</span>
          </Link>
        ))}
      </nav>
      <div className="col g3 sb-extra" style={{ marginTop: 'auto' }}>
        <div className="card p4 col g3" style={{ background: 'var(--surface)' }}>
          <div className="row between"><span className="t12 muted">{ru ? 'Тариф' : 'Tarif'}</span><span className="badge b-acc">{u.plan}</span></div>
          <div className="col g2">
            <div className="row between t12"><span>{ru ? 'Ссылки за месяц' : 'Oylik havolalar'}</span><span className="tnum fw5 nowrap">{fmtNum(u.used)} / {fmtNum(u.max)}</span></div>
            <div className={'progress' + (u.level === 'full' ? ' p-err' : u.level === 'warn' ? ' p-warn' : '')} role="progressbar" aria-valuenow={u.used} aria-valuemin={0} aria-valuemax={u.max} aria-label={ru ? 'Ссылки' : 'Havolalar'}><span style={{ width: u.pct + '%' }} /></div>
          </div>
          <Link to="/app/billing" className="btn btn-outline btn-sm w100"><I n="upgrade" />{ru ? 'Повысить тариф' : 'Tarifni oshirish'}</Link>
        </div>
        <a href="mailto:support@qr2.uz" className="nav-item"><I n="info" /><span className="nl">{ru ? 'Помощь' : 'Yordam'}</span></a>
      </div>
    </aside>
  );
}

function BottomBar({ active }: { active: NavKey | 'new' }) {
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  const L: [string, string, string, string, string][] = [['dashboard', '/app', 'dashboard', 'Дашборд', 'Panel'], ['links', '/app/links', 'link', 'Ссылки', 'Havolalar'], ['new', '/app/links/new', 'plus', 'Создать', 'Yaratish'], ['qr', '/app/qr', 'qr', 'QR', 'QR'], ['pages', '/app/pages', 'page', 'Страницы', 'Sahifalar']];
  return (
    <nav className="row g0" style={{ height: 64, borderTop: '1px solid var(--border)', background: 'var(--card)' }} aria-label={ru ? 'Навигация' : 'Navigatsiya'}>
      {L.map(([k, href, icon, r, z]) => {
        const on = k === active, isNew = k === 'new';
        return (
          <Link key={k} to={href} aria-current={on ? 'page' : undefined} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 12, lineHeight: '16px', fontWeight: 500, textDecoration: 'none', minHeight: 44, color: on || isNew ? 'var(--accent)' : 'var(--muted-foreground)' }}>
            <I n={icon} s={20} /><span>{ru ? r : z}</span>
          </Link>
        );
      })}
    </nav>
  );
}

const TT = {
  ru: { menu: 'Меню', search: 'Поиск ссылок и разделов', searchShort: 'Поиск…', cmdPh: 'Найти ссылку, QR или раздел…', create: 'Создать', langCode: 'RU', langAria: 'Язык', themeAria: 'Сменить тему', profile: 'Профиль', settings: 'Настройки', logout: 'Выйти', usage: (a: string, b: string) => `Ссылок: ${a} из ${b}`, usageTitle: 'Использование тарифа', noRes: 'Ничего не найдено', close: 'Закрыть', switchLang: 'O‘zbekcha', actions: 'Действия', links: 'Ссылки', sections: 'Разделы', newLink: 'Создать ссылку', newQr: 'Создать QR-код', apiKeys: 'API-ключи' },
  uz: { menu: 'Menyu', search: 'Havola va bo‘limlarni qidirish', searchShort: 'Qidiruv…', cmdPh: 'Havola, QR yoki bo‘limni toping…', create: 'Yaratish', langCode: 'UZ', langAria: 'Til', themeAria: 'Mavzuni almashtirish', profile: 'Profil', settings: 'Sozlamalar', logout: 'Chiqish', usage: (a: string, b: string) => `Havolalar: ${a} / ${b}`, usageTitle: 'Tarifdan foydalanish', noRes: 'Hech narsa topilmadi', close: 'Yopish', switchLang: 'Русский', actions: 'Amallar', links: 'Havolalar', sections: 'Bo‘limlar', newLink: 'Havola yaratish', newQr: 'QR-kod yaratish', apiKeys: 'API kalitlar' },
};

function CommandSearch({ open, onClose }: { open: boolean; onClose(): void }) {
  const t = useT(TT);
  const { lang } = usePrefs();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<LinksPage['items']>([]);
  useEffect(() => { if (!open) setQ(''); }, [open]);
  useEffect(() => {
    if (!open) return;
    const h = setTimeout(() => {
      api.get<LinksPage>(`/links?pageSize=5&q=${encodeURIComponent(q)}`).then((r) => setFound(r.items), (e) => { console.error('search', e); setFound([]); });
    }, 200);
    return () => clearTimeout(h);
  }, [q, open]);
  const ql = q.toLowerCase();
  const groups = useMemo(() => {
    const G: { title: string; items: { href: string; icon: string; label: string; hint: string }[] }[] = [
      { title: t.actions, items: [{ href: '/app/links/new', icon: 'plus', label: t.newLink, hint: 'N' }, { href: '/app/qr?new=1', icon: 'qr', label: t.newQr, hint: '' }] },
      { title: t.links, items: found.map((l) => ({ href: `/app/links/${l.id}`, icon: 'link', label: l.shortUrl.replace('https://', ''), hint: fmtNum(l.clicks) })) },
      { title: t.sections, items: NAV.map(([, href, icon, r, z]) => ({ href, icon, label: lang === 'ru' ? r : z, hint: '' })) },
    ];
    return G.map((g) => ({ ...g, items: g.title === t.links ? g.items : g.items.filter((i) => !ql || i.label.toLowerCase().includes(ql)) })).filter((g) => g.items.length);
  }, [found, ql, t, lang]);
  const go = (href: string) => { onClose(); nav(href); };
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <D.Portal>
        <D.Overlay className="overlay" style={{ alignItems: 'flex-start', paddingTop: 96 }}>
          <D.Content className="dialog" style={{ width: 560 }} aria-describedby={undefined}>
            <D.Title className="hidden">{t.search}</D.Title>
            <div className="row g2" style={{ padding: '0 16px', borderBottom: '1px solid var(--border)' }}>
              <I n="search" className="muted" />
              <input className="grow" style={{ height: 52, border: 0, outline: 'none', background: 'transparent', font: 'inherit', fontSize: 16, color: 'var(--foreground)' }} placeholder={t.cmdPh} value={q} onChange={(e) => setQ(e.target.value)} autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') { const first = groups[0]?.items[0]; if (first) go(first.href); } }} />
              <span className="kbd">Esc</span>
            </div>
            <div className="col g0 p2" style={{ maxHeight: 360, overflow: 'auto' }}>
              {groups.map((g) => (
                <div key={g.title}>
                  <p className="t12 muted fw5" style={{ padding: '8px 8px 4px' }}>{g.title}</p>
                  {g.items.map((it) => (
                    <button type="button" key={it.href + it.label} className="menu-item" onClick={() => go(it.href)}>
                      <I n={it.icon} className="muted" /><span className="grow trunc">{it.label}</span><span className="t12 muted mono">{it.hint}</span>
                    </button>
                  ))}
                </div>
              ))}
              {!groups.length && <p className="muted center" style={{ padding: 24 }}>{t.noRes}</p>}
            </div>
          </D.Content>
        </D.Overlay>
      </D.Portal>
    </D.Root>
  );
}

function Drawer({ open, onClose, active }: { open: boolean; onClose(): void; active: NavKey }) {
  const t = useT(TT);
  const { lang, toggleLang } = usePrefs();
  const u = useUsage();
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <D.Portal>
        <D.Overlay className="overlay" style={{ justifyContent: 'flex-start', alignItems: 'stretch', padding: 0 }}>
          <D.Content className="sidebar" style={{ display: 'flex', width: 280, height: '100%', boxShadow: 'var(--shadow-2)' }} aria-describedby={undefined}>
            <D.Title className="hidden">{t.menu}</D.Title>
            <div className="row between" style={{ marginBottom: 12 }}><Logo to={null} /><D.Close className="btn btn-ghost btn-icon tap" aria-label={t.close}><I n="x" /></D.Close></div>
            {NAV.map(([k, href, icon, r, z]) => (
              <NavLink key={k} to={href} end={href === '/app'} onClick={onClose} className={'nav-item' + (k === active ? ' is-on' : '')}><I n={icon} s={20} />{lang === 'ru' ? r : z}</NavLink>
            ))}
            <div className="hr" style={{ margin: '12px 0' }} />
            <div className="col g2"><div className="row between t12"><span>{t.usageTitle}</span><span className="tnum fw5">{fmtNum(u.used)} / {fmtNum(u.max)}</span></div><div className="progress"><span style={{ width: u.pct + '%' }} /></div></div>
            <button type="button" className="btn btn-outline mt4" onClick={toggleLang}><I n="langs" />{t.switchLang}</button>
          </D.Content>
        </D.Overlay>
      </D.Portal>
    </D.Root>
  );
}

function Topbar({ onSearch, onMenu }: { onSearch(): void; onMenu(): void }) {
  const t = useT(TT);
  const { dark, toggleTheme, toggleLang } = usePrefs();
  const me = useMe();
  const { logout } = useAuth();
  const nav = useNavigate();
  const u = useUsage();
  return (
    <header className="topbar">
      <button type="button" className="btn btn-ghost btn-icon mb tap" onClick={onMenu} aria-label={t.menu}><I n="menu" s={20} /></button>
      <Logo to="/app" className="mb" size={18} />
      <button type="button" className="search-btn" onClick={onSearch} aria-label={t.search}><I n="search" /><span className="grow" style={{ textAlign: 'left' }}>{t.searchShort}</span><span className="kbd">Ctrl K</span></button>
      <div className="row g2 mla">
        <button type="button" className="btn btn-ghost btn-icon mb tap" onClick={onSearch} aria-label={t.search}><I n="search" s={20} /></button>
        <Link to="/app/billing" className={'badge tnum dk dk-lg ' + (u.level === 'full' ? 'b-err' : u.level === 'warn' ? 'b-warn' : 'b-out')} title={t.usageTitle}><I n="link" s={12} /><span className="tnum">{t.usage(fmtNum(u.used), fmtNum(u.max))}</span></Link>
        <Link to="/app/links/new" className="btn btn-primary btn-sm dk"><I n="plus" />{t.create}</Link>
        <span className="vr dk" style={{ margin: '12px 4px' }} />
        <button type="button" className="btn btn-ghost btn-sm dk tap" onClick={toggleLang} aria-label={t.langAria}><I n="langs" /><span className="mono">{t.langCode}</span></button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm tap" onClick={toggleTheme} aria-label={t.themeAria}><I n={dark ? 'sun' : 'moon'} /></button>
        <Menu width={280} trigger={
          <button type="button" className="btn btn-ghost btn-sm tap" style={{ padding: '0 4px' }} aria-label={t.profile}><span className="avatar">{initials(me.user.name, me.user.phone)}</span><I n="chev-d" s={12} className="dk muted" /></button>
        }>
          <div className="col g1 p3"><p className="fw6">{me.user.name || fmtPhone(me.user.phone)}</p><p className="t12 muted mono">{fmtPhone(me.user.phone)}</p></div>
          <MenuSep />
          <MenuItem asChild><Link to="/app/settings" className="menu-item"><I n="settings" />{t.settings}</Link></MenuItem>
          <MenuItem className="menu-item danger" onSelect={() => { logout().then(() => nav('/login'), (e) => console.error('logout', e)); }}><I n="logout" />{t.logout}</MenuItem>
        </Menu>
      </div>
    </header>
  );
}

export function AppShell() {
  const loc = useLocation();
  const active = activeKey(loc.pathname);
  const [cmd, setCmd] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd(true); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="stage">
      <div className="shell">
        <Sidebar active={active} />
        <div className="main">
          <Topbar onSearch={() => setCmd(true)} onMenu={() => setDrawer(true)} />
          <Outlet />
        </div>
        <div className="mb"><BottomBar active={loc.pathname === '/app/links/new' ? 'new' : active} /></div>
      </div>
      <CommandSearch open={cmd} onClose={() => setCmd(false)} />
      <Drawer open={drawer} onClose={() => setDrawer(false)} active={active} />
      <Toasts />
    </div>
  );
}
