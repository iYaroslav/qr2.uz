// Тарифы — порт prototype/Pricing.dc.html. Цены и лимиты — из GET /api/config (сумы с НДС).
// Корпоративный запрос: отдельного API нет — форма собирает письмо в поддержку (mailto).
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth } from '../lib/auth';
import { fmtNum, maskPhone } from '../lib/format';
import { I } from '../components/ui';
import { PLAN_TITLE, PublicFooter, PublicHeader, REC_PLAN, compareRows, planItems, useTitle, type Cell, type PlanInfo } from '../components/Public';
import '../styles/pages-public.css';

const T = {
  ru: {
    docTitle: 'Тарифы QR2.uz — цены в сумах',
    title: 'Тарифы QR2.uz', sub: 'Начните бесплатно и переходите на платный тариф, когда понадобятся статистика за долгий период, свой домен или команда.',
    period: 'Период оплаты', monthly: 'Помесячно', yearly: 'За год', save: 'За год — скидка 20%', rec: 'Рекомендуем', per: 'сум/мес',
    forever: 'Навсегда', perMonth: 'Оплата раз в месяц', perYear: (s: string) => `${s} сум в год`,
    ctaFree: 'Начать бесплатно', ctaPlan: (n: string) => `Выбрать «${n}»`, current: 'Ваш тариф', loading: 'Загружаем тарифы', loadErr: 'Не удалось загрузить тарифы. Обновите страницу.',
    desc: { free: 'Попробовать сокращение и QR', start: 'Для небольшого магазина или кафе', business: 'Для бизнеса с рекламой и командой', pro: 'Для агентств и разработчиков' },
    vat: 'Цены указаны с НДС. Оплата картой через Click, Payme, Uzum или по счёту для юрлиц.', feature: 'Возможность', plan: 'Тариф', yes: 'Есть', no: 'Нет',
    showCmp: 'Сравнить все возможности', hideCmp: 'Скрыть сравнение',
    corpTitle: 'Корпоративный тариф', corpText: 'Для сетей магазинов, банков, операторов и агентств с большим объёмом ссылок. Подготовим договор и условия под ваши задачи.',
    corpItems: ['Объём ссылок и доменов под вас', 'SLA и выделенный менеджер', 'Договор, счёт, акты, ЭЦП', 'SSO и журнал действий'],
    company: 'Компания', companyPh: 'ООО «Dilnoza Trade»', inn: 'ИНН', innErr: 'ИНН — 9 цифр', contact: 'Телефон для связи', phoneErr: 'Введите 9 цифр номера после +998',
    volume: 'Ссылок в месяц', vols: ['До 50 000', '50 000 – 500 000', 'Больше 500 000'],
    comment: 'Комментарий', commentPh: 'Расскажите о задаче: сколько точек, какие интеграции нужны', reply: 'Ответим в течение рабочего дня.', send: 'Отправить запрос',
    sentTitle: 'Письмо подготовлено', sentText: 'Мы открыли почтовую программу с заполненным запросом — отправьте письмо, и менеджер свяжется с вами в течение рабочего дня.', again: 'Заполнить заново',
    mailSubject: 'Корпоративный тариф QR2.uz',
  },
  uz: {
    docTitle: 'QR2.uz tariflari — narxlar so‘mda',
    title: 'QR2.uz tariflari', sub: 'Bepul boshlang va uzoq muddatli statistika, o‘z domeningiz yoki jamoa kerak bo‘lganda pullik tarifga o‘ting.',
    period: 'To‘lov davri', monthly: 'Oylik', yearly: 'Yillik', save: 'Yillik — 20% chegirma', rec: 'Tavsiya etamiz', per: 'so‘m/oy',
    forever: 'Doimiy', perMonth: 'Har oy to‘lov', perYear: (s: string) => `yiliga ${s} so‘m`,
    ctaFree: 'Bepul boshlash', ctaPlan: (n: string) => `«${n}»ni tanlash`, current: 'Sizning tarifingiz', loading: 'Tariflar yuklanmoqda', loadErr: 'Tariflarni yuklab bo‘lmadi. Sahifani yangilang.',
    desc: { free: 'Qisqartirish va QR’ni sinab ko‘rish', start: 'Kichik do‘kon yoki kafe uchun', business: 'Reklama va jamoali biznes uchun', pro: 'Agentliklar va dasturchilar uchun' },
    vat: 'Narxlar QQS bilan ko‘rsatilgan. Click, Payme, Uzum orqali karta bilan yoki yuridik shaxslar uchun hisob-faktura orqali to‘lov.', feature: 'Imkoniyat', plan: 'Tarif', yes: 'Bor', no: 'Yo‘q',
    showCmp: 'Barcha imkoniyatlarni solishtirish', hideCmp: 'Solishtirishni yashirish',
    corpTitle: 'Korporativ tarif', corpText: 'Havolalar hajmi katta bo‘lgan do‘konlar tarmoqlari, banklar, operatorlar va agentliklar uchun. Shartnoma va shartlarni vazifangizga moslab tayyorlaymiz.',
    corpItems: ['Sizga mos havola va domenlar hajmi', 'SLA va shaxsiy menejer', 'Shartnoma, hisob, dalolatnoma, ERI', 'SSO va harakatlar jurnali'],
    company: 'Kompaniya', companyPh: '«Dilnoza Trade» MChJ', inn: 'STIR', innErr: 'STIR — 9 ta raqam', contact: 'Aloqa uchun telefon', phoneErr: '+998 dan keyin 9 ta raqamni kiriting',
    volume: 'Oyiga havolalar', vols: ['50 000 tagacha', '50 000 – 500 000', '500 000 dan ortiq'],
    comment: 'Izoh', commentPh: 'Vazifa haqida yozing: nechta filial, qanday integratsiyalar kerak', reply: 'Bir ish kuni ichida javob beramiz.', send: 'So‘rov yuborish',
    sentTitle: 'Xat tayyorlandi', sentText: 'To‘ldirilgan so‘rov bilan pochta dasturini ochdik — xatni yuboring, menejer bir ish kuni ichida siz bilan bog‘lanadi.', again: 'Qaytadan to‘ldirish',
    mailSubject: 'QR2.uz korporativ tarifi',
  },
};

function CellView({ c, t }: { c: Cell; t: typeof T.ru }) {
  if (c === true) return <span className="i i-check acc" role="img" aria-label={t.yes} />;
  if (c === false) return <span className="muted" aria-label={t.no}>—</span>;
  return <>{c}</>;
}

function Compare({ plans }: { plans: PlanInfo[] }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const [mPlan, setMPlan] = useState(Math.max(0, plans.findIndex((p) => p.id === REC_PLAN)));
  const rows = compareRows(plans, lang);
  const name = (p: PlanInfo) => PLAN_TITLE[p.id][lang === 'ru' ? 0 : 1];
  return (
    <section style={{ padding: '0 0 64px' }}>
      <div className="container col g4">
        <button type="button" className="btn btn-outline" style={{ alignSelf: 'center' }} aria-expanded={open} aria-controls="cmp" onClick={() => setOpen(!open)}>
          {open ? t.hideCmp : t.showCmp}<I n={open ? 'chev-u' : 'chev-d'} />
        </button>
        {open && (
          <div className="card" id="cmp">
            <div className="dk tbl-wrap">
              <table className="tbl">
                <thead><tr><th style={{ width: '32%' }}>{t.feature}</th>{plans.map((p) => <th key={p.id} className={p.id === REC_PLAN ? 'acc' : ''}>{name(p)}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.f}><td className="fw5">{r.f}</td>{r.cells.map((c, i) => <td key={i}><CellView c={c} t={t} /></td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mb col g0">
              <div className="p4" style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="seg w100" role="group" aria-label={t.plan} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                  {plans.map((p, i) => <button key={p.id} type="button" className={mPlan === i ? 'is-on' : ''} aria-pressed={mPlan === i} onClick={() => setMPlan(i)} style={{ justifyContent: 'center' }}>{name(p)}</button>)}
                </div>
              </div>
              {rows.map((r) => {
                const c = r.cells[mPlan];
                return (
                  <div key={r.f} className="row between g4 px4 py3" style={{ borderBottom: '1px solid var(--border)' }}>
                    <span className="muted">{r.f}</span>
                    <span className="fw5 right">{c === true ? <span className="row g1"><I n="check" className="acc" />{t.yes}</span> : c === false ? <span className="muted">— {t.no}</span> : c}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function CorpForm() {
  const t = useT(T);
  const [company, setCompany] = useState('');
  const [inn, setInn] = useState('');
  const [phone, setPhone] = useState('');
  const [vol, setVol] = useState(0);
  const [comment, setComment] = useState('');
  const [innErr, setInnErr] = useState(false);
  const [phoneErr, setPhoneErr] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const innOk = inn.replace(/\D/g, '').length === 9;
    const ph = phone.replace(/\D/g, '');
    const phoneOk = ph.length === 0 || ph.length === 9;
    setInnErr(!innOk);
    setPhoneErr(!phoneOk);
    if (!innOk || !phoneOk) return;
    const body = [
      `${t.company}: ${company.trim()}`,
      `${t.inn}: ${inn.replace(/\D/g, '')}`,
      ph ? `${t.contact}: ${maskPhone(ph)}` : '',
      `${t.volume}: ${t.vols[vol]}`,
      comment.trim() ? `\n${comment.trim()}` : '',
    ].filter(Boolean).join('\n');
    window.location.href = `mailto:support@qr2.uz?subject=${encodeURIComponent(t.mailSubject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  if (sent) {
    return (
      <div className="card-b col g3" style={{ alignItems: 'center', textAlign: 'center', padding: '48px 24px' }} role="status">
        <span className="stub-ico" style={{ color: 'var(--success)' }}><I n="ok" s={24} /></span>
        <p className="t20 fw6">{t.sentTitle}</p><p className="muted">{t.sentText}</p>
        <button type="button" className="btn btn-outline" onClick={() => setSent(false)}>{t.again}</button>
      </div>
    );
  }
  return (
    <form className="card-b col g4" onSubmit={submit} noValidate>
      <div className="grid c2 g4">
        <div className="field"><label className="label" htmlFor="co">{t.company}</label><input id="co" className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder={t.companyPh} autoComplete="organization" maxLength={120} /></div>
        <div className="field">
          <label className="label" htmlFor="inn">{t.inn}</label>
          <input id="inn" className={'input mono' + (innErr ? ' is-error' : '')} inputMode="numeric" placeholder="301 234 567" value={inn} maxLength={11}
            onChange={(e) => { setInn(e.target.value.replace(/[^\d ]/g, '')); setInnErr(false); }} aria-invalid={innErr} aria-describedby={innErr ? 'inn-e' : undefined} />
          {innErr && <p className="ferr" id="inn-e"><I n="alert" s={12} />{t.innErr}</p>}
        </div>
        <div className="field">
          <label className="label" htmlFor="cp">{t.contact}</label>
          <div className={'ig' + (phoneErr ? ' is-error' : '')}>
            <span className="add mono">+998</span>
            <input id="cp" type="tel" inputMode="numeric" className="mono" placeholder="90 123-45-67" value={phone} autoComplete="tel-national"
              onChange={(e) => { setPhone(maskPhone(e.target.value).slice(5)); setPhoneErr(false); }} aria-invalid={phoneErr} aria-describedby={phoneErr ? 'cp-e' : undefined} />
          </div>
          {phoneErr && <p className="ferr" id="cp-e"><I n="alert" s={12} />{t.phoneErr}</p>}
        </div>
        <div className="field">
          <label className="label" htmlFor="vol">{t.volume}</label>
          <select id="vol" className="input select" value={vol} onChange={(e) => setVol(Number(e.target.value))}>
            {t.vols.map((v, i) => <option key={v} value={i}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="field"><label className="label" htmlFor="cm">{t.comment}</label><textarea id="cm" className="input textarea" value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} placeholder={t.commentPh} /></div>
      <div className="row between wrap g3"><p className="t12 muted">{t.reply}</p><button type="submit" className="btn btn-primary">{t.send}</button></div>
    </form>
  );
}

export default function Pricing() {
  const t = useT(T);
  const { lang } = usePrefs();
  const { config, me } = useAuth();
  const [yearly, setYearly] = useState(false);
  useTitle(t.docTitle);
  const name = (p: PlanInfo) => PLAN_TITLE[p.id][lang === 'ru' ? 0 : 1];

  return (
    <div className="stage" style={{ background: 'var(--background)' }}>
      <PublicHeader active="pricing" />
      <main>
        <section style={{ padding: '64px 0 48px' }}>
          <div className="container col g8">
            <div className="col g4" style={{ alignItems: 'center', textAlign: 'center' }}>
              <h1 className="t48 fw7">{t.title}</h1>
              <p className="t16 muted" style={{ maxWidth: 600 }}>{t.sub}</p>
              <div className="row g3 wrap jc">
                <div className="seg" role="group" aria-label={t.period}>
                  <button type="button" className={yearly ? '' : 'is-on'} aria-pressed={!yearly} onClick={() => setYearly(false)}>{t.monthly}</button>
                  <button type="button" className={yearly ? 'is-on' : ''} aria-pressed={yearly} onClick={() => setYearly(true)}>{t.yearly}</button>
                </div>
                <span className="badge b-ok">{t.save}</span>
              </div>
            </div>

            {!config ? (
              <div className="grid c4 g4" aria-busy="true" aria-label={t.loading}>
                {[1, 2, 3, 4].map((x) => <div key={x} className="card p6 col g4"><div className="sk sk-line l" style={{ width: '50%' }} /><div className="sk sk-line" /><div className="sk sk-kpi" style={{ width: 140 }} /><div className="sk" style={{ height: 40 }} />{[1, 2, 3, 4].map((y) => <div key={y} className="sk sk-line" />)}</div>)}
              </div>
            ) : (
              <div className="grid c4 g4">
                {config.plans.map((p) => {
                  const rec = p.id === REC_PLAN;
                  const price = yearly ? p.priceYearMonthly : p.priceMonth;
                  const note = !p.priceMonth ? t.forever : yearly ? t.perYear(fmtNum(p.priceYearMonthly * 12)) : t.perMonth;
                  const isCur = me?.user.plan === p.id;
                  const href = me ? (p.id === 'free' ? '/app' : '/app/billing') : '/signup?next=' + encodeURIComponent(p.id === 'free' ? '/app' : '/app/billing');
                  return (
                    <div key={p.id} className={'card p6 col g4 price' + (rec ? ' is-rec' : '')}>
                      <div className="row between g2"><p className="t20 fw6">{name(p)}</p>{rec && <span className="badge b-acc">{t.rec}</span>}</div>
                      <p className="muted" style={{ minHeight: 40 }}>{t.desc[p.id]}</p>
                      <div className="col g1">
                        <p><span className="t32 fw7 tnum">{fmtNum(price)}</span> <span className="muted">{t.per}</span></p>
                        <p className="t12 muted" style={{ minHeight: 16 }}>{note}</p>
                      </div>
                      {isCur ? (
                        <span className="btn btn-secondary w100 is-disabled" aria-disabled="true"><I n="check" />{t.current}</span>
                      ) : (
                        <Link to={href} className={rec ? 'btn btn-primary w100' : 'btn btn-outline w100'}>{p.id === 'free' ? t.ctaFree : t.ctaPlan(name(p))}</Link>
                      )}
                      <div className="hr" />
                      <ul className="col g2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                        {planItems(p, lang, false).map((it) => <li key={it} className="row g2 ai-start"><span className="i i-check acc" aria-hidden="true" style={{ marginTop: 2 }} /><span>{it}</span></li>)}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="t12 muted center">{t.vat}</p>
          </div>
        </section>

        {config && <Compare plans={config.plans} />}

        <section id="corp" style={{ padding: '64px 0 80px', background: 'var(--surface)', borderTop: '1px solid var(--border)' }}>
          <div className="container grid c2 g12">
            <div className="col g3">
              <span className="feat"><span className="ico"><I n="building" s={20} /></span></span>
              <h2 className="t32 fw7">{t.corpTitle}</h2>
              <p className="t16 muted">{t.corpText}</p>
              <ul className="col g2" style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                {t.corpItems.map((it) => <li key={it} className="row g2"><I n="check" className="acc" />{it}</li>)}
              </ul>
            </div>
            <div className="card"><CorpForm /></div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
