// Лендинг — порт prototype/Main.dc.html. Тарифы — из GET /api/config; фрагменты интерфейса в hero и превью
// статистики — иллюстрация (так и подписано: «данные условные, интерфейс настоящий»).
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { useAuth } from '../lib/auth';
import { fmtNum } from '../lib/format';
import { QR_DEFAULTS } from '../lib/qr';
import { I } from '../components/ui';
import { Chart } from '../components/Chart';
import { RegionMap } from '../components/RegionMap';
import { QrCode } from '../components/QrCode';
import { Faq, PLAN_TITLE, PublicFooter, PublicHeader, REC_PLAN, planItems, useTitle } from '../components/Public';
import '../styles/pages-public.css';

const T = {
  ru: {
    docTitle: 'QR2.uz — короткие ссылки и QR-коды со статистикой',
    start: 'Начать бесплатно', cabinet: 'Перейти в кабинет', seePricing: 'Посмотреть тарифы',
    heroChip: 'Работает в сети TAS-IX',
    h1: 'Короткие ссылки и QR-коды со статистикой для бизнеса в Узбекистане',
    sub: 'Создавайте короткие ссылки и QR для Instagram, Telegram, меню и упаковки — и смотрите, сколько переходов, из каких регионов и с каких устройств. Переходы идут через TAS-IX: быстро и без расхода трафика у пользователей из Узбекистана.',
    heroNotes: ['Бесплатный тариф без карты', 'Ссылки и QR-коды', 'Интерфейс на русском и узбекском'],
    fragAria: 'Фрагмент интерфейса: карточка ссылки со статистикой', fragName: 'Меню чайханы — QR на столах',
    fragKpis: [{ l: 'Клики', v: '12 480', d: '18%' }, { l: 'Сканы QR', v: '3 104', d: '24%' }, { l: 'С мобильных', v: '86%', d: '2 п.п.' }],
    fragCaption: 'Так выглядит кабинет: данные условные, интерфейс настоящий.',
    tasTitle: 'Быстро и бесплатно для пользователей Узбекистана',
    tasText: 'QR2.uz размещён в TAS-IX — узбекской сети обмена трафиком. Переход по короткой ссылке обрабатывается внутри страны, без зарубежных серверов, и не расходует платный внешний трафик посетителя.',
    tasFacts: [
      { icon: 'server', title: 'Редирект внутри страны', text: 'Сервер переадресации подключён к TAS-IX, ответ приходит без лишних маршрутов.' },
      { icon: 'network', title: 'Трафик не тарифицируется', text: 'Для абонентов узбекских операторов переход по ссылке бесплатный по трафику.' },
      { icon: 'globe', title: 'Назначение — любой сайт', text: 'Ссылки ведут куда угодно. Если сайт тоже в TAS-IX, кабинет отметит это чипом.' },
    ],
    featTitle: 'Всё для ссылок в одном кабинете', featSub: 'Инструменты для магазинов, кафе, SMM и агентств — от ссылки в Instagram до QR на упаковке.',
    features: [
      { icon: 'link', title: 'Короткие ссылки', text: 'Свой слаг, теги, срок жизни, пароль и UTM-метки.' },
      { icon: 'qr', title: 'QR-коды', text: 'Цвета, логотип и рамка «Сканируй». PNG и SVG для печати.' },
      { icon: 'chart', title: 'Статистика', text: 'Клики, сканы, регионы Узбекистана, устройства и источники.' },
      { icon: 'page', title: 'Link-in-bio', text: 'Одна страница со всеми ссылками для Instagram и Telegram.' },
      { icon: 'globe', title: 'Свой домен', text: 'Короткие ссылки на домене компании, например go.shop.uz.' },
      { icon: 'code', title: 'API', text: 'Создание ссылок и выгрузка статистики из ваших систем.' },
    ],
    statsTitle: 'Откуда приходят ваши клиенты', statsSub: '14 регионов Узбекистана, устройства и доля сканов QR — в одном отчёте. Пример для меню кафе.', statsCta: 'Попробовать на своих ссылках', d30: 'За 30 дней',
    regionsT: 'Регионы', devicesT: 'Устройства', qrVs: 'QR или клик', qrVsAria: 'Клики по ссылке 63%, сканы QR 37%',
    devices: [{ n: 'Смартфон', c: 10733, p: '86%', w: 100 }, { n: 'Компьютер', c: 1373, p: '11%', w: 13 }, { n: 'Планшет', c: 374, p: '3%', w: 4 }],
    clicks: 'Клики', scans: 'Сканы QR',
    priceTitle: 'Тарифы', priceSub: 'Начните бесплатно. Цены в сумах, оплата Click, Payme, Uzum или по счёту.', priceCta: 'Сравнить тарифы', per: 'сум/мес', recLabel: 'Рекомендуем', ctaFree: 'Начать', ctaPaid: 'Выбрать', priceLoading: 'Загружаем тарифы',
    faqTitle: 'Вопросы и ответы', faqSub: 'Не нашли ответ — напишите в поддержку.',
    faq: [
      ['Чем QR2.uz отличается от других сокращателей?', 'Сервис работает внутри TAS-IX, интерфейс и поддержка на русском и узбекском, оплата через Click, Payme, Uzum или по счёту для юрлиц.'],
      ['Можно ли сократить ссылку без регистрации?', 'Нет. Ссылки создаются только в кабинете — так у каждой ссылки есть владелец, статистика и возможность её отключить. Регистрация по телефону, через Google, Telegram или почту занимает минуту.'],
      ['Куда могут вести ссылки?', 'На любой сайт, кроме фишинговых, вредоносных и запрещённых законом. На опасную ссылку можно пожаловаться — мы проверим её и заблокируем, если она нарушает правила.'],
      ['Можно ли поменять адрес после печати QR?', 'Да. QR ведёт на короткую ссылку, а её назначение меняется в кабинете — тираж перепечатывать не нужно.'],
      ['Как оплатить юрлицу?', 'Оплата по счёту для юрлиц и ИП на тарифах «Бизнес» и «Про» появится вместе с подключением оплаты. Пока напишите на support@qr2.uz.'],
    ] as [string, string][],
  },
  uz: {
    docTitle: 'QR2.uz — statistikali qisqa havolalar va QR-kodlar',
    start: 'Bepul boshlash', cabinet: 'Kabinetga o‘tish', seePricing: 'Tariflarni ko‘rish',
    heroChip: 'TAS-IX tarmog‘ida ishlaydi',
    h1: 'O‘zbekistondagi biznes uchun statistikali qisqa havolalar va QR-kodlar',
    sub: 'Instagram, Telegram, menyu va qadoq uchun qisqa havola va QR yarating — qancha o‘tish bo‘lganini, qaysi hududlardan va qaysi qurilmalardan kelganini ko‘ring. O‘tishlar TAS-IX orqali: tez va O‘zbekistondagi foydalanuvchilar trafigini sarflamasdan.',
    heroNotes: ['Kartasiz bepul tarif', 'Havolalar va QR-kodlar', 'Interfeys rus va o‘zbek tillarida'],
    fragAria: 'Interfeys qismi: statistikali havola kartasi', fragName: 'Choyxona menyusi — stoldagi QR',
    fragKpis: [{ l: 'Bosishlar', v: '12 480', d: '18%' }, { l: 'QR skanerlash', v: '3 104', d: '24%' }, { l: 'Mobil qurilmalardan', v: '86%', d: '2 f.p.' }],
    fragCaption: 'Kabinet shunday ko‘rinadi: ma’lumotlar shartli, interfeys haqiqiy.',
    tasTitle: 'O‘zbekistondagi foydalanuvchilar uchun tez va bepul',
    tasText: 'QR2.uz O‘zbekistonning trafik almashish tarmog‘i — TAS-IX ichida joylashgan. Qisqa havola bo‘yicha o‘tish mamlakat ichida, xorijiy serverlarsiz qayta ishlanadi va tashrif buyuruvchining pullik tashqi trafigini sarflamaydi.',
    tasFacts: [
      { icon: 'server', title: 'Yo‘naltirish mamlakat ichida', text: 'Yo‘naltirish serveri TAS-IX’ga ulangan, javob ortiqcha marshrutlarsiz keladi.' },
      { icon: 'network', title: 'Trafik hisoblanmaydi', text: 'O‘zbek operatorlari abonentlari uchun havola bo‘yicha o‘tish trafik jihatidan bepul.' },
      { icon: 'globe', title: 'Manzil — istalgan sayt', text: 'Havolalar istalgan joyga olib boradi. Sayt ham TAS-IX’da bo‘lsa, kabinet buni belgilaydi.' },
    ],
    featTitle: 'Havolalar uchun hammasi bitta kabinetda', featSub: 'Do‘konlar, kafelar, SMM va agentliklar uchun vositalar — Instagram’dagi havoladan qadoqdagi QR-kodgacha.',
    features: [
      { icon: 'link', title: 'Qisqa havolalar', text: 'O‘z slagingiz, teglar, amal qilish muddati, parol va UTM-teglar.' },
      { icon: 'qr', title: 'QR-kodlar', text: 'Ranglar, logotip va «Skanerlang» ramkasi. Chop etish uchun PNG va SVG.' },
      { icon: 'chart', title: 'Statistika', text: 'Bosishlar, skanerlashlar, O‘zbekiston hududlari, qurilmalar va manbalar.' },
      { icon: 'page', title: 'Link-in-bio', text: 'Instagram va Telegram uchun barcha havolalar bitta sahifada.' },
      { icon: 'globe', title: 'O‘z domeningiz', text: 'Kompaniya domenida qisqa havolalar, masalan go.shop.uz.' },
      { icon: 'code', title: 'API', text: 'Tizimlaringizdan havola yaratish va statistikani yuklab olish.' },
    ],
    statsTitle: 'Mijozlaringiz qayerdan keladi', statsSub: 'O‘zbekistonning 14 hududi, qurilmalar va QR skanerlash ulushi — bitta hisobotda. Kafe menyusi misolida.', statsCta: 'O‘z havolalaringizda sinab ko‘ring', d30: '30 kun ichida',
    regionsT: 'Hududlar', devicesT: 'Qurilmalar', qrVs: 'QR yoki bosish', qrVsAria: 'Havola bosishlari 63%, QR skanerlash 37%',
    devices: [{ n: 'Smartfon', c: 10733, p: '86%', w: 100 }, { n: 'Kompyuter', c: 1373, p: '11%', w: 13 }, { n: 'Planshet', c: 374, p: '3%', w: 4 }],
    clicks: 'Bosishlar', scans: 'QR skanerlash',
    priceTitle: 'Tariflar', priceSub: 'Bepul boshlang. Narxlar so‘mda, to‘lov Click, Payme, Uzum yoki hisob-faktura orqali.', priceCta: 'Tariflarni solishtirish', per: 'so‘m/oy', recLabel: 'Tavsiya etamiz', ctaFree: 'Boshlash', ctaPaid: 'Tanlash', priceLoading: 'Tariflar yuklanmoqda',
    faqTitle: 'Savol va javoblar', faqSub: 'Javob topmadingizmi — yordam xizmatiga yozing.',
    faq: [
      ['QR2.uz boshqa qisqartirgichlardan nimasi bilan farq qiladi?', 'Servis TAS-IX ichida ishlaydi, interfeys va yordam rus va o‘zbek tillarida, to‘lov Click, Payme, Uzum yoki yuridik shaxslar uchun hisob-faktura orqali.'],
      ['Ro‘yxatdan o‘tmasdan havolani qisqartirsa bo‘ladimi?', 'Yo‘q. Havolalar faqat kabinetda yaratiladi — shunda har bir havolaning egasi, statistikasi va uni o‘chirish imkoniyati bor. Telefon, Google, Telegram yoki pochta orqali ro‘yxatdan o‘tish bir daqiqa oladi.'],
      ['Havolalar qayerga olib borishi mumkin?', 'Istalgan saytga — fishing, zararli va qonun bilan taqiqlangan saytlardan tashqari. Xavfli havola ustidan shikoyat qilish mumkin — biz uni tekshiramiz va qoidalarni buzsa, bloklaymiz.'],
      ['QR chop etilgandan keyin manzilni o‘zgartirsa bo‘ladimi?', 'Ha. QR qisqa havolaga olib boradi, uning manzili kabinetda o‘zgartiriladi — qayta chop etish shart emas.'],
      ['Yuridik shaxs qanday to‘laydi?', '«Biznes» va «Pro» tariflarida yuridik shaxslar va YaTT uchun hisob-faktura orqali to‘lash imkoniyati to‘lovlar ulangandan keyin paydo bo‘ladi. Hozircha support@qr2.uz manziliga yozing.'],
    ] as [string, string][],
  },
};

// иллюстрация для hero и превью отчёта (как в прототипе)
const DAYS = Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, '0') + '.12');
const CLICKS = [620, 710, 680, 905, 860, 790, 1020, 980, 870, 940, 1110, 1060, 990, 940];
const SCANS = [180, 210, 190, 260, 240, 230, 300, 280, 250, 270, 310, 290, 220, 174];
const REGIONS = { tc: 38, to: 11, sa: 9, fe: 8, an: 6, nm: 5, bu: 4, qa: 4, su: 3, xo: 3, na: 2, ji: 2, si: 1.5, kk: 1.5 };
const HERO_QR = { ...QR_DEFAULTS, eyes: 'rounded' as const };
const CAFE_QR = { ...HERO_QR, logo: true };
/** Логотип вымышленной чайханы «Чайник»: круг и силуэт чайника. */
const CafeLogo = () => (
  <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ display: 'block' }}>
    <circle cx="12" cy="12" r="12" fill="#0f766e" />
    <g fill="#fff">
      <circle cx="12" cy="5.6" r="1.2" />
      <path d="M8.2 8.2h7.6l.4.9H7.8z" />
      <path d="M7.4 9.9h9.2c.9 1 1.3 2.2 1.3 3.5 0 2.2-1.3 3.9-2.7 4.3H8.8C7.4 17.3 6.1 15.6 6.1 13.4c0-1.3.4-2.5 1.3-3.5z" />
      <path d="M17.6 11.2h.7c1.2 0 2 .8 2 1.9v.3h-1.3l-.2-.6c-.1-.2-.3-.3-.5-.3h-.7z" />
      <path d="M6.3 11.4 3.6 9.7c-.4-.2-.8.2-.5.6l1.6 2.7c.3.5.7.7 1.3.7h.6z" />
    </g>
  </svg>
);

function PlansShort() {
  const t = useT(T);
  const { lang } = usePrefs();
  const { config, me } = useAuth();
  if (!config) {
    return (
      <div className="grid c4 g4" aria-busy="true" aria-label={t.priceLoading}>
        {[1, 2, 3, 4].map((x) => <div key={x} className="card p5 col g4"><div className="sk sk-line l" style={{ width: '50%' }} /><div className="sk sk-kpi" />{[1, 2, 3].map((y) => <div key={y} className="sk sk-line" />)}<div className="sk" style={{ height: 40 }} /></div>)}
      </div>
    );
  }
  return (
    <div className="grid c4 g4">
      {config.plans.map((p) => {
        const rec = p.id === REC_PLAN;
        const href = me ? (p.id === 'free' ? '/app' : '/app/billing') : '/signup';
        return (
          <div key={p.id} className={'card p5 col g4 price' + (rec ? ' is-rec' : '')}>
            <div className="row between"><p className="t16 fw6">{PLAN_TITLE[p.id][lang === 'ru' ? 0 : 1]}</p>{rec && <span className="badge b-acc">{t.recLabel}</span>}</div>
            <p><span className="t24 fw7 tnum">{fmtNum(p.priceMonth)}</span> <span className="muted">{t.per}</span></p>
            <ul className="col g2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {planItems(p, lang, true).map((it) => <li key={it} className="row g2 ai-start"><span className="i i-check acc" aria-hidden="true" style={{ marginTop: 2 }} /><span>{it}</span></li>)}
            </ul>
            <Link to={href} className={rec ? 'btn btn-primary w100' : 'btn btn-outline w100'} style={{ marginTop: 'auto' }}>{p.id === 'free' ? t.ctaFree : t.ctaPaid}</Link>
          </div>
        );
      })}
    </div>
  );
}

export default function Main() {
  const t = useT(T);
  const { me } = useAuth();
  useTitle(t.docTitle);
  const startHref = me ? '/app' : '/signup';
  return (
    <div className="stage" style={{ background: 'var(--background)' }}>
      <PublicHeader />
      <main>
        {/* hero */}
        <section className="section" style={{ paddingTop: 72, paddingBottom: 80 }}>
          <div className="container hero-grid">
            <div className="col g6">
              <div className="col g4">
                <span className="chip-tasix" style={{ alignSelf: 'flex-start', height: 24, padding: '0 8px', fontSize: 12 }}><I n="network" />{t.heroChip}</span>
                <h1 className="t48 fw7" style={{ textWrap: 'balance' }}>{t.h1}</h1>
                <p className="t16 muted" style={{ maxWidth: 560, textWrap: 'pretty' }}>{t.sub}</p>
              </div>
              <div className="row g3 wrap m-col">
                <Link to={startHref} className="btn btn-primary btn-lg">{me ? t.cabinet : t.start}<I n="arrow-r" /></Link>
                <Link to="/pricing" className="btn btn-outline btn-lg">{t.seePricing}</Link>
              </div>
              <ul className="row g4 wrap t12 muted" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {t.heroNotes.map((n) => <li key={n} className="row g1"><I n="check" s={12} className="acc" />{n}</li>)}
              </ul>
            </div>

            <div className="col g3">
              <div className="card fragment" id="example" aria-label={t.fragAria} role="img">
                <div className="card-h">
                  <div className="col g0 minw0">
                    <span className="fw6 trunc">{t.fragName}</span>
                    <span className="row g2"><span className="mono acc" style={{ fontSize: 13 }}>qr2.uz/menu-cafe</span><span className="chip-tasix"><I n="network" />TAS-IX</span></span>
                  </div>
                  <div className="qrthumb shrink0" style={{ padding: 3, background: '#ffffff', border: '1px solid var(--border)' }}>
                    <QrCode text="https://qr2.uz/#example" size={68} quiet={1} logoFrac={0.29} o={CAFE_QR} logoNode={<CafeLogo />} aria="" />
                  </div>
                </div>
                <div className="card-b col g4">
                  <div className="grid c3 g4">
                    {t.fragKpis.map((k) => (
                      <div key={k.l} className="kpi col g1"><span className="t12 muted">{k.l}</span><span className="v" style={{ fontSize: 20, lineHeight: '28px' }}>{k.v}</span><span className="delta up"><I n="up" s={12} />{k.d}</span></div>
                    ))}
                  </div>
                  <Chart kind="line" height={180} labels={DAYS} series={[{ name: t.clicks, values: CLICKS, color: 'var(--chart-1)' }, { name: t.scans, values: SCANS, color: 'var(--chart-3)', dash: true }]} />
                  <div className="legend"><span><span className="sw" style={{ background: 'var(--chart-1)' }} />{t.clicks}</span><span><span className="sw dash" />{t.scans}</span></div>
                </div>
              </div>
              <p className="t12 muted center">{t.fragCaption}</p>
            </div>
          </div>
        </section>

        {/* TAS-IX */}
        <section className="section" style={{ background: 'var(--surface)' }}>
          <div className="container grid c2 g12" style={{ alignItems: 'center' }}>
            <div className="col g4">
              <span className="chip-tasix" style={{ alignSelf: 'flex-start' }}><I n="network" />TAS-IX</span>
              <h2 className="t32 fw7" style={{ textWrap: 'balance' }}>{t.tasTitle}</h2>
              <p className="t16 muted">{t.tasText}</p>
            </div>
            <div className="col g3">
              {t.tasFacts.map((f) => (
                <div key={f.title} className="card p4 row g4 ai-start">
                  <span className="feat"><span className="ico"><I n={f.icon} s={20} /></span></span>
                  <div className="col g1"><p className="fw6">{f.title}</p><p className="muted">{f.text}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* возможности */}
        <section className="section" id="api">
          <div className="container col g8">
            <div className="col g2" style={{ maxWidth: 640 }}>
              <h2 className="t32 fw7">{t.featTitle}</h2>
              <p className="t16 muted">{t.featSub}</p>
            </div>
            <div className="grid c3 g4">
              {t.features.map((f) => (
                <div key={f.title} className="card p5 col g3 feat">
                  <span className="ico"><I n={f.icon} s={20} /></span>
                  <p className="t16 fw6">{f.title}</p>
                  <p className="muted">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* превью статистики */}
        <section className="section" style={{ background: 'var(--surface)' }}>
          <div className="container col g8">
            <div className="row between ai-end wrap g4">
              <div className="col g2" style={{ maxWidth: 640 }}>
                <h2 className="t32 fw7">{t.statsTitle}</h2>
                <p className="t16 muted">{t.statsSub}</p>
              </div>
              <Link to={startHref} className="btn btn-outline">{t.statsCta}<I n="arrow-r" /></Link>
            </div>
            <div className="grid c3 g4">
              <div className="card span2">
                <div className="card-h"><p className="t16 fw6">{t.regionsT}</p><span className="t12 muted">{t.d30}</span></div>
                <div className="card-b"><RegionMap values={REGIONS} /></div>
              </div>
              <div className="col g4">
                <div className="card">
                  <div className="card-h"><p className="t16 fw6">{t.devicesT}</p></div>
                  <div className="card-b col g4">
                    {t.devices.map((r) => (
                      <div key={r.n} className="hbar"><span className="trunc">{r.n}</span><span className="tnum right muted">{fmtNum(r.c)}</span><span className="tnum right fw5">{r.p}</span><span className="track"><span style={{ width: r.w + '%' }} /></span></div>
                    ))}
                  </div>
                </div>
                <div className="card">
                  <div className="card-h"><p className="t16 fw6">{t.qrVs}</p></div>
                  <div className="card-b col g3">
                    <div className="row g0" style={{ height: 12, borderRadius: 999, overflow: 'hidden' }} role="img" aria-label={t.qrVsAria}>
                      <span style={{ width: '63%', height: '100%', background: 'var(--chart-1)' }} /><span style={{ width: '37%', height: '100%', background: 'var(--chart-3)', borderLeft: '2px solid var(--card)' }} />
                    </div>
                    <div className="row between t12"><span>{t.clicks} <span className="fw6 tnum">63%</span></span><span>{t.scans} <span className="fw6 tnum">37%</span></span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* тарифы коротко */}
        <section className="section">
          <div className="container col g8">
            <div className="row between ai-end wrap g4">
              <div className="col g2"><h2 className="t32 fw7">{t.priceTitle}</h2><p className="t16 muted">{t.priceSub}</p></div>
              <Link to="/pricing" className="btn btn-outline">{t.priceCta}<I n="arrow-r" /></Link>
            </div>
            <PlansShort />
          </div>
        </section>

        {/* FAQ */}
        <section className="section" id="faq" style={{ background: 'var(--surface)' }}>
          <div className="container grid c3 g8">
            <div className="col g2"><h2 className="t32 fw7">{t.faqTitle}</h2><p className="muted">{t.faqSub}</p></div>
            <Faq items={t.faq} />
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
