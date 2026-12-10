// Документы: публичная оферта (/terms) и политика конфиденциальности (/privacy) — на русском и узбекском.
// Отдельного экрана в прототипе нет — собрано из публичной шапки/подвала и типографики дизайн-системы.
// Содержание соответствует тому, что реально делает сервис (src/server, README «Данные и приватность», docs/features.md §5)
// и юридическому разбору от 11.12.2026 (issue #13). Язык текста переключается вместе с языком сайта.
import { Link } from 'react-router';
import { usePrefs, useT } from '../lib/prefs';
import { PublicFooter, PublicHeader, useTitle } from '../components/Public';
import '../styles/pages-public.css';

type Doc = 'terms' | 'privacy';
type Lang = 'ru' | 'uz';
type Block = string | string[] | { table: string[][] };
interface Section { id: string; h: string; body: Block[] }

const EDITION = '11.12.2026';

/**
 * Исполнитель по Оферте и оператор персональных данных — единственное место, где заполняются реквизиты.
 * Пока ИП/ООО не зарегистрировано, значения null: в документах показывается «будет указано после регистрации».
 */
const OPERATOR: Record<'name' | 'address' | 'inn' | 'contact', string | null> = {
  name: null, // ИП ФИО или ООО «…»
  address: null, // почтовый адрес
  inn: null, // ИНН (STIR)
  contact: null, // телефон и e-mail для обращений
};

const OPERATOR_LABELS: Record<Lang, Record<keyof typeof OPERATOR, [label: string, pending: string]>> = {
  ru: {
    name: ['Наименование', 'будет указано после государственной регистрации'],
    address: ['Адрес', 'будет указан после государственной регистрации'],
    inn: ['ИНН', 'будет указан после государственной регистрации'],
    contact: ['Контакт для обращений', 'будет указан после государственной регистрации'],
  },
  uz: {
    name: ['Nomi', 'davlat ro‘yxatidan o‘tkazilgandan keyin ko‘rsatiladi'],
    address: ['Manzili', 'davlat ro‘yxatidan o‘tkazilgandan keyin ko‘rsatiladi'],
    inn: ['STIR', 'davlat ro‘yxatidan o‘tkazilgandan keyin ko‘rsatiladi'],
    contact: ['Murojaatlar uchun aloqa', 'davlat ro‘yxatidan o‘tkazilgandan keyin ko‘rsatiladi'],
  },
};

const operatorList = (lang: Lang): string[] =>
  (Object.keys(OPERATOR) as (keyof typeof OPERATOR)[]).map((k) => {
    const [label, pending] = OPERATOR_LABELS[lang][k];
    return `${label}: ${OPERATOR[k] ?? pending}`;
  });

const TERMS: Record<Lang, Section[]> = {
  ru: [
    { id: 'general', h: '1. Общие положения', body: [
      'Настоящая публичная оферта (далее — «Оферта») определяет условия использования сервиса QR2.uz (далее — «Сервис»): создание коротких ссылок, QR-кодов, страниц link-in-bio и просмотр статистики переходов.',
      'Сервис предоставляет (далее — «Исполнитель»):',
      operatorList('ru'),
      'Регистрируясь в Сервисе и отмечая согласие с Офертой, пользователь (далее — «Пользователь») принимает её условия в полном объёме. Если Пользователь не согласен с условиями, он не должен использовать Сервис.',
      'Оферта составлена на узбекском и русском языках. Тексты равнозначны; при расхождении применяется текст на государственном языке.',
    ] },
    { id: 'account', h: '2. Регистрация и аккаунт', body: [
      'Для работы с Сервисом нужен аккаунт. Регистрация и вход — по номеру телефона и паролю, через аккаунт Google или Telegram либо по ссылке, отправленной на электронную почту. Сокращать ссылки без регистрации нельзя.',
      'Действия, совершённые после входа любым из этих способов, считаются совершёнными Пользователем. Пользователь указывает достоверные данные и использует только принадлежащие ему номер телефона, почту и аккаунты.',
      'Пользователь отвечает за сохранность пароля и доступа к аккаунтам Google, Telegram и почте, через которые выполняется вход. Если доступ получил кто-то посторонний, Пользователь должен сменить пароль, отвязать лишние способы входа в настройках и завершить другие сеансы.',
      'Пользователь может в любой момент удалить аккаунт в разделе «Настройки». Ссылки, QR-коды, страницы, статистика, сеансы и способы входа удаляются сразу, короткие ссылки перестают работать. Счета и сведения о платежах хранятся 5 лет, как требует законодательство о бухгалтерском учёте.',
    ] },
    { id: 'rules', h: '3. Допустимое использование', body: [
      'Запрещено создавать ссылки, QR-коды и страницы, которые ведут на:',
      ['фишинговые страницы и сайты, собирающие пароли или данные банковских карт обманом;', 'вредоносное ПО и файлы, нарушающие работу устройств;', 'спам и массовые рассылки без согласия получателей;', 'материалы, распространение которых запрещено законодательством Республики Узбекистан.'],
      'Исполнитель вправе проверять адреса назначения — вручную и автоматически, в том числе по общедоступным спискам опасных сайтов — и без предупреждения заблокировать ссылку, нарушающую эти правила, но не гарантирует, что все опасные адреса будут выявлены. Посетитель заблокированной ссылки увидит страницу-предупреждение. При повторных нарушениях аккаунт может быть заблокирован.',
      'Сообщить о вредной ссылке можно через форму «Пожаловаться на ссылку» в подвале сайта.',
    ] },
    { id: 'plans', h: '4. Тарифы и оплата', body: [
      'Сервис предоставляется по тарифам, опубликованным на странице «Тарифы». Бесплатный тариф действует без ограничения срока и без привязки карты. Цены указаны в сумах.',
      'Платные тарифы оплачиваются помесячно или за год (со скидкой). Способы оплаты — Click, Payme, Uzum, а для юридических лиц на тарифах «Бизнес» и «Про» — по счёту — указаны на странице оплаты; принимаются только те из них, что отмечены там как доступные. Тариф подключается после подтверждения оплаты платёжной системой.',
      'Если платный период закончился и не был продлён, аккаунт переходит на бесплатный тариф. Уже созданные ссылки продолжают работать; лимиты на создание новых и глубина статистики — по бесплатному тарифу.',
    ] },
    { id: 'service', h: '5. Работа Сервиса', body: [
      'Исполнитель стремится обеспечить круглосуточную работу Сервиса, но не гарантирует отсутствие перерывов: возможны плановые работы и сбои у поставщиков инфраструктуры. О длительных плановых работах мы сообщаем заранее.',
      'Переходы по коротким ссылкам учитываются в статистике, кроме переходов ботов и предпросмотров в мессенджерах. Статистика носит справочный характер.',
      'Исполнитель не отвечает за содержание сайтов, на которые ведут ссылки Пользователя, и за убытки, возникшие из-за перерывов в работе Сервиса, если иное не предусмотрено законодательством.',
    ] },
    { id: 'changes', h: '6. Изменение условий', body: [
      'Исполнитель может изменять Оферту и тарифы. Новая редакция публикуется на этой странице с указанием даты. Об изменениях, которые ухудшают условия оплаченного периода, мы уведомляем заранее; оплаченный период действует на прежних условиях до его окончания.',
    ] },
    { id: 'contacts', h: '7. Контакты', body: [
      'Вопросы по Оферте, оплате и работе Сервиса: support@qr2.uz. Жалобы на ссылки: abuse@qr2.uz. Реквизиты Исполнителя — в разделе 1.',
    ] },
  ],
  uz: [
    { id: 'general', h: '1. Umumiy qoidalar', body: [
      'Ushbu ommaviy oferta (keyingi o‘rinlarda — «Oferta») QR2.uz servisidan (keyingi o‘rinlarda — «Servis») foydalanish shartlarini belgilaydi: qisqa havolalar, QR-kodlar, link-in-bio sahifalarini yaratish va o‘tishlar statistikasini ko‘rish.',
      'Servisni taqdim etuvchi shaxs (keyingi o‘rinlarda — «Ijrochi»):',
      operatorList('uz'),
      'Servisda ro‘yxatdan o‘tib, Oferta bilan roziligini belgilagan foydalanuvchi (keyingi o‘rinlarda — «Foydalanuvchi») uning shartlarini to‘liq hajmda qabul qiladi. Agar Foydalanuvchi shartlarga rozi bo‘lmasa, u Servisdan foydalanmasligi kerak.',
      'Oferta o‘zbek va rus tillarida tuzilgan. Matnlar teng kuchga ega; ular o‘rtasida tafovut bo‘lsa, davlat tilidagi matn qo‘llaniladi.',
    ] },
    { id: 'account', h: '2. Ro‘yxatdan o‘tish va akkaunt', body: [
      'Servisdan foydalanish uchun akkaunt kerak. Ro‘yxatdan o‘tish va kirish — telefon raqami va parol orqali, Google yoki Telegram akkaunti orqali yoxud elektron pochtaga yuborilgan havola orqali amalga oshiriladi. Ro‘yxatdan o‘tmasdan havolalarni qisqartirib bo‘lmaydi.',
      'Ushbu usullarning istalgani bilan kirgandan keyin amalga oshirilgan harakatlar Foydalanuvchi tomonidan amalga oshirilgan hisoblanadi. Foydalanuvchi ishonchli ma’lumotlarni ko‘rsatadi va faqat o‘ziga tegishli telefon raqami, pochta va akkauntlardan foydalanadi.',
      'Foydalanuvchi parolning, shuningdek kirish uchun foydalaniladigan Google, Telegram akkauntlari va pochtaga kirish imkoniyatining saqlanishi uchun javob beradi. Agar akkauntga begona shaxs kirgan bo‘lsa, Foydalanuvchi sozlamalarda parolni o‘zgartirishi, ortiqcha kirish usullarini uzishi va boshqa seanslarni yakunlashi kerak.',
      'Foydalanuvchi istalgan vaqtda «Sozlamalar» bo‘limida akkauntni o‘chirishi mumkin. Havolalar, QR-kodlar, sahifalar, statistika, seanslar va kirish usullari darhol o‘chiriladi, qisqa havolalar ishlamay qoladi. Hisobvaraqlar va to‘lovlar to‘g‘risidagi ma’lumotlar buxgalteriya hisobi to‘g‘risidagi qonunchilik talabiga ko‘ra 5 yil saqlanadi.',
    ] },
    { id: 'rules', h: '3. Ruxsat etilgan foydalanish', body: [
      'Quyidagilarga olib boruvchi havolalar, QR-kodlar va sahifalarni yaratish taqiqlanadi:',
      ['fishing sahifalari va parollar yoki bank kartalari ma’lumotlarini aldov yo‘li bilan yig‘uvchi saytlar;', 'zararli dasturiy ta’minot va qurilmalar ishini buzuvchi fayllar;', 'spam va qabul qiluvchilarning roziligisiz ommaviy xabarlar;', 'O‘zbekiston Respublikasi qonunchiligiga ko‘ra tarqatilishi taqiqlangan materiallar.'],
      'Ijrochi yo‘naltirish manzillarini qo‘lda va avtomatik tarzda, shu jumladan xavfli saytlarning ochiq ro‘yxatlari bo‘yicha tekshirishga hamda ushbu qoidalarni buzuvchi havolani ogohlantirishsiz bloklashga haqli, biroq barcha xavfli manzillar aniqlanishini kafolatlamaydi. Bloklangan havolaga o‘tgan tashrif buyuruvchi ogohlantirish sahifasini ko‘radi. Qoidabuzarliklar takrorlansa, akkaunt bloklanishi mumkin.',
      'Zararli havola haqida sayt pastki qismidagi «Havola ustidan shikoyat» shakli orqali xabar berish mumkin.',
    ] },
    { id: 'plans', h: '4. Tariflar va to‘lov', body: [
      'Servis «Tariflar» sahifasida e’lon qilingan tariflar bo‘yicha taqdim etiladi. Bepul tarif muddatsiz va kartani bog‘lamasdan amal qiladi. Narxlar so‘mda ko‘rsatilgan.',
      'Pullik tariflar har oy yoki bir yil uchun (chegirma bilan) to‘lanadi. To‘lov usullari — Click, Payme, Uzum, «Biznes» va «Pro» tariflarida yuridik shaxslar uchun esa hisobvaraq bo‘yicha — to‘lov sahifasida ko‘rsatilgan; ulardan faqat u yerda mavjud deb belgilanganlari qabul qilinadi. Tarif to‘lov tizimi to‘lovni tasdiqlaganidan keyin ulanadi.',
      'Agar pullik davr tugagan va uzaytirilmagan bo‘lsa, akkaunt bepul tarifga o‘tadi. Yaratilgan havolalar ishlashda davom etadi; yangilarini yaratish limitlari va statistika chuqurligi — bepul tarif bo‘yicha.',
    ] },
    { id: 'service', h: '5. Servisning ishlashi', body: [
      'Ijrochi Servisning uzluksiz ishlashini ta’minlashga intiladi, biroq uzilishlar bo‘lmasligini kafolatlamaydi: rejali ishlar va infratuzilma yetkazib beruvchilarida nosozliklar bo‘lishi mumkin. Uzoq davom etadigan rejali ishlar haqida oldindan xabar beramiz.',
      'Qisqa havolalar bo‘yicha o‘tishlar statistikada hisobga olinadi, botlar va messenjerlardagi oldindan ko‘rishlar bundan mustasno. Statistika ma’lumot uchun mo‘ljallangan.',
      'Agar qonunchilikda boshqacha tartib nazarda tutilmagan bo‘lsa, Ijrochi Foydalanuvchi havolalari olib boradigan saytlarning mazmuni va Servis ishidagi uzilishlar tufayli yuzaga kelgan zararlar uchun javob bermaydi.',
    ] },
    { id: 'changes', h: '6. Shartlarning o‘zgarishi', body: [
      'Ijrochi Oferta va tariflarni o‘zgartirishi mumkin. Yangi tahrir sanasi ko‘rsatilgan holda ushbu sahifada e’lon qilinadi. To‘langan davr shartlarini yomonlashtiradigan o‘zgarishlar haqida oldindan xabar beramiz; to‘langan davr tugaguniga qadar avvalgi shartlarda amal qiladi.',
    ] },
    { id: 'contacts', h: '7. Aloqa', body: [
      'Oferta, to‘lov va Servis ishi bo‘yicha savollar: support@qr2.uz. Havolalar ustidan shikoyatlar: abuse@qr2.uz. Ijrochining rekvizitlari — 1-bo‘limda.',
    ] },
  ],
};

const PRIVACY: Record<Lang, Section[]> = {
  ru: [
    { id: 'scope', h: '1. Оператор и общие положения', body: [
      'Политика описывает, какие персональные данные обрабатывает сервис QR2.uz (далее — «Сервис»), на каком основании, зачем и как долго их хранит. Она относится к владельцам аккаунтов и к посетителям коротких ссылок и страниц link-in-bio.',
      'Собственник и оператор персональных данных (далее — «Оператор», «мы»):',
      operatorList('ru'),
      'Мы обрабатываем персональные данные в соответствии с Законом Республики Узбекистан «О персональных данных».',
      'Политика опубликована на узбекском и русском языках. Тексты равнозначны; при расхождении применяется текст на государственном языке.',
    ] },
    { id: 'account-data', h: '2. Данные владельцев аккаунтов', body: [
      'При регистрации и работе в кабинете мы храним:',
      [
        'номер телефона и пароль в виде криптографического хеша — при входе по телефону; сам пароль мы не знаем;',
        'при входе через Google — идентификатор аккаунта Google, адрес электронной почты и имя;',
        'при входе через Telegram — идентификатор Telegram, имя и имя пользователя (username);',
        'адрес электронной почты — при входе по ссылке из письма или если вы укажете его в профиле;',
        'имя и название компании — если вы их укажете;',
        'язык интерфейса, дату и версию принятых Оферты и Политики;',
        'сеансы входа: дату, тип операционной системы и браузера;',
        'ссылки, QR-коды, страницы link-in-bio, теги и настройки, которые вы создали;',
        'счета, тарифы и статусы оплат (данные банковских карт обрабатывают платёжные системы — к нам они не попадают).',
      ],
      'Если вы отправляете жалобу на ссылку, мы храним её причину и текст. Контактные данные в форме жалобы не запрашиваются — не указывайте в тексте лишних персональных данных.',
    ] },
    { id: 'click-data', h: '3. Данные о переходах', body: [
      'IP-адрес посетителя короткой ссылки не записывается в нашу базу данных. В момент перехода он используется, чтобы определить регион или страну и рассчитать обезличенный идентификатор для подсчёта уникальных посетителей. Мы записываем только:',
      ['регион (одна из 14 областей Узбекистана) или страну — по сетевым данным провайдера инфраструктуры;', 'тип устройства, операционную систему и браузер;', 'домен сайта, с которого пришёл посетитель, — без пути и параметров;', 'признак «скан QR» или «переход по ссылке», дату и время;', 'идентификатор посетителя — хеш от IP-адреса, User-Agent и случайной соли, которая меняется каждые сутки.'],
      'Соль удаляется после окончания суток (по времени Ташкента), после чего идентификатор нельзя связать с IP-адресом или с посещениями в другие дни.',
      'Владелец ссылки видит только сводную статистику: число переходов, регионы, устройства, источники. Сведения, позволяющие установить личность посетителя, ему не передаются. Поскольку мы не храним данных, по которым можно узнать конкретного посетителя, мы не можем найти его записи по запросу.',
      'Содержание страниц link-in-bio и адреса назначения размещает владелец аккаунта; он отвечает за законность размещённых там персональных данных третьих лиц.',
      'Переходы ботов и предпросмотры в мессенджерах не учитываются. Сторонних счётчиков и рекламных трекеров на страницах переадресации нет.',
    ] },
    { id: 'security', h: '4. Защита от перебора и технические журналы', body: [
      'Чтобы защитить вход, регистрацию, отправку ссылки на почту, жалобы и ввод пароля ссылки от перебора и спама, мы считаем число запросов. Для этого храним ключ, вычисленный с помощью HMAC с секретным ключом из IP-адреса, а при входе — также из номера телефона или адреса почты. Сам IP-адрес не сохраняется, но такой ключ — псевдоним, а не обезличенные данные. Записи удаляются автоматически не позднее чем через 48 часов.',
      'Провайдер инфраструктуры Cloudflare, Inc. обрабатывает IP-адреса и сведения о запросах на своих серверах, чтобы доставлять трафик и защищать сайт от атак. Кроме того, у Cloudflare ведутся журналы работы приложения (Workers Logs): адрес и метод запроса и его заголовки, в том числе IP-адрес и User-Agent. Они нужны для поиска ошибок и хранятся 7 дней.',
    ] },
    { id: 'cookies', h: '5. Cookie и хранилище браузера', body: [
      'Мы используем только cookie, без которых не работает вход в кабинет. Они нужны для исполнения договора с вами (ст. 18 Закона «О персональных данных»), поэтому отдельного согласия на них мы не запрашиваем. Cookie для аналитики и рекламы мы не используем. На страницах переадресации коротких ссылок наши cookie не ставятся.',
      { table: [
        ['Имя', 'Назначение', 'Срок', 'Чья cookie'],
        ['qr2_sid', 'Идентификатор сеанса входа (в нашей базе хранится только его хеш)', '30 суток, продлевается при активности; удаляется при выходе', 'Наша (HttpOnly, Secure, SameSite=Lax)'],
        ['qr2_oauth', 'Защита входа через Google и Telegram (state, PKCE)', '10 минут, удаляется после входа', 'Наша (HttpOnly, Secure, SameSite=Lax)'],
        ['qr2_pending', 'Ожидание согласия с Офертой при первом входе через Google или Telegram', '15 минут, удаляется после входа', 'Наша (HttpOnly, Secure, SameSite=Lax)'],
        ['__cf_bm и другие служебные cookie Cloudflare', 'Защита от ботов и атак; Cloudflare ставит их, только если защита включена', '__cf_bm — до 30 минут', 'Cloudflare, Inc.'],
        ['cookie на домене oauth.telegram.org', 'Вход через Telegram; ставятся только после нажатия «Войти через Telegram», по правилам Telegram', 'Определяет Telegram', 'Telegram'],
      ] },
      'При входе через Google вы переходите на сайт Google; его cookie ставятся на домене Google по правилам Google.',
      'В хранилище браузера (localStorage) мы сохраняем язык и тему интерфейса (qr2.lang, qr2.theme) и шаблон оформления QR-кода (qr2.qrTemplate). Эти сведения остаются в браузере и на сервер не передаются.',
      'Cookie можно удалить или заблокировать в настройках браузера. Без cookie qr2_sid вход в кабинет невозможен; короткие ссылки работают и без cookie.',
      'Если мы решим использовать необязательные cookie (например, для аналитики), мы заранее обновим этот раздел и спросим ваше согласие.',
    ] },
    { id: 'basis', h: '6. Основания обработки', body: [
      'Мы обрабатываем персональные данные на основаниях, предусмотренных статьёй 18 Закона «О персональных данных»:',
      [
        'исполнение договора (Оферты) с вами — аккаунт и вход, ссылки, QR-коды и страницы, статистика, поддержка, оплата;',
        'исполнение обязанностей, установленных законодательством, — бухгалтерский и налоговый учёт, ответы на законные запросы государственных органов;',
        'права и законные интересы Оператора и третьих лиц — защита от фишинга, спама и атак, ограничение частоты запросов, при условии что не нарушаются права и законные интересы субъектов персональных данных;',
        'ваше согласие — только там, где оно прямо требуется (например, если появятся необязательные cookie или рассылки).',
      ],
    ] },
    { id: 'purpose', h: '7. Зачем мы используем данные', body: [
      [
        'чтобы вы могли войти в кабинет и управлять ссылками;',
        'чтобы показывать вам статистику переходов по вашим ссылкам;',
        'чтобы принимать оплату и выставлять счета;',
        'чтобы находить и блокировать фишинговые и вредоносные ссылки;',
        'чтобы обеспечивать безопасность Сервиса, ограничивать частоту запросов и предотвращать злоупотребления;',
        'чтобы направлять служебные сообщения: ссылку для входа, уведомления о платежах, изменениях условий и блокировках;',
        'чтобы отвечать на обращения в поддержку;',
        'чтобы исполнять требования законодательства, включая бухгалтерский учёт и ответы на запросы государственных органов.',
      ],
      'Мы не используем ваши данные для рекламы и не отправляем рекламные рассылки без вашего отдельного согласия.',
    ] },
    { id: 'recipients', h: '8. Кому мы передаём данные', body: [
      'Мы не продаём данные. Мы поручаем их обработку следующим лицам — только в объёме, нужном для указанных целей:',
      [
        'Cloudflare, Inc. (США) — хостинг, сеть доставки трафика, база данных, защита от атак и технические журналы;',
        'Resend (Plus Five Five, Inc., США) — отправка писем со ссылкой для входа;',
        'платёжные системы Click, Payme, Uzum (Узбекистан) — приём платежей и фискальные чеки, когда оплата подключена.',
      ],
      'Google и Telegram передают нам данные для входа, когда вы выбираете этот способ. Государственным органам данные передаются только в случаях, прямо предусмотренных законом.',
      'Актуальный перечень получателей всегда приведён в этом разделе. При добавлении получателя мы обновим Политику.',
    ] },
    { id: 'storage', h: '9. Где хранятся данные и трансграничная передача', body: [
      'Сервис размещён на инфраструктуре Cloudflare, Inc. (США); база данных находится в дата-центрах Cloudflare в Западной Европе. Технические журналы Cloudflare могут храниться в его дата-центрах в разных странах. Электронные письма отправляет Resend (США). Поэтому персональные данные передаются за пределы Республики Узбекистан.',
      'Хранение и обработка данных за рубежом и их трансграничная передача осуществляются на основании статьи 15 и части третьей статьи 27-1 Закона «О персональных данных» в государства, включённые в перечень иностранных государств, обеспечивающих адекватную защиту прав субъектов персональных данных (постановление Кабинета Министров № 415 от 29.07.2026): государства Европейского союза, Великобританию и США — в отношении организаций, участвующих в EU-US Data Privacy Framework.',
      'Мы не обрабатываем данные, которые закон требует хранить только в Узбекистане (биометрические и генетические данные, данные пользователей услуг операторов телекоммуникаций).',
    ] },
    { id: 'retention', h: '10. Сроки хранения', body: [
      [
        'статистика переходов — до 2 лет с даты перехода; на бесплатном тарифе показываются последние 7 дней, более ранняя история хранится, чтобы стать доступной при переходе на платный тариф;',
        'суточная соль для идентификатора посетителя — до окончания суток;',
        'ключи защиты от перебора — не дольше 48 часов;',
        'журналы работы приложения у Cloudflare — 7 дней;',
        'сеанс входа — до 30 суток (продлевается при активности) или до выхода из аккаунта;',
        'ссылка входа из письма действует 15 минут, запись о ней удаляется автоматически не позднее чем через 3 суток;',
        'данные аккаунта, ссылки и страницы — пока существует аккаунт;',
        'счета и сведения о платежах — 5 лет после окончания года, в котором они созданы, в том числе после удаления аккаунта (требование законодательства о бухгалтерском учёте). Вместе с ними хранятся дата регистрации и версия принятой Оферты — без телефона, почты и имени.',
      ],
    ] },
    { id: 'rights', h: '11. Ваши права', body: [
      'Вы вправе: знать, какие ваши данные мы обрабатываем, и получить сведения об основаниях, целях, сроках, получателях и трансграничной передаче; уточнить или дополнить данные; потребовать приостановить обработку или уничтожить данные, если они неполные, устаревшие, неточные, незаконно полученные или не нужны для целей обработки; отозвать согласие; обжаловать наши действия в уполномоченный орган (Департамент миграции и персонализации при Министерстве внутренних дел Республики Узбекистан) или в суд.',
      'Посмотреть и изменить данные аккаунта, способы входа и сеансы можно в разделе «Настройки»; там же можно удалить аккаунт. При удалении ссылки, страницы, статистика, сеансы и способы входа стираются сразу. Счета и сведения о платежах мы обязаны хранить по закону (раздел 10).',
      'Запросы о персональных данных направляйте на support@qr2.uz с адреса или из аккаунта, связанного с данными. Уточнения вносим в течение 3 дней, на остальные запросы отвечаем в течение 15 дней; при отказе направляем мотивированный ответ в течение 10 дней.',
    ] },
    { id: 'changes', h: '12. Изменения политики', body: [
      'Новая редакция публикуется на этой странице с датой. Если изменения существенные, мы сообщим о них в кабинете. Если меняются цели обработки, мы запросим ваше согласие заново.',
    ] },
  ],
  uz: [
    { id: 'scope', h: '1. Operator va umumiy qoidalar', body: [
      'Siyosat QR2.uz servisi (keyingi o‘rinlarda — «Servis») qanday shaxsga doir ma’lumotlarga ishlov berishini, qanday asosda, nima maqsadda va qancha muddat saqlashini tavsiflaydi. U akkaunt egalariga hamda qisqa havolalar va link-in-bio sahifalariga tashrif buyuruvchilarga tegishli.',
      'Shaxsga doir ma’lumotlar mulkdori va operatori (keyingi o‘rinlarda — «Operator», «biz»):',
      operatorList('uz'),
      'Biz shaxsga doir ma’lumotlarga O‘zbekiston Respublikasining «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonuniga muvofiq ishlov beramiz.',
      'Siyosat o‘zbek va rus tillarida e’lon qilingan. Matnlar teng kuchga ega; ular o‘rtasida tafovut bo‘lsa, davlat tilidagi matn qo‘llaniladi.',
    ] },
    { id: 'account-data', h: '2. Akkaunt egalarining ma’lumotlari', body: [
      'Ro‘yxatdan o‘tish va kabinetda ishlash jarayonida biz quyidagilarni saqlaymiz:',
      [
        'telefon raqami va kriptografik xesh ko‘rinishidagi parol — telefon orqali kirishda; parolning o‘zini biz bilmaymiz;',
        'Google orqali kirishda — Google akkaunti identifikatori, elektron pochta manzili va ism;',
        'Telegram orqali kirishda — Telegram identifikatori, ism va foydalanuvchi nomi (username);',
        'elektron pochta manzili — xatdagi havola orqali kirishda yoki uni profilda ko‘rsatsangiz;',
        'ism va kompaniya nomi — agar ularni ko‘rsatsangiz;',
        'interfeys tili, qabul qilingan Oferta va Siyosatning sanasi va tahriri;',
        'kirish seanslari: sana, operatsion tizim va brauzer turi;',
        'siz yaratgan havolalar, QR-kodlar, link-in-bio sahifalari, teglar va sozlamalar;',
        'hisobvaraqlar, tariflar va to‘lov holatlari (bank kartalari ma’lumotlariga to‘lov tizimlari ishlov beradi — ular bizga kelmaydi).',
      ],
      'Agar siz havola ustidan shikoyat yuborsangiz, biz uning sababi va matnini saqlaymiz. Shikoyat shaklida aloqa ma’lumotlari so‘ralmaydi — matnda ortiqcha shaxsga doir ma’lumotlarni ko‘rsatmang.',
    ] },
    { id: 'click-data', h: '3. O‘tishlar haqidagi ma’lumotlar', body: [
      'Qisqa havolaga tashrif buyuruvchining IP-manzili ma’lumotlar bazamizga yozilmaydi. O‘tish paytida u hudud yoki mamlakatni aniqlash va noyob tashrif buyuruvchilarni hisoblash uchun egasizlantirilgan identifikatorni hisoblashda ishlatiladi. Biz faqat quyidagilarni yozib olamiz:',
      ['hudud (O‘zbekistonning 14 ta hududidan biri) yoki mamlakat — infratuzilma provayderining tarmoq ma’lumotlari bo‘yicha;', 'qurilma turi, operatsion tizim va brauzer;', 'tashrif buyuruvchi kelgan saytning domeni — yo‘l va parametrlarsiz;', '«QR skanerlash» yoki «havola orqali o‘tish» belgisi, sana va vaqt;', 'tashrif buyuruvchi identifikatori — IP-manzil, User-Agent va har sutkada almashadigan tasodifiy «tuz»dan (salt) olingan xesh.'],
      '«Tuz» sutka tugaganidan keyin (Toshkent vaqti bo‘yicha) o‘chiriladi, shundan so‘ng identifikatorni IP-manzil yoki boshqa kunlardagi tashriflar bilan bog‘lab bo‘lmaydi.',
      'Havola egasi faqat umumlashtirilgan statistikani ko‘radi: o‘tishlar soni, hududlar, qurilmalar, manbalar. Tashrif buyuruvchining shaxsini aniqlash imkonini beruvchi ma’lumotlar unga berilmaydi. Biz muayyan tashrif buyuruvchini aniqlash mumkin bo‘lgan ma’lumotlarni saqlamaganimiz sababli, so‘rov bo‘yicha uning yozuvlarini topa olmaymiz.',
      'Link-in-bio sahifalarining mazmuni va yo‘naltirish manzillarini akkaunt egasi joylashtiradi; u yerda joylashtirilgan uchinchi shaxslarning shaxsga doir ma’lumotlari qonuniyligi uchun u javob beradi.',
      'Botlarning o‘tishlari va messenjerlardagi oldindan ko‘rishlar hisobga olinmaydi. Yo‘naltirish sahifalarida uchinchi tomon hisoblagichlari va reklama trekerlari yo‘q.',
    ] },
    { id: 'security', h: '4. Tanlab topishdan himoya va texnik jurnallar', body: [
      'Kirish, ro‘yxatdan o‘tish, pochtaga havola yuborish, shikoyatlar va havola parolini kiritishni tanlab topish va spamdan himoya qilish uchun biz so‘rovlar sonini hisoblaymiz. Buning uchun IP-manzildan, kirishda esa telefon raqami yoki pochta manzilidan ham maxfiy kalit bilan HMAC yordamida hisoblangan kalitni saqlaymiz. IP-manzilning o‘zi saqlanmaydi, biroq bunday kalit egasizlantirilgan ma’lumot emas, balki taxallus (psevdonim) hisoblanadi. Yozuvlar 48 soatdan kechiktirmay avtomatik ravishda o‘chiriladi.',
      'Infratuzilma provayderi Cloudflare, Inc. trafikni yetkazish va saytni hujumlardan himoya qilish uchun o‘z serverlarida IP-manzillar va so‘rovlar haqidagi ma’lumotlarga ishlov beradi. Bundan tashqari, Cloudflare’da ilova ishining jurnallari (Workers Logs) yuritiladi: so‘rov manzili, usuli va sarlavhalari, shu jumladan IP-manzil va User-Agent. Ular xatolarni izlash uchun kerak va 7 kun saqlanadi.',
    ] },
    { id: 'cookies', h: '5. Cookie fayllari va brauzer xotirasi', body: [
      'Biz faqat kabinetga kirish ishlashi uchun zarur bo‘lgan cookie fayllaridan foydalanamiz. Ular siz bilan tuzilgan shartnomani bajarish uchun kerak («Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 18-moddasi), shuning uchun ularga alohida rozilik so‘ramaymiz. Tahlil va reklama uchun cookie fayllaridan foydalanmaymiz. Qisqa havolalarning yo‘naltirish sahifalarida bizning cookie fayllarimiz o‘rnatilmaydi.',
      { table: [
        ['Nomi', 'Vazifasi', 'Muddati', 'Kimning cookie fayli'],
        ['qr2_sid', 'Kirish seansi identifikatori (bazamizda faqat uning xeshi saqlanadi)', '30 sutka, faollikda uzaytiriladi; chiqishda o‘chiriladi', 'Bizniki (HttpOnly, Secure, SameSite=Lax)'],
        ['qr2_oauth', 'Google va Telegram orqali kirishni himoya qilish (state, PKCE)', '10 daqiqa, kirishdan keyin o‘chiriladi', 'Bizniki (HttpOnly, Secure, SameSite=Lax)'],
        ['qr2_pending', 'Google yoki Telegram orqali birinchi kirishda Oferta bilan rozilikni kutish', '15 daqiqa, kirishdan keyin o‘chiriladi', 'Bizniki (HttpOnly, Secure, SameSite=Lax)'],
        ['__cf_bm va Cloudflare’ning boshqa xizmat cookie fayllari', 'Botlar va hujumlardan himoya; Cloudflare ularni faqat himoya yoqilgan bo‘lsa o‘rnatadi', '__cf_bm — 30 daqiqagacha', 'Cloudflare, Inc.'],
        ['oauth.telegram.org domenidagi cookie fayllari', 'Telegram orqali kirish; faqat «Telegram orqali kirish» bosilgandan keyin Telegram qoidalariga ko‘ra o‘rnatiladi', 'Telegram belgilaydi', 'Telegram'],
      ] },
      'Google orqali kirishda siz Google saytiga o‘tasiz; uning cookie fayllari Google domenida Google qoidalariga ko‘ra o‘rnatiladi.',
      'Brauzer xotirasida (localStorage) biz interfeys tili va mavzusini (qr2.lang, qr2.theme) hamda QR-kod bezagi shablonini (qr2.qrTemplate) saqlaymiz. Bu ma’lumotlar brauzerda qoladi va serverga yuborilmaydi.',
      'Cookie fayllarini brauzer sozlamalarida o‘chirish yoki bloklash mumkin. qr2_sid cookie faylisiz kabinetga kirib bo‘lmaydi; qisqa havolalar cookie fayllarisiz ham ishlaydi.',
      'Agar majburiy bo‘lmagan cookie fayllaridan (masalan, tahlil uchun) foydalanishga qaror qilsak, ushbu bo‘limni oldindan yangilaymiz va roziligingizni so‘raymiz.',
    ] },
    { id: 'basis', h: '6. Ishlov berish asoslari', body: [
      'Biz shaxsga doir ma’lumotlarga «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 18-moddasida nazarda tutilgan asoslarda ishlov beramiz:',
      [
        'siz bilan tuzilgan shartnomani (Ofertani) bajarish — akkaunt va kirish, havolalar, QR-kodlar va sahifalar, statistika, yordam xizmati, to‘lov;',
        'qonunchilikda belgilangan majburiyatlarni bajarish — buxgalteriya va soliq hisobi, davlat organlarining qonuniy so‘rovlariga javob berish;',
        'Operator va uchinchi shaxslarning huquqlari va qonuniy manfaatlari — fishing, spam va hujumlardan himoya, so‘rovlar chastotasini cheklash, bunda shaxsga doir ma’lumotlar subyektlarining huquqlari va qonuniy manfaatlari buzilmasligi sharti bilan;',
        'sizning roziligingiz — faqat u bevosita talab qilinadigan hollarda (masalan, majburiy bo‘lmagan cookie fayllari yoki xabarnomalar paydo bo‘lsa).',
      ],
    ] },
    { id: 'purpose', h: '7. Ma’lumotlardan nima uchun foydalanamiz', body: [
      [
        'kabinetga kirishingiz va havolalarni boshqarishingiz uchun;',
        'havolalaringiz bo‘yicha o‘tishlar statistikasini ko‘rsatish uchun;',
        'to‘lovlarni qabul qilish va hisobvaraqlar taqdim etish uchun;',
        'fishing va zararli havolalarni aniqlash va bloklash uchun;',
        'Servis xavfsizligini ta’minlash, so‘rovlar chastotasini cheklash va suiiste’molliklarning oldini olish uchun;',
        'xizmat xabarlarini yuborish uchun: kirish havolasi, to‘lovlar, shartlarning o‘zgarishi va bloklashlar haqidagi bildirishnomalar;',
        'yordam xizmatiga murojaatlarga javob berish uchun;',
        'qonunchilik talablarini, shu jumladan buxgalteriya hisobi va davlat organlarining so‘rovlariga javob berish talablarini bajarish uchun.',
      ],
      'Biz ma’lumotlaringizdan reklama uchun foydalanmaymiz va alohida roziligingizsiz reklama xabarlarini yubormaymiz.',
    ] },
    { id: 'recipients', h: '8. Ma’lumotlarni kimga beramiz', body: [
      'Biz ma’lumotlarni sotmaymiz. Ularga ishlov berishni faqat ko‘rsatilgan maqsadlar uchun zarur hajmda quyidagi shaxslarga topshiramiz:',
      [
        'Cloudflare, Inc. (AQSh) — xosting, trafikni yetkazish tarmog‘i, ma’lumotlar bazasi, hujumlardan himoya va texnik jurnallar;',
        'Resend (Plus Five Five, Inc., AQSh) — kirish havolasi bilan xatlarni yuborish;',
        'Click, Payme, Uzum to‘lov tizimlari (O‘zbekiston) — to‘lov ulanganida to‘lovlarni qabul qilish va fiskal cheklar.',
      ],
      'Google va Telegram siz ushbu kirish usulini tanlaganingizda bizga kirish uchun ma’lumotlarni beradi. Davlat organlariga ma’lumotlar faqat qonunda bevosita nazarda tutilgan hollarda beriladi.',
      'Oluvchilarning amaldagi ro‘yxati doimo ushbu bo‘limda keltiriladi. Yangi oluvchi qo‘shilganda Siyosatni yangilaymiz.',
    ] },
    { id: 'storage', h: '9. Ma’lumotlar qayerda saqlanadi va transchegaraviy uzatish', body: [
      'Servis Cloudflare, Inc. (AQSh) infratuzilmasida joylashgan; ma’lumotlar bazasi Cloudflare’ning G‘arbiy Yevropadagi ma’lumotlar markazlarida joylashgan. Cloudflare’ning texnik jurnallari uning turli mamlakatlardagi ma’lumotlar markazlarida saqlanishi mumkin. Elektron xatlarni Resend (AQSh) yuboradi. Shu sababli shaxsga doir ma’lumotlar O‘zbekiston Respublikasi hududidan tashqariga uzatiladi.',
      'Ma’lumotlarni chet elda saqlash, ularga ishlov berish va ularni transchegaraviy uzatish «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 15-moddasi va 27-1-moddasining uchinchi qismi asosida shaxsga doir ma’lumotlar subyektlari huquqlarining bir xil himoya qilinishini ta’minlovchi chet davlatlar ro‘yxatiga (Vazirlar Mahkamasining 2026-yil 29-iyuldagi 415-son qarori) kiritilgan davlatlarga amalga oshiriladi: Yevropa Ittifoqi davlatlari, Buyuk Britaniya va AQSh — EU-US Data Privacy Framework doirasida faoliyat yurituvchi tashkilotlarga nisbatan.',
      'Biz qonunga ko‘ra faqat O‘zbekistonda saqlanishi shart bo‘lgan ma’lumotlarga (biometrik va genetik ma’lumotlar, telekommunikatsiya operatorlari xizmatlaridan foydalanuvchilar ma’lumotlari) ishlov bermaymiz.',
    ] },
    { id: 'retention', h: '10. Saqlash muddatlari', body: [
      [
        'o‘tishlar statistikasi — o‘tish sanasidan boshlab 2 yilgacha; bepul tarifda so‘nggi 7 kun ko‘rsatiladi, avvalgi tarix pullik tarifga o‘tilganda ochilishi uchun saqlanadi;',
        'tashrif buyuruvchi identifikatori uchun sutkalik «tuz» — sutka tugaguniga qadar;',
        'tanlab topishdan himoya kalitlari — 48 soatdan ko‘p emas;',
        'Cloudflare’dagi ilova ishi jurnallari — 7 kun;',
        'kirish seansi — 30 sutkagacha (faollikda uzaytiriladi) yoki akkauntdan chiqqunga qadar;',
        'xatdagi kirish havolasi 15 daqiqa amal qiladi, u haqidagi yozuv 3 sutkadan kechiktirmay avtomatik ravishda o‘chiriladi;',
        'akkaunt ma’lumotlari, havolalar va sahifalar — akkaunt mavjud bo‘lguniga qadar;',
        'hisobvaraqlar va to‘lovlar to‘g‘risidagi ma’lumotlar — ular yaratilgan yil tugaganidan keyin 5 yil, shu jumladan akkaunt o‘chirilganidan keyin ham (buxgalteriya hisobi to‘g‘risidagi qonunchilik talabi). Ular bilan birga ro‘yxatdan o‘tish sanasi va qabul qilingan Oferta tahriri saqlanadi — telefon, pochta va ismsiz.',
      ],
    ] },
    { id: 'rights', h: '11. Sizning huquqlaringiz', body: [
      'Siz quyidagilarga haqlisiz: qanday ma’lumotlaringizga ishlov berayotganimizni bilish hamda ishlov berish asoslari, maqsadlari, muddatlari, oluvchilar va transchegaraviy uzatish haqida ma’lumot olish; ma’lumotlarni aniqlashtirish yoki to‘ldirish; ma’lumotlar to‘liq bo‘lmagan, eskirgan, noaniq, qonunga xilof ravishda olingan yoki ishlov berish maqsadlari uchun zarur bo‘lmagan hollarda ularga ishlov berishni to‘xtatib turishni yoki ularni yo‘q qilishni talab qilish; rozilikni qaytarib olish; harakatlarimiz ustidan vakolatli davlat organiga (O‘zbekiston Respublikasi Ichki ishlar vazirligi huzuridagi Migratsiya va personallashtirish departamenti) yoki sudga shikoyat qilish.',
      'Akkaunt ma’lumotlari, kirish usullari va seanslarni «Sozlamalar» bo‘limida ko‘rish va o‘zgartirish mumkin; u yerda akkauntni o‘chirish ham mumkin. O‘chirilganda havolalar, sahifalar, statistika, seanslar va kirish usullari darhol o‘chiriladi. Hisobvaraqlar va to‘lovlar to‘g‘risidagi ma’lumotlarni qonunga ko‘ra saqlashimiz shart (10-bo‘lim).',
      'Shaxsga doir ma’lumotlar bo‘yicha so‘rovlarni ma’lumotlar bilan bog‘liq manzil yoki akkauntdan support@qr2.uz manziliga yuboring. Aniqlashtirishlarni 3 kun ichida kiritamiz, boshqa so‘rovlarga 15 kun ichida javob beramiz; rad etilgan taqdirda asoslantirilgan javobni 10 kun ichida yuboramiz.',
    ] },
    { id: 'changes', h: '12. Siyosatning o‘zgarishi', body: [
      'Yangi tahrir sanasi ko‘rsatilgan holda ushbu sahifada e’lon qilinadi. Agar o‘zgarishlar jiddiy bo‘lsa, bu haqda kabinetda xabar beramiz. Agar ishlov berish maqsadlari o‘zgarsa, roziligingizni qaytadan so‘raymiz.',
    ] },
  ],
};

const T = {
  ru: {
    docs: 'Документы', terms: 'Публичная оферта', privacy: 'Политика конфиденциальности', segTerms: 'Оферта', segPrivacy: 'Конфиденциальность', edition: `Редакция от ${EDITION}`, toc: 'Содержание',
    sub: { terms: 'Условия использования сервиса коротких ссылок и QR-кодов QR2.uz.', privacy: 'Какие данные собирает QR2.uz, зачем и как долго их хранит.' },
  },
  uz: {
    docs: 'Hujjatlar', terms: 'Ommaviy oferta', privacy: 'Maxfiylik siyosati', segTerms: 'Oferta', segPrivacy: 'Maxfiylik', edition: `${EDITION} tahriri`, toc: 'Mundarija',
    sub: { terms: 'QR2.uz qisqa havolalar va QR-kodlar servisidan foydalanish shartlari.', privacy: 'QR2.uz qanday ma’lumotlarni yig‘adi, nima uchun va qancha saqlaydi.' },
  },
};

function CookieTable({ rows }: { rows: string[][] }) {
  const [head, ...body] = rows;
  return (
    <table className="legal-table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{body.map((r) => <tr key={r[0]}>{r.map((c, j) => <td key={j} data-label={head[j]}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

export default function Legal({ doc }: { doc: Doc }) {
  const t = useT(T);
  const { lang } = usePrefs();
  const sections = (doc === 'terms' ? TERMS : PRIVACY)[lang];
  const title = doc === 'terms' ? t.terms : t.privacy;
  useTitle(title + ' — QR2.uz');
  return (
    <div className="stage" style={{ background: 'var(--background)' }}>
      <PublicHeader />
      <main>
        <section style={{ padding: '64px 0 48px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
          <div className="container col g4">
            <p className="label muted">{t.docs}</p>
            <h1 className="t48 fw7" style={{ textWrap: 'balance' }}>{title}</h1>
            <p className="t16 muted" style={{ maxWidth: 640 }}>{t.sub[doc]}</p>
            <div className="row g3 wrap">
              <div className="seg legal-seg" role="group" aria-label={t.docs}>
                <Link to="/terms" className={doc === 'terms' ? 'is-on' : ''} aria-current={doc === 'terms' ? 'page' : undefined}>{t.segTerms}</Link>
                <Link to="/privacy" className={doc === 'privacy' ? 'is-on' : ''} aria-current={doc === 'privacy' ? 'page' : undefined}>{t.segPrivacy}</Link>
              </div>
              <span className="badge b-out">{t.edition}</span>
            </div>
          </div>
        </section>
        <section style={{ padding: '48px 0 80px' }}>
          <div className="container legal-grid">
            <nav className="legal-toc" aria-label={t.toc}>
              <p className="t12 muted upper fw6" style={{ padding: '0 12px 8px' }}>{t.toc}</p>
              {sections.map((s) => <a key={s.id} href={'#' + s.id} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth' }); }}>{s.h}</a>)}
            </nav>
            <article className="legal" lang={lang}>
              {sections.map((s) => (
                <div key={s.id}>
                  <h2 id={s.id}>{s.h}</h2>
                  {s.body.map((b, i) => (typeof b === 'string' ? <p key={i}>{b}</p> : !Array.isArray(b) ? <CookieTable key={i} rows={b.table} /> : <ul key={i}>{b.map((li) => <li key={li}>{li}</li>)}</ul>))}
                </div>
              ))}
            </article>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
