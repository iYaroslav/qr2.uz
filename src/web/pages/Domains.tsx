// Свои домены — порт prototype/Domains.dc.html. Тарифы без доменов (лимит из /api/me) видят paywall из прототипа.
// API подключения доменов (DNS-проверка, выпуск SSL) ещё нет — на тарифах с доменами честное состояние «скоро».
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import type { LinksPage } from '../lib/api';
import { useApi } from '../lib/useApi';
import { I } from '../components/ui';
import { SoonBadge, firstPlanWhere, planName } from './account-common';

const T = {
  ru: {
    title: 'Домены', sub: 'Короткие ссылки на домене вашей компании', add: 'Добавить домен', onPlan: (p: string) => `Доступно на тарифе «${p}»`,
    pwTitle: 'Свой домен для коротких ссылок', pwText: 'Ссылки вида go.вашсайт.uz/sale вызывают больше доверия и лучше запоминаются.',
    pwItems: (a: string, b: string, na: number, nb: number) => [`${na} домен на «${a}», ${nb} — на «${b}»`, 'Бесплатный SSL-сертификат', 'Старые ссылки на QR2.uz продолжат работать'],
    toPlan: (p: string) => `Перейти на «${p}»`, compare: 'Сравнить тарифы',
    emptyTitle: 'Доменов пока нет', soonText: (n: number) => `Подключение своих доменов откроется в ближайшем обновлении — на вашем тарифе их будет ${n}. Понадобится доступ к настройкам DNS: поддомен подключается CNAME-записью.`,
    help: 'Поддомен подключается CNAME-записью, корневой домен — A-записью. Лучше использовать отдельный поддомен: основной сайт продолжит работать.',
  },
  uz: {
    title: 'Domenlar', sub: 'Kompaniyangiz domenida qisqa havolalar', add: 'Domen qo‘shish', onPlan: (p: string) => `«${p}» tarifida mavjud`,
    pwTitle: 'Qisqa havolalar uchun o‘z domeningiz', pwText: 'go.saytingiz.uz/sale ko‘rinishidagi havolalar ko‘proq ishonch uyg‘otadi va yaxshiroq eslab qolinadi.',
    pwItems: (a: string, b: string, na: number, nb: number) => [`«${a}»da ${na} ta, «${b}»da ${nb} ta domen`, 'Bepul SSL sertifikat', 'qr2.uz’dagi eski havolalar ishlashda davom etadi'],
    toPlan: (p: string) => `«${p}»ga o‘tish`, compare: 'Tariflarni solishtirish',
    emptyTitle: 'Hozircha domenlar yo‘q', soonText: (n: number) => `O‘z domenlaringizni ulash yaqin yangilanishda ochiladi — tarifingizda ${n} ta bo‘ladi. DNS sozlamalariga kirish kerak bo‘ladi: subdomen CNAME yozuvi bilan ulanadi.`,
    help: 'Subdomen CNAME yozuvi bilan, asosiy domen A yozuvi bilan ulanadi. Alohida subdomendan foydalangan ma’qul: asosiy sayt ishlashda davom etadi.',
  },
};

export default function Domains(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const me = useMe();
  const { config } = useAuth();
  const allowed = me.limits.domains;
  // пример для правой части paywall — последний слаг пользователя, если он есть
  const recent = useApi<LinksPage>(allowed ? null : '/links?pageSize=1');
  const slug = recent.data?.items[0]?.slug ?? 'sale';
  const host = config?.shortHost ?? 'qr2.uz';

  const first = firstPlanWhere(config, (l) => l.domains > 0) ?? 'business';
  const more = config?.plans.filter((p) => p.limits.domains > 0) ?? [];
  const top = more[more.length - 1];
  const firstN = more[0]?.limits.domains ?? 1;

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">{t.title}</h1><p className="muted">{t.sub}</p></div>
        {allowed > 0 && <button type="button" className="btn btn-primary" disabled><I n="plus" />{t.add}</button>}
      </div>

      {allowed === 0 ? (
        <div className="card">
          <div className="grid c2 g0">
            <div className="card-b col g4 acc-pw">
              <span className="badge b-acc" style={{ alignSelf: 'flex-start' }}><I n="lock" s={12} />{t.onPlan(planName(first, lang))}</span>
              <h2 className="t24 fw7">{t.pwTitle}</h2>
              <p className="muted">{t.pwText}</p>
              <ul className="col g2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {t.pwItems(planName(first, lang), planName(top?.id ?? 'pro', lang), firstN, top?.limits.domains ?? 5).map((it) => <li key={it} className="row g2"><I n="check" className="acc" />{it}</li>)}
              </ul>
              <div className="row g2 wrap">
                <Link to="/app/billing" className="btn btn-primary">{t.toPlan(planName(first, lang))}</Link>
                <Link to="/pricing" className="btn btn-ghost">{t.compare}</Link>
              </div>
            </div>
            <div className="col g3 jc dk acc-pw-side">
              <div className="copyline" style={{ background: 'var(--card)' }}><I n="link" className="muted" /><span className="v muted" style={{ textDecoration: 'line-through' }}>{host}/{slug}</span></div>
              <div className="copyline" style={{ background: 'var(--card)', borderColor: 'var(--accent)' }}><I n="globe" className="acc" /><span className="v fw6">go.{lang === 'ru' ? 'вашсайт' : 'saytingiz'}.uz/{slug}</span></div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="card empty">
            <span className="ico"><I n="globe" s={20} /></span>
            <SoonBadge lang={lang} />
            <p className="t16 fw6">{t.emptyTitle}</p>
            <p className="muted" style={{ maxWidth: 460 }}>{t.soonText(allowed)}</p>
            <button type="button" className="btn btn-primary" disabled><I n="plus" />{t.add}</button>
          </div>
          <div className="panel row g3"><I n="info" className="muted" /><p className="t12 muted grow">{t.help}</p></div>
        </>
      )}
    </main>
  );
}
