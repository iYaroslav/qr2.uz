// Тарифы и оплата — порт prototype/Billing.dc.html. Данные: GET /api/billing, /api/config, /api/me;
// оплата: POST /api/billing/checkout → страница провайдера → возврат на ?invoice=<id>, опрос GET /api/billing/invoices/:id.
// Пока ключей Click/Payme/Uzum нет, способы помечены «Скоро» и кнопка оплаты неактивна — счета не создаются.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { usePrefs, useT, type Lang } from '../lib/prefs';
import { useAuth, useMe } from '../lib/auth';
import { api, ApiErr, type Billing as BillingT, type Limits, type PlanId } from '../lib/api';
import { useApi } from '../lib/useApi';
import { errText } from '../lib/errors';
import { toast } from '../lib/toast';
import { fmtDate, fmtNum, fmtPhone } from '../lib/format';
import { I, Modal } from '../components/ui';
import { PLAN_ORDER, SoonBadge, historyLabel, planName } from './account-common';

const T = {
  ru: {
    title: 'Тарифы и оплата', history: 'История платежей', current: 'Текущий тариф', until: (d: string) => `Оплачен до ${d}`, forever: 'Без срока',
    perMonth: 'сум/мес', sum: 'сум', changePlan: 'Сменить тариф', choosePlan: 'Выбрать тариф', renew: 'Продлить',
    method: 'Способ оплаты', methodText: 'Карты Uzcard и Humo через Click, Payme или Uzum. Автосписаний нет — тариф продлевается оплатой вручную.', paidUntil: 'Оплачено до', freeNote: 'Бесплатный тариф не требует оплаты.',
    choose: 'Выберите тариф', monthly: 'Помесячно', yearly: 'За год', currentShort: 'Текущий', back: 'Назад', continue: 'Продолжить',
    payWith: 'Способ оплаты', summary: 'Ваш заказ', plan: 'Тариф', period: 'Период', priceLine: 'Цена', total: 'Итого', vat: 'В том числе НДС 12%:', pay: 'Оплатить',
    terms: 'Нажимая «Оплатить», вы принимаете', offer: 'условия оферты', m12: '12 месяцев', m1: '1 месяц',
    soonTitle: 'Онлайн-оплата скоро будет доступна', soonText: 'Мы подключаем Click, Payme и Uzum. Чтобы перейти на платный тариф сейчас, напишите нам на support@qr2.uz — подключим вручную.',
    pickMethod: 'Выберите способ оплаты',
    usage: { links: 'Ссылки за месяц', qr: 'QR-коды за месяц', bio: 'Страницы link-in-bio', team: 'Участники команды', history: 'История статистики' },
    limitHit: (p: string) => `Лимит достигнут — больше на «${p}»`, limitTop: 'Лимит достигнут',
    mClick: 'Карты Uzcard и Humo', mPayme: 'Карта Uzcard или Humo в Payme', mUzum: 'Оплата в приложении Uzum', mInv: 'Оплата по счёту', mInvSub: 'Для юрлиц и ИП, банковский перевод',
    dTitle: 'Перейти на «Бесплатный»?', dText: (d: string | null, used: number, lim: number) => `${d ? `Оплаченный период закончится ${d}, после этого тариф переключится на «Бесплатный» сам — автосписаний нет.` : 'Тариф переключится на «Бесплатный» после окончания оплаченного периода.'} На «Бесплатном» лимит — ${fmtNum(lim)} ссылок в месяц, сейчас создано ${fmtNum(used)}. Существующие ссылки продолжат работать.`, dConfirm: 'Понятно', cancel: 'Отмена',
    downMsg: (d: string | null) => d ? `Тариф сменится ${d}` : 'Тариф сменится после окончания периода',
    pendingT: 'Ожидаем подтверждение оплаты', pendingX: 'Подтвердите оплату в приложении или по SMS. Можно вернуться в кабинет — статус обновится сам.', polling: 'Проверяем статус каждые 5 секунд', toCabinet: 'Вернуться в кабинет',
    okT: (p: string) => `Оплата прошла — тариф «${p}» активирован`, okX: 'Новые лимиты уже действуют.', receiptNo: 'Счёт', validUntil: 'Действует до', toDash: 'В кабинет',
    failT: 'Оплата не прошла', failX: 'Деньги не списаны. Попробуйте ещё раз или выберите другой способ.', otherMethod: 'Другой способ',
    loadErr: 'Не удалось загрузить данные об оплате', retry: 'Повторить', loading: 'Загрузка',
  },
  uz: {
    title: 'Tariflar va to‘lov', history: 'To‘lovlar tarixi', current: 'Joriy tarif', until: (d: string) => `${d} gacha to‘langan`, forever: 'Muddatsiz',
    perMonth: 'so‘m/oy', sum: 'so‘m', changePlan: 'Tarifni o‘zgartirish', choosePlan: 'Tarif tanlash', renew: 'Uzaytirish',
    method: 'To‘lov usuli', methodText: 'Uzcard va Humo kartalari Click, Payme yoki Uzum orqali. Avtoto‘lov yo‘q — tarif qo‘lda to‘lov bilan uzaytiriladi.', paidUntil: 'To‘langan muddat', freeNote: 'Bepul tarif to‘lov talab qilmaydi.',
    choose: 'Tarifni tanlang', monthly: 'Oylik', yearly: 'Yillik', currentShort: 'Joriy', back: 'Orqaga', continue: 'Davom etish',
    payWith: 'To‘lov usuli', summary: 'Buyurtmangiz', plan: 'Tarif', period: 'Davr', priceLine: 'Narx', total: 'Jami', vat: 'Shu jumladan QQS 12%:', pay: 'To‘lash',
    terms: '«To‘lash» tugmasini bosib, siz', offer: 'oferta shartlarini qabul qilasiz', m12: '12 oy', m1: '1 oy',
    soonTitle: 'Onlayn to‘lov tez orada ishga tushadi', soonText: 'Click, Payme va Uzum ulanmoqda. Pullik tarifga hozir o‘tish uchun support@qr2.uz manziliga yozing — qo‘lda ulaymiz.',
    pickMethod: 'To‘lov usulini tanlang',
    usage: { links: 'Oylik havolalar', qr: 'Oylik QR-kodlar', bio: 'Link-in-bio sahifalar', team: 'Jamoa a’zolari', history: 'Statistika tarixi' },
    limitHit: (p: string) => `Limitga yetildi — ko‘prog‘i «${p}»da`, limitTop: 'Limitga yetildi',
    mClick: 'Uzcard va Humo kartalari', mPayme: 'Payme’dagi Uzcard yoki Humo karta', mUzum: 'Uzum ilovasida to‘lov', mInv: 'Hisob-faktura orqali', mInvSub: 'Yuridik shaxslar va YaTT uchun, bank o‘tkazmasi',
    dTitle: '«Bepul»ga o‘tasizmi?', dText: (d: string | null, used: number, lim: number) => `${d ? `To‘langan davr ${d} da tugaydi, so‘ng tarif o‘zi «Bepul»ga o‘tadi — avtoto‘lov yo‘q.` : 'To‘langan davr tugagach, tarif «Bepul»ga o‘tadi.'} «Bepul»da limit — oyiga ${fmtNum(lim)} ta havola, hozir ${fmtNum(used)} ta yaratilgan. Mavjud havolalar ishlaydi.`, dConfirm: 'Tushunarli', cancel: 'Bekor qilish',
    downMsg: (d: string | null) => d ? `Tarif ${d} da o‘zgaradi` : 'Tarif davr tugagach o‘zgaradi',
    pendingT: 'To‘lov tasdig‘i kutilmoqda', pendingX: 'To‘lovni ilovada yoki SMS orqali tasdiqlang. Kabinetga qaytishingiz mumkin — holat o‘zi yangilanadi.', polling: 'Holat har 5 soniyada tekshiriladi', toCabinet: 'Kabinetga qaytish',
    okT: (p: string) => `To‘lov o‘tdi — «${p}» tarifi faollashtirildi`, okX: 'Yangi limitlar allaqachon amal qilmoqda.', receiptNo: 'Hisob', validUntil: 'Amal qiladi', toDash: 'Kabinetga',
    failT: 'To‘lov o‘tmadi', failX: 'Pul yechilmadi. Qayta urinib ko‘ring yoki boshqa usulni tanlang.', otherMethod: 'Boshqa usul',
    loadErr: 'To‘lov ma’lumotlarini yuklab bo‘lmadi', retry: 'Qayta urinish', loading: 'Yuklanmoqda',
  },
};

function planDesc(l: Limits, lang: Lang): string {
  const ru = lang === 'ru';
  const parts = [ru ? `${fmtNum(l.linksPerMonth)} ссылок в месяц` : `oyiga ${fmtNum(l.linksPerMonth)} ta havola`, ru ? `статистика ${historyLabel(l.historyDays, lang)}` : `${historyLabel(l.historyDays, lang)}lik statistika`];
  if (l.domains) parts.push(ru ? (l.domains === 1 ? 'свой домен' : `${l.domains} доменов`) : `${l.domains} ta domen`);
  if (l.team > 1) parts.push(ru ? `команда до ${l.team}` : `${l.team} kishilik jamoa`);
  if (l.api && !l.domains) parts.push('API');
  return parts.join(', ');
}

type Provider = 'click' | 'payme' | 'uzum';
const PROVIDERS: Provider[] = ['click', 'payme', 'uzum'];
const PROVIDER_NAME: Record<Provider, string> = { click: 'Click', payme: 'Payme', uzum: 'Uzum Bank' };
const PROVIDER_LOGO: Record<Provider, string> = { click: 'Click', payme: 'Payme', uzum: 'Uzum' };

interface InvoiceState { id: string; number: string; status: string; amount: number; plan: PlanId; period: 'month' | 'year' }

function Skeleton({ label }: { label: string }) {
  return (
    <div className="grid c3 g4" aria-busy="true" aria-label={label}>
      <div className="card card-b span2 col g5"><div className="sk sk-line l" style={{ width: '30%' }} /><div className="sk sk-kpi" /><div className="grid c2 g5">{[1, 2, 3, 4].map((x) => <div key={x} className="col g2"><div className="sk sk-line" /><div className="sk sk-line" /></div>)}</div></div>
      <div className="card card-b col g4"><div className="sk sk-line l" style={{ width: '50%' }} /><div className="sk sk-line" /><div className="sk sk-line" style={{ width: '70%' }} /></div>
    </div>
  );
}

/** Результат оплаты после возврата от провайдера: ожидание (опрос раз в 5 с) / успех / ошибка. */
function Result({ invoiceId, onDone }: { invoiceId: string; onDone(): void }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const { refresh } = useAuth();
  const nav = useNavigate();
  const [inv, setInv] = useState<InvoiceState | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [until, setUntil] = useState<number | null>(null);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try {
        const r = await api.get<InvoiceState>(`/billing/invoices/${encodeURIComponent(invoiceId)}`);
        if (stop) return;
        setInv(r);
        setErr(null);
        if (r.status === 'pending') { timer = setTimeout(tick, 5000); return; }
        if (r.status === 'paid') {
          await refresh();
          const b = await api.get<BillingT>('/billing');
          if (!stop) setUntil(b.planUntil);
        }
      } catch (e) {
        console.error('invoice poll', e);
        if (stop) return;
        setErr(e);
        if (!(e instanceof ApiErr && e.status === 404)) timer = setTimeout(tick, 5000);
      }
    };
    void tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [invoiceId, refresh]);

  const status = inv?.status ?? (err instanceof ApiErr && err.status === 404 ? 'failed' : 'pending');
  const pName = inv ? planName(inv.plan, lang) : '';
  const total = inv ? fmtNum(inv.amount) : '';
  const R = status === 'paid'
    ? { ico: 'stub-ico ok', icon: 'ok', title: t.okT(pName), text: t.okX }
    : status === 'pending'
      ? { ico: 'stub-ico', icon: 'loader', title: t.pendingT, text: t.pendingX }
      : { ico: 'stub-ico err', icon: 'x-circle', title: t.failT, text: t.failX };
  return (
    <div className="card" style={{ maxWidth: 560, margin: '0 auto', width: '100%' }}>
      <div className="card-b col g4 acc-result">
        <span className={R.ico}><I n={R.icon} s={24} className={status === 'pending' ? 'spin acc' : ''} /></span>
        <h2 className="t20 fw7">{R.title}</h2>
        <p className="muted">{R.text}</p>
        {status === 'paid' && inv && (
          <div className="card w100 col g2 p4" style={{ textAlign: 'left' }}>
            <div className="row between t12"><span className="muted">{t.receiptNo}</span><span className="mono nowrap">{inv.number}</span></div>
            <div className="row between t12"><span className="muted">{t.plan}</span><span>{pName} · {inv.period === 'year' ? t.m12 : t.m1}</span></div>
            {until && <div className="row between t12"><span className="muted">{t.validUntil}</span><span className="tnum">{fmtDate(until)}</span></div>}
            <div className="row between"><span className="fw6">{t.total}</span><span className="fw7 tnum nowrap">{total} {t.sum}</span></div>
          </div>
        )}
        <div className="row g2 wrap jc">
          {status === 'pending' && <button type="button" className="btn btn-outline" onClick={onDone}><I n="arrow-l" />{t.toCabinet}</button>}
          {status === 'paid' && <button type="button" className="btn btn-primary" onClick={() => nav('/app')}><I n="dashboard" />{t.toDash}</button>}
          {status !== 'pending' && status !== 'paid' && <button type="button" className="btn btn-outline" onClick={onDone}><I n="card" />{t.otherMethod}</button>}
        </div>
        {status === 'pending' && <p className="t12 muted row g1"><I n="refresh" s={12} className="spin" />{t.polling}</p>}
      </div>
    </div>
  );
}

export default function Billing(_props: Record<string, unknown>) {
  const t = useT(T);
  const { lang } = usePrefs();
  const me = useMe();
  const { config } = useAuth();
  const [sp, setSp] = useSearchParams();
  const invoiceId = sp.get('invoice');
  const { data, error, loading, reload } = useApi<BillingT>('/billing');
  const bio = useApi<{ page: { publishedAt: number | null } | null }>('/me/bio');
  const bioUsed = bio.data?.page?.publishedAt ? 1 : 0;
  const [mode, setMode] = useState<'overview' | 'change' | 'checkout'>('overview');
  const [yearly, setYearly] = useState(true);
  const [sel, setSel] = useState<PlanId | null>(null);
  const [method, setMethod] = useState<Provider | 'invoice' | null>(null);
  const [down, setDown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payErr, setPayErr] = useState('');

  const cur = data?.plan ?? me.user.plan;
  const plans = config?.plans ?? [];
  const curPlan = plans.find((p) => p.id === cur);
  const providers = data?.providers ?? config?.payments ?? { click: false, payme: false, uzum: false };
  const anyProvider = PROVIDERS.some((p) => providers[p]);
  const options = PLAN_ORDER.filter((id) => id !== cur);
  const selId = sel && sel !== cur ? sel : options.find((id) => id !== 'free') ?? options[0];
  const selPlan = plans.find((p) => p.id === selId);
  const monthly = selPlan ? (yearly ? selPlan.priceYearMonthly : selPlan.priceMonth) : 0;
  const total = monthly * (yearly ? 12 : 1);
  const vat = Math.round((total * 12) / 112);
  const until = data?.planUntil ?? me.user.planUntil;
  const untilStr = until ? fmtDate(until) : null;

  useEffect(() => {
    if (method === null && anyProvider) setMethod(PROVIDERS.find((p) => providers[p]) ?? null);
  }, [anyProvider, method, providers]);

  const usage = useMemo(() => {
    const l = me.limits, u = me.usage;
    const nextOf = (ok: (x: Limits) => boolean) => {
      const i = PLAN_ORDER.indexOf(cur);
      const n = PLAN_ORDER.slice(i + 1).map((id) => plans.find((p) => p.id === id)).find((p) => p && ok(p.limits));
      return n ? planName(n.id, lang) : null;
    };
    const rows: { k: string; l: string; used: number; max: number; v: string; next: string | null }[] = [
      { k: 'links', l: t.usage.links, used: u.linksMonth, max: l.linksPerMonth, v: `${fmtNum(u.linksMonth)} / ${fmtNum(l.linksPerMonth)}`, next: nextOf((x) => x.linksPerMonth > l.linksPerMonth) },
      { k: 'qr', l: t.usage.qr, used: u.qrMonth, max: l.qrPerMonth, v: `${fmtNum(u.qrMonth)} / ${fmtNum(l.qrPerMonth)}`, next: nextOf((x) => x.qrPerMonth > l.qrPerMonth) },
      { k: 'bio', l: t.usage.bio, used: bioUsed, max: l.bioPages, v: `${bioUsed} / ${fmtNum(l.bioPages)}`, next: nextOf((x) => x.bioPages > l.bioPages) },
      { k: 'team', l: t.usage.team, used: 1, max: l.team, v: `1 / ${fmtNum(l.team)}`, next: nextOf((x) => x.team > l.team) },
      { k: 'history', l: t.usage.history, used: l.historyDays, max: l.historyDays, v: historyLabel(l.historyDays, lang), next: null },
    ];
    return rows;
  }, [me, cur, plans, lang, t, bioUsed]);

  const pay = async () => {
    if (!selPlan || !method || method === 'invoice') return;
    setBusy(true);
    setPayErr('');
    try {
      const r = await api.post<{ invoiceId: string; number: string; url: string }>('/billing/checkout', { plan: selPlan.id, period: yearly ? 'year' : 'month', provider: method });
      window.location.assign(r.url);
    } catch (e) {
      console.error('checkout', e);
      setPayErr(errText(e, lang));
      setBusy(false);
    }
  };

  const proceed = () => {
    if (selId === 'free') { setDown(true); return; }
    setPayErr('');
    setMode('checkout');
    window.scrollTo(0, 0);
  };

  const sub = me.user.company || me.user.name || fmtPhone(me.user.phone);

  let body;
  if (invoiceId) {
    body = <Result invoiceId={invoiceId} onDone={() => { setSp({}, { replace: true }); setMode('overview'); void reload(); }} />;
  } else if (error && !data) {
    body = (
      <div className="card empty" role="alert">
        <span className="ico err"><I n="alert" s={20} /></span>
        <p className="t16 fw6">{t.loadErr}</p>
        <p className="muted">{errText(error, lang)}</p>
        <button type="button" className="btn btn-outline" onClick={() => void reload()}><I n="refresh" />{t.retry}</button>
      </div>
    );
  } else if ((loading && !data) || !config) {
    body = <Skeleton label={t.loading} />;
  } else if (mode === 'overview') {
    const priceNow = curPlan ? (data?.subscription?.period === 'year' ? curPlan.priceYearMonthly : curPlan.priceMonth) : 0;
    body = (
      <div className="grid c3 g4">
        <div className="card span2">
          <div className="card-h"><div className="row g2"><p className="t16 fw6">{t.current}</p><span className="badge b-acc">{planName(cur, lang)}</span></div><span className="t12 muted nowrap">{cur === 'free' ? t.forever : untilStr ? t.until(untilStr) : t.forever}</span></div>
          <div className="card-b col g5">
            <div className="row between wrap g4">
              <p><span className="t32 fw7 tnum nowrap">{fmtNum(priceNow)}</span> <span className="muted">{t.perMonth}</span></p>
              <div className="row g2 wrap"><button type="button" className="btn btn-primary" onClick={() => { setSel(null); setMode('change'); }}>{t.changePlan}</button></div>
            </div>
            <div className="grid c2 g5">
              {usage.map((u) => {
                const pct = Math.min(100, Math.round((u.used / Math.max(1, u.max)) * 100));
                const full = u.k !== 'history' && u.used >= u.max;
                return (
                  <div key={u.k} className="col g2">
                    <div className="row between t12 g2"><span className="fw5 trunc">{u.l}</span><span className="tnum muted nowrap">{u.v}</span></div>
                    <div className={'progress' + (full ? ' p-warn' : '')} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={u.l}><span style={{ width: pct + '%' }} /></div>
                    {full && <p className="t12 warn">{u.next ? t.limitHit(u.next) : t.limitTop}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-h"><p className="t16 fw6">{t.method}</p></div>
          <div className="card-b col g4">
            <div className="row g2 wrap">{PROVIDERS.map((p) => <span key={p} className="paylogo">{PROVIDER_LOGO[p]}</span>)}</div>
            <p className="t12 muted">{t.methodText}</p>
            {!anyProvider && <p className="t12 row g2"><SoonBadge lang={lang} /></p>}
            <div className="hr" />
            {cur === 'free'
              ? <p className="t12 muted">{t.freeNote}</p>
              : <div className="col g1"><span className="t12 muted">{t.paidUntil}</span><p className="fw6 tnum">{untilStr ?? t.forever}</p></div>}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => {
              if (cur === 'free') { setSel(null); setMode('change'); return; }
              setSel(cur); setYearly(data?.subscription?.period !== 'month'); setMode('checkout');
            }}>{cur === 'free' ? t.choosePlan : t.renew}</button>
          </div>
        </div>
      </div>
    );
  } else if (mode === 'change') {
    body = (
      <div className="col g4">
        <div className="row between wrap g3">
          <p className="t20 fw6">{t.choose}</p>
          <div className="seg" role="group">
            <button type="button" className={yearly ? '' : 'is-on'} onClick={() => setYearly(false)}>{t.monthly}</button>
            <button type="button" className={yearly ? 'is-on' : ''} onClick={() => setYearly(true)}>{t.yearly} · −20%</button>
          </div>
        </div>
        <div className="grid c3 g4" role="radiogroup" aria-label={t.choose}>
          {options.map((id) => {
            const p = plans.find((x) => x.id === id);
            if (!p) return null;
            const on = id === selId;
            return (
              <button key={id} type="button" role="radio" aria-checked={on} className={'radio-card acc-plan' + (on ? ' is-on' : '')} onClick={() => setSel(id)}>
                <span className="row between"><span className="row g2"><span className="radio-dot" /><span className="t16 fw6">{planName(id, lang)}</span></span></span>
                <span><span className="t24 fw7 tnum nowrap">{fmtNum(yearly ? p.priceYearMonthly : p.priceMonth)}</span> <span className="muted">{t.perMonth}</span></span>
                <span className="t12 muted">{planDesc(p.limits, lang)}</span>
              </button>
            );
          })}
        </div>
        <div className="row g2" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => setMode('overview')}>{t.back}</button>
          <button type="button" className="btn btn-primary" onClick={proceed}>{t.continue}</button>
        </div>
      </div>
    );
  } else {
    const M: { id: Provider | 'invoice'; logo: string; name: string; sub: string; ok: boolean }[] = [
      { id: 'click', logo: PROVIDER_LOGO.click, name: PROVIDER_NAME.click, sub: t.mClick, ok: providers.click },
      { id: 'payme', logo: PROVIDER_LOGO.payme, name: PROVIDER_NAME.payme, sub: t.mPayme, ok: providers.payme },
      { id: 'uzum', logo: PROVIDER_LOGO.uzum, name: PROVIDER_NAME.uzum, sub: t.mUzum, ok: providers.uzum },
      { id: 'invoice', logo: '', name: t.mInv, sub: t.mInvSub, ok: false },
    ];
    const canPay = !!method && method !== 'invoice' && providers[method] && !busy;
    body = (
      <div className="grid c3 g6" style={{ alignItems: 'start' }}>
        <div className="span2 col g4">
          <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', marginLeft: -12 }} onClick={() => setMode('change')}><I n="arrow-l" />{t.back}</button>
          {!anyProvider && (
            <div className="alert a-info" role="status"><I n="info" /><div className="col g1 grow"><p className="fw6">{t.soonTitle}</p><p className="muted">{t.soonText}</p></div></div>
          )}
          <div className="card">
            <div className="card-h"><p className="t16 fw6">{t.payWith}</p></div>
            <div className="card-b col g3" role="radiogroup" aria-label={t.payWith}>
              {M.map((m) => {
                const on = method === m.id && m.ok;
                return (
                  <button key={m.id} type="button" role="radio" aria-checked={on} aria-disabled={!m.ok} className={'radio-card' + (on ? ' is-on' : '') + (m.ok ? '' : ' acc-off')} onClick={() => { if (m.ok) setMethod(m.id); }}>
                    <span className="radio-dot" />
                    <span className="paylogo">{m.logo || <I n="building" />}</span>
                    <span className="col g0 grow minw0" style={{ alignItems: 'flex-start' }}><span className="fw5">{m.name}</span><span className="t12 muted acc-wrap">{m.sub}</span></span>
                    {!m.ok && <SoonBadge lang={lang} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="card acc-sticky">
          <div className="card-h"><p className="t16 fw6">{t.summary}</p></div>
          <div className="card-b col g3">
            <div className="row between"><span className="muted">{t.plan}</span><span className="fw5">{planName(selId, lang)}</span></div>
            <div className="row between"><span className="muted">{t.period}</span><span className="fw5">{yearly ? t.m12 : t.m1}</span></div>
            <div className="row between"><span className="muted">{t.priceLine}</span><span className="tnum nowrap">{fmtNum(monthly)} × {yearly ? 12 : 1}</span></div>
            <div className="hr" />
            <div className="row between"><span className="fw6">{t.total}</span><span className="t20 fw7 tnum nowrap">{fmtNum(total)} {t.sum}</span></div>
            <p className="t12 muted">{t.vat} <span className="tnum nowrap">{fmtNum(vat)}</span> {t.sum}</p>
            {payErr && <p className="ferr" role="alert"><I n="alert" s={12} />{payErr}</p>}
            <button type="button" className="btn btn-primary btn-lg w100" onClick={() => void pay()} disabled={!canPay} title={canPay ? undefined : anyProvider ? t.pickMethod : t.soonTitle}>
              {busy && <I n="loader" className="spin" />}<span className="tnum">{`${t.pay} ${fmtNum(total)} ${t.sum}`}</span>
            </button>
            <p className="t12 muted">{t.terms} <Link to="/terms">{t.offer}</Link>.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="content">
      <div className="page-h">
        <div className="col g1"><h1 className="t24 fw7">{t.title}</h1>{sub && <p className="muted">{sub}</p>}</div>
        <Link to="/app/billing/payments" className="btn btn-outline"><I n="receipt" />{t.history}</Link>
      </div>
      {body}
      <Modal open={down} onClose={() => setDown(false)} title={t.dTitle} sub={t.dText(untilStr, me.usage.linksMonth, plans.find((p) => p.id === 'free')?.limits.linksPerMonth ?? 0)}
        footer={<>
          <button type="button" className="btn btn-outline" onClick={() => setDown(false)}>{t.cancel}</button>
          <button type="button" className="btn btn-primary" onClick={() => { setDown(false); setMode('overview'); toast(t.downMsg(untilStr), { kind: 'info' }); }}>{t.dConfirm}</button>
        </>} />
    </main>
  );
}
