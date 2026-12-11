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
      'Регистрируясь в Сервисе и отмечая согласие с Офертой, пользователь (далее — «Пользователь») принимает её условия в полном объёме (акцептует Оферту). Если Пользователь не согласен с условиями, он не должен использовать Сервис.',
      'Оферта составлена на узбекском и русском языках. Тексты равнозначны; при расхождении применяется текст на государственном языке.',
    ] },
    { id: 'account', h: '2. Регистрация и аккаунт', body: [
      'Для работы с Сервисом нужен аккаунт. Регистрация и вход — по номеру телефона и паролю, через аккаунт Google или Telegram либо по ссылке, отправленной на электронную почту. Сокращать ссылки без регистрации нельзя.',
      'Действия, совершённые после входа любым из этих способов, считаются совершёнными Пользователем. Пользователь указывает достоверные данные и использует только принадлежащие ему номер телефона, почту и аккаунты.',
      'Пользователь отвечает за сохранность пароля и доступа к аккаунтам Google, Telegram и почте, через которые выполняется вход. Если доступ получил кто-то посторонний, Пользователь должен сменить пароль, отвязать лишние способы входа в настройках и завершить другие сеансы.',
      'Пользователь может в любой момент удалить аккаунт в разделе «Настройки». Ссылки, QR-коды, страницы, статистика, сеансы и способы входа удаляются сразу, короткие ссылки перестают работать. Журнал действий в аккаунте удаляется вместе с аккаунтом, кроме случаев, указанных в разделе 10 Политики конфиденциальности. Счета, подписки и сведения о платежах хранятся 5 лет, как требует законодательство о бухгалтерском учёте; вместе с ними в псевдонимизированном виде хранится запись об аккаунте — без телефона, почты, имени и способов входа.',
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
      'Servisda ro‘yxatdan o‘tib, Oferta bilan roziligini belgilagan foydalanuvchi (keyingi o‘rinlarda — «Foydalanuvchi») uning shartlarini to‘liq hajmda qabul qiladi (Ofertani aksept qiladi). Agar Foydalanuvchi shartlarga rozi bo‘lmasa, u Servisdan foydalanmasligi kerak.',
      'Oferta o‘zbek va rus tillarida tuzilgan. Matnlar teng kuchga ega; ular o‘rtasida tafovut bo‘lsa, davlat tilidagi matn qo‘llaniladi.',
    ] },
    { id: 'account', h: '2. Ro‘yxatdan o‘tish va akkaunt', body: [
      'Servisdan foydalanish uchun akkaunt kerak. Ro‘yxatdan o‘tish va kirish — telefon raqami va parol orqali, Google yoki Telegram akkaunti orqali yoxud elektron pochtaga yuborilgan havola orqali amalga oshiriladi. Ro‘yxatdan o‘tmasdan havolalarni qisqartirib bo‘lmaydi.',
      'Ushbu usullarning istalgani bilan kirgandan keyin amalga oshirilgan harakatlar Foydalanuvchi tomonidan amalga oshirilgan hisoblanadi. Foydalanuvchi ishonchli ma’lumotlarni ko‘rsatadi va faqat o‘ziga tegishli telefon raqami, pochta va akkauntlardan foydalanadi.',
      'Foydalanuvchi parolning, shuningdek kirish uchun foydalaniladigan Google, Telegram akkauntlari va pochtaning maxfiyligi va xavfsizligi uchun javob beradi. Agar akkauntga begona shaxs kirgan bo‘lsa, Foydalanuvchi sozlamalarda parolni o‘zgartirishi, ortiqcha kirish usullarini akkauntdan ajratishi va boshqa seanslarni yakunlashi kerak.',
      'Foydalanuvchi istalgan vaqtda «Sozlamalar» bo‘limida akkauntni o‘chirishi mumkin. Havolalar, QR-kodlar, sahifalar, statistika, seanslar va kirish usullari darhol o‘chiriladi, qisqa havolalar ishlamay qoladi. Akkauntdagi harakatlar jurnali akkaunt bilan birga o‘chiriladi, Maxfiylik siyosatining 10-bo‘limida ko‘rsatilgan hollar bundan mustasno. Hisobvaraqlar, obunalar va to‘lovlar to‘g‘risidagi ma’lumotlar buxgalteriya hisobi to‘g‘risidagi qonunchilik talabiga ko‘ra 5 yil saqlanadi; ular bilan birga akkaunt haqidagi yozuv psevdonimlashtirilgan holda — telefon, pochta, ism va kirish usullarisiz saqlanadi.',
    ] },
    { id: 'rules', h: '3. Ruxsat etilgan foydalanish', body: [
      'Quyidagilarga olib boruvchi havolalar, QR-kodlar va sahifalarni yaratish taqiqlanadi:',
      ['fishing sahifalari va parollar yoki bank kartalari ma’lumotlarini aldov yo‘li bilan yig‘uvchi saytlar;', 'zararli dasturiy ta’minot va qurilmalar ishini buzuvchi fayllar;', 'spam va qabul qiluvchilarning roziligisiz ommaviy xabarlar;', 'O‘zbekiston Respublikasi qonunchiligiga ko‘ra tarqatilishi taqiqlangan materiallar.'],
      'Ijrochi yo‘naltirish manzillarini qo‘lda va avtomatik tarzda, shu jumladan xavfli saytlarning ochiq ro‘yxatlari bo‘yicha tekshirishga hamda ushbu qoidalarni buzuvchi havolani ogohlantirishsiz bloklashga haqli, biroq barcha xavfli manzillar aniqlanishini kafolatlamaydi. Bloklangan havolaga o‘tgan tashrif buyuruvchi ogohlantirish sahifasini ko‘radi. Qoidabuzarliklar takrorlansa, akkaunt bloklanishi mumkin.',
      'Zararli havola haqida sayt pastki qismidagi «Havola ustidan shikoyat» shakli orqali xabar berish mumkin.',
    ] },
    { id: 'plans', h: '4. Tariflar va to‘lov', body: [
      'Servis «Tariflar» sahifasida e’lon qilingan tariflar bo‘yicha taqdim etiladi. Bepul tarif muddatsiz va kartani bog‘lamasdan amal qiladi. Narxlar so‘mda ko‘rsatilgan.',
      'Pullik tariflar oylik yoki yillik (chegirma bilan) to‘lov asosida to‘lanadi. To‘lov usullari — Click, Payme, Uzum, «Biznes» va «Pro» tariflarida yuridik shaxslar uchun esa hisobvaraq bo‘yicha — to‘lov sahifasida ko‘rsatilgan; ulardan faqat u yerda mavjud deb belgilanganlari qabul qilinadi. Tarif to‘lov tizimi to‘lovni tasdiqlaganidan keyin ulanadi.',
      'Agar pullik davr tugagan va uzaytirilmagan bo‘lsa, akkaunt bepul tarifga o‘tadi. Yaratilgan havolalar ishlashda davom etadi; yangi havolalar yaratish limitlari va statistikaning ko‘rsatiladigan davri — bepul tarif bo‘yicha.',
    ] },
    { id: 'service', h: '5. Servisning ishlashi', body: [
      'Ijrochi Servisning kecha-kunduz ishlashini ta’minlashga intiladi, biroq uzilishlar bo‘lmasligini kafolatlamaydi: rejali ishlar va infratuzilma yetkazib beruvchilarida nosozliklar bo‘lishi mumkin. Uzoq davom etadigan rejali ishlar haqida oldindan xabar beramiz.',
      'Qisqa havolalar bo‘yicha o‘tishlar statistikada hisobga olinadi, botlarning o‘tishlari va messenjerlardagi oldindan ko‘rishlar bundan mustasno. Statistika ma’lumotnoma xarakteriga ega.',
      'Agar qonunchilikda boshqacha tartib nazarda tutilmagan bo‘lsa, Ijrochi Foydalanuvchi havolalari olib boradigan saytlarning mazmuni va Servis ishidagi uzilishlar tufayli yuzaga kelgan zararlar uchun javob bermaydi.',
    ] },
    { id: 'changes', h: '6. Shartlarni o‘zgartirish', body: [
      'Ijrochi Oferta va tariflarni o‘zgartirishi mumkin. Yangi tahrir sanasi ko‘rsatilgan holda ushbu sahifada e’lon qilinadi. To‘langan davr shartlarini yomonlashtiradigan o‘zgarishlar haqida oldindan xabar beramiz; to‘langan davr esa u tugaguniga qadar avvalgi shartlarda amal qiladi.',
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
      'Собственник и оператор базы персональных данных (далее — «Оператор», «мы»):',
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
        'фото профиля из Telegram или Google — только ссылка на него, если вы вошли этим способом; фото показывается в вашем кабинете, удаляется вместе с аккаунтом;',
        'адрес электронной почты — при входе по ссылке из письма или если вы укажете его в профиле;',
        'имя и название компании — если вы их укажете;',
        'язык интерфейса, дату принятия Оферты и Политики и принятую редакцию;',
        'сеансы входа: дату, тип операционной системы и браузера;',
        'если вы включите двухфакторную защиту — секрет для кода из приложения (в зашифрованном виде) и резервные коды (только в виде хеша);',
        'ссылки, QR-коды, страницы link-in-bio, теги и настройки, которые вы создали;',
        'счета, тарифы и статусы оплат (данные банковских карт обрабатывают платёжные системы — к нам они не попадают).',
      ],
      'Если вы отправляете жалобу на ссылку, мы храним её причину и текст. Контактные данные в форме жалобы не запрашиваются — не указывайте в тексте лишних персональных данных.',
    ] },
    { id: 'click-data', h: '3. Данные о переходах', body: [
      'IP-адрес посетителя короткой ссылки не записывается в нашу базу данных. В момент перехода он используется, чтобы определить регион или страну и рассчитать идентификатор для подсчёта уникальных посетителей; после окончания суток и удаления соли он становится обезличенным. Мы записываем только:',
      ['регион (одна из 14 областей Узбекистана) или страну — по сетевым данным провайдера инфраструктуры;', 'тип устройства, операционную систему и браузер;', 'домен сайта, с которого пришёл посетитель, — без пути и параметров;', 'признак «скан QR» или «переход по ссылке», дату и время;', 'идентификатор посетителя — хеш от IP-адреса, User-Agent и случайной соли, которая меняется каждые сутки.'],
      'Соль удаляется после окончания суток (по времени Ташкента), после чего идентификатор нельзя связать с IP-адресом или с посещениями в другие дни.',
      'Владелец ссылки видит только сводную статистику: число переходов, регионы, устройства, источники. Сведения, позволяющие установить личность посетителя, ему не передаются. Поскольку мы не храним данных, по которым можно узнать конкретного посетителя, мы не можем найти его записи по запросу.',
      'Содержание страниц link-in-bio и адреса назначения размещает владелец аккаунта; он отвечает за законность размещённых там персональных данных третьих лиц.',
      'Переходы ботов и предпросмотры в мессенджерах не учитываются. Сторонних счётчиков и рекламных трекеров на страницах переадресации нет.',
    ] },
    { id: 'security', h: '4. Безопасность, журналы и защита от перебора', body: [
      'Чтобы защитить вход, регистрацию, отправку ссылки на почту, жалобы и ввод пароля ссылки от перебора и спама, мы считаем число запросов. Для этого храним ключ, вычисленный с помощью HMAC с секретным ключом из IP-адреса, а при входе — также из номера телефона или адреса почты. Сам IP-адрес не сохраняется, но такой ключ — псевдонимизированные, а не обезличенные данные. Записи удаляются автоматически не позднее чем через 48 часов.',
      'Провайдер инфраструктуры Cloudflare, Inc. (США; участник EU-U.S. Data Privacy Framework) в момент запроса обрабатывает IP-адрес и сведения о запросе на ближайшем к посетителю сервере своей сети, чтобы доставить трафик и защитить сайт от атак. Журналы запросов с IP-адресами и User-Agent мы у Cloudflare не ведём. Журнал ошибок приложения содержит только технические сведения об ошибке — без IP-адреса, User-Agent, номера телефона и адреса почты — и хранится 7 дней.',
      'Журнал действий в аккаунте. Мы записываем, когда вы регистрируетесь и входите (и каким способом), создаёте, изменяете и удаляете ссылки, публикуете страницы, меняете тариф и оплачиваете его. В журнале хранятся только тип действия, дата и время, короткий адрес ссылки, тариф и сумма — без IP-адресов, телефона, почты и адресов назначения. Журнал нужен, чтобы помогать вам через поддержку, расследовать злоупотребления (например, фишинговые ссылки), разбирать споры по оплате, обеспечивать безопасность Сервиса и вести внутреннюю статистику его использования. Мы не используем журнал для рекламы. Основание — права и законные интересы Оператора и третьих лиц (статья 18 Закона «О персональных данных») при условии, что не нарушаются ваши права. Срок хранения — 180 дней; при удалении аккаунта — см. раздел 10.',
      'Журнал действий администраторов. Действия сотрудников, у которых есть доступ к персональным данным (вход в панель администратора, блокировка, изменение тарифа, выгрузка списков), фиксируются: кто, когда, какое действие и в отношении какого аккаунта или ссылки. Это обязательная мера защиты персональных данных (статьи 27 и 31 Закона «О персональных данных»). Журнал хранится 3 года.',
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
        'ваше согласие — только там, где оно прямо требуется (например, если появятся необязательные cookie или рекламные рассылки).',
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
        'Cloudflare, Inc. (США; участник EU-U.S. Data Privacy Framework) — хостинг, сеть доставки трафика, база данных, защита от атак и журнал ошибок приложения;',
        'Resend (Plus Five Five, Inc., США; участник EU-U.S. Data Privacy Framework) — отправка писем со ссылкой для входа; данные хранятся в США, письма и журналы доставки — 30 дней;',
        'платёжные системы Click, Payme, Uzum (Узбекистан) — приём платежей и фискальные чеки, когда оплата подключена.',
      ],
      'Google и Telegram передают нам данные для входа, когда вы выбираете этот способ. Государственным органам данные передаются только в случаях, прямо предусмотренных законом.',
      'Актуальный перечень получателей всегда приведён в этом разделе. При добавлении получателя мы обновим Политику.',
    ] },
    { id: 'storage', h: '9. Где хранятся данные и трансграничная передача', body: [
      'Сервис размещён на инфраструктуре Cloudflare, Inc. (США). База данных находится в дата-центрах Cloudflare в Западной Европе (государства Европейского союза или Великобритания). Запросы посетителей обрабатываются на ближайшем к ним сервере сети Cloudflare, который может находиться за пределами Узбекистана. Письма со ссылкой для входа отправляет Plus Five Five, Inc. (сервис Resend, США); данные писем хранятся у Resend в США. Поэтому персональные данные передаются за пределы Республики Узбекистан.',
      'Хранение и обработка данных за рубежом и их трансграничная передача осуществляются на основании статьи 15 и части третьей статьи 27-1 Закона «О персональных данных» в государства, включённые в перечень иностранных государств, обеспечивающих адекватную защиту прав субъектов персональных данных (постановление Кабинета Министров № 415 от 29.07.2026): в государства Европейского союза, Великобританию и в США — в отношении организаций, участвующих в EU-U.S. Data Privacy Framework. Cloudflare, Inc. и Plus Five Five, Inc. (Resend) участвуют в EU-U.S. Data Privacy Framework (реестр www.dataprivacyframework.gov, проверено 11.12.2026). Мы проверяем их участие не реже раза в квартал. Если участие получателя прекратится, мы прекратим передачу ему данных или переведём обработку к получателю в государстве из перечня и обновим Политику.',
      'Мы не обрабатываем данные, которые закон требует хранить на территории Республики Узбекистан (биометрические и генетические данные, данные пользователей услуг операторов телекоммуникаций).',
    ] },
    { id: 'retention', h: '10. Сроки хранения', body: [
      [
        'статистика переходов — до 2 лет с даты перехода; на бесплатном тарифе показываются последние 7 дней, более ранняя история хранится, чтобы стать доступной при переходе на платный тариф;',
        'суточная соль для идентификатора посетителя — до окончания суток;',
        'ключи защиты от перебора — не дольше 48 часов;',
        'журнал ошибок приложения у Cloudflare (без персональных данных) — 7 дней;',
        'письма со ссылкой для входа и журнал их доставки у Resend — 30 дней;',
        'сеанс входа — до 30 суток (продлевается при активности) или до выхода из аккаунта;',
        'ссылка входа из письма действует 15 минут, запись о ней удаляется автоматически не позднее чем через 3 суток;',
        'данные аккаунта, ссылки и страницы — пока существует аккаунт;',
        'журнал действий в аккаунте — 180 дней с даты действия. При удалении аккаунта журнал удаляется сразу;',
        'журнал действий администраторов — 3 года;',
        'счета, подписки и сведения о платежах — 5 лет после окончания года, в котором они созданы (статья 29 Закона «О бухгалтерском учёте»), в том числе после удаления аккаунта. Вместе с ними в псевдонимизированном виде хранятся внутренний идентификатор аккаунта, дата регистрации, дата и версия принятой Оферты — без телефона, почты, имени и способов входа; войти в такой аккаунт нельзя. По истечении срока эти данные удаляются в течение 3 дней.',
      ],
    ] },
    { id: 'rights', h: '11. Ваши права', body: [
      'Вы вправе: знать, какие ваши данные мы обрабатываем, и получить сведения об основаниях, целях, сроках, получателях и трансграничной передаче; изменить (уточнить) или дополнить данные; потребовать временно приостановить обработку или уничтожить данные, если они неполные, устаревшие, неточные, незаконно полученные или не нужны для целей обработки; отозвать согласие; обжаловать наши действия в уполномоченный орган (Департамент миграции и персонализации при Министерстве внутренних дел Республики Узбекистан) или в суд.',
      'Посмотреть и изменить данные аккаунта, способы входа и сеансы можно в разделе «Настройки»; там же можно удалить аккаунт. При удалении ссылки, страницы, статистика, сеансы и способы входа стираются сразу. Журнал действий в аккаунте удаляется вместе с аккаунтом (кроме случаев, указанных в разделе 10). Счета и сведения о платежах мы обязаны хранить по закону (раздел 10).',
      'Запросы о персональных данных направляйте на support@qr2.uz с адреса почты или из аккаунта, связанного с данными, либо письмом по почтовому адресу Оператора (раздел 1). Сроки: уточнение или дополнение данных — не позднее 3 дней с получения запроса, после чего мы сообщим вам о результате; на запрос о сведениях об обработке ваших данных отвечаем в течение 10 дней, а если отказываем — в тот же срок направляем письменный мотивированный отказ; при отзыве согласия прекращаем обработку и уничтожаем данные, которые обрабатывались на основании согласия, не позднее следующего рабочего дня; данные, цель обработки которых достигнута, уничтожаем в течение 3 дней, кроме тех, которые обязаны хранить по закону (раздел 10); данные, обработанные с нарушением закона, уничтожаем не позднее 1 рабочего дня с получения требования.',
    ] },
    { id: 'changes', h: '12. Изменения политики', body: [
      'Новая редакция публикуется на этой странице с датой. Если изменения существенные, мы сообщим о них в кабинете. Если меняются цели обработки, мы запросим ваше согласие заново.',
    ] },
  ],
  uz: [
    { id: 'scope', h: '1. Operator va umumiy qoidalar', body: [
      'Siyosat QR2.uz servisi (keyingi o‘rinlarda — «Servis») qanday shaxsga doir ma’lumotlarga, qanday asosda va nima maqsadda ishlov berishini hamda ularni qancha muddat saqlashini tavsiflaydi. Siyosat akkaunt egalariga hamda qisqa havolalar va link-in-bio sahifalariga tashrif buyuruvchilarga nisbatan qo‘llaniladi.',
      'Shaxsga doir ma’lumotlar bazasining mulkdori va operatori (keyingi o‘rinlarda — «Operator», «biz»):',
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
        'Telegram yoki Google profil rasmi — kirgan bo‘lsangiz, faqat rasmga havola; u kabinetingizda ko‘rsatiladi va akkaunt bilan birga o‘chiriladi;',
        'elektron pochta manzili — xatdagi havola orqali kirishda yoki uni profilda ko‘rsatsangiz;',
        'ism va kompaniya nomi — agar ularni ko‘rsatsangiz;',
        'interfeys tili, Oferta va Siyosat qabul qilingan sana hamda ularning qabul qilingan tahriri;',
        'kirish seanslari: sana, operatsion tizim va brauzer turi;',
        'ikki bosqichli himoyani yoqsangiz — ilovadagi kod uchun maxfiy kalit (shifrlangan holda) va zaxira kodlar (faqat xesh ko‘rinishida);',
        'siz yaratgan havolalar, QR-kodlar, link-in-bio sahifalari, teglar va sozlamalar;',
        'hisobvaraqlar, tariflar va to‘lov holatlari (bank kartalari ma’lumotlariga to‘lov tizimlari ishlov beradi — ular bizga kelmaydi).',
      ],
      'Agar siz havola ustidan shikoyat yuborsangiz, biz uning sababi va matnini saqlaymiz. Shikoyat shaklida aloqa ma’lumotlari so‘ralmaydi — matnda ortiqcha shaxsga doir ma’lumotlarni ko‘rsatmang.',
    ] },
    { id: 'click-data', h: '3. O‘tishlar haqidagi ma’lumotlar', body: [
      'Qisqa havolaga tashrif buyuruvchining IP-manzili ma’lumotlar bazamizga yozilmaydi. O‘tish paytida u hudud yoki mamlakatni aniqlash hamda takrorlanmas (unikal) tashrif buyuruvchilarni hisoblash uchun identifikatorni hisoblashda ishlatiladi; sutka tugab, «tuz» o‘chirilgach, bu identifikator egasizlantiriladi. Biz faqat quyidagilarni yozib olamiz:',
      ['hudud (O‘zbekistonning 14 ta hududidan biri) yoki mamlakat — infratuzilma provayderining tarmoq ma’lumotlari bo‘yicha;', 'qurilma turi, operatsion tizim va brauzer;', 'tashrif buyuruvchi kelgan saytning domeni — yo‘l va parametrlarsiz;', '«QR skanerlash» yoki «havola orqali o‘tish» belgisi, sana va vaqt;', 'tashrif buyuruvchi identifikatori — IP-manzil, User-Agent va har sutkada almashadigan tasodifiy «tuz»dan (salt) olingan xesh.'],
      '«Tuz» sutka tugaganidan keyin (Toshkent vaqti bo‘yicha) o‘chiriladi, shundan so‘ng identifikatorni IP-manzil yoki boshqa kunlardagi tashriflar bilan bog‘lab bo‘lmaydi.',
      'Havola egasi faqat umumlashtirilgan statistikani ko‘radi: o‘tishlar soni, hududlar, qurilmalar, manbalar. Tashrif buyuruvchining shaxsini aniqlash imkonini beruvchi ma’lumotlar unga berilmaydi. Biz muayyan tashrif buyuruvchini aniqlash mumkin bo‘lgan ma’lumotlarni saqlamaganimiz sababli, so‘rov bo‘yicha uning yozuvlarini topa olmaymiz.',
      'Link-in-bio sahifalarining mazmuni va yo‘naltirish manzillarini akkaunt egasi joylashtiradi; u yerda uchinchi shaxslarning shaxsga doir ma’lumotlari qonuniy joylashtirilishi uchun akkaunt egasi javob beradi.',
      'Botlarning o‘tishlari va messenjerlardagi oldindan ko‘rishlar hisobga olinmaydi. Yo‘naltirish sahifalarida uchinchi tomon hisoblagichlari va reklama trekerlari yo‘q.',
    ] },
    { id: 'security', h: '4. Xavfsizlik, jurnallar va ko‘p marta urinib topish (brute-force) hujumlaridan himoya', body: [
      'Kirish, ro‘yxatdan o‘tish, pochtaga havola yuborish, shikoyatlar va havola parolini kiritishni ko‘p marta urinib topish (brute-force) va spamdan himoya qilish uchun biz so‘rovlar sonini hisoblaymiz. Buning uchun IP-manzildan, kirishda esa telefon raqami yoki pochta manzilidan ham maxfiy kalit bilan HMAC yordamida hisoblangan kalitni saqlaymiz. IP-manzilning o‘zi saqlanmaydi, biroq bunday kalit egasizlantirilgan ma’lumot emas, balki psevdonimlashtirilgan ma’lumot hisoblanadi. Yozuvlar 48 soatdan kechiktirmay avtomatik ravishda o‘chiriladi.',
      'Infratuzilma provayderi Cloudflare, Inc. (AQSh; EU-U.S. Data Privacy Framework ishtirokchisi) trafikni yetkazish va saytni hujumlardan himoya qilish uchun so‘rov paytida IP-manzil va so‘rov haqidagi ma’lumotlarga o‘z tarmog‘ining tashrif buyuruvchiga eng yaqin serverida ishlov beradi. Biz Cloudflare’da IP-manzil va User-Agent yozilgan so‘rovlar jurnallarini yuritmaymiz. Ilova xatolari jurnalida faqat xato haqidagi texnik ma’lumotlar saqlanadi — IP-manzil, User-Agent, telefon raqami va pochta manzilisiz — va u 7 kun saqlanadi.',
      'Akkauntdagi harakatlar jurnali. Biz ro‘yxatdan o‘tganingiz va kirganingiz (va qaysi usulda), havolalarni yaratganingiz, o‘zgartirganingiz va o‘chirganingiz, sahifalarni e’lon qilganingiz, tarifni o‘zgartirganingiz va uni to‘laganingizni qayd etamiz. Jurnalda faqat harakat turi, sana va vaqt, havolaning qisqa manzili, tarif va summa saqlanadi — IP-manzillar, telefon, pochta va yo‘naltirish manzillarisiz. Jurnal sizga yordam xizmati orqali ko‘maklashish, suiiste’mollarni (masalan, fishing havolalarini) tekshirish, to‘lov bo‘yicha nizolarni hal qilish, Servis xavfsizligini ta’minlash va undan foydalanishning ichki statistikasini yuritish uchun kerak. Biz jurnaldan reklama uchun foydalanmaymiz. Asos — huquqlaringiz buzilmasligi sharti bilan Operator va uchinchi shaxslarning huquqlari va qonuniy manfaatlari («Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 18-moddasi). Saqlash muddati — 180 kun; akkaunt o‘chirilganda — 10-bo‘limga qarang.',
      'Administratorlar harakatlari jurnali. Shaxsga doir ma’lumotlardan foydalanish huquqiga ega xodimlarning harakatlari (administrator paneliga kirish, bloklash, tarifni o‘zgartirish, ro‘yxatlarni yuklab olish) qayd etiladi: kim, qachon, qanday harakat va qaysi akkaunt yoki havolaga nisbatan. Bu shaxsga doir ma’lumotlarni himoya qilishning majburiy chorasi («Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 27 va 31-moddalari). Jurnal 3 yil saqlanadi.',
    ] },
    { id: 'cookies', h: '5. Cookie fayllari va brauzer xotirasi', body: [
      'Biz faqat shaxsiy kabinetga kirish uchun zarur bo‘lgan cookie fayllaridan foydalanamiz. Ular siz bilan tuzilgan shartnomani bajarish uchun kerak («Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 18-moddasi), shuning uchun ularga alohida rozilik so‘ramaymiz. Tahlil va reklama uchun cookie fayllaridan foydalanmaymiz. Qisqa havolalarning yo‘naltirish sahifalarida bizning cookie fayllarimiz o‘rnatilmaydi.',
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
        'sizning roziligingiz — faqat u bevosita talab qilinadigan hollarda (masalan, majburiy bo‘lmagan cookie fayllari yoki axborot-reklama xatlari paydo bo‘lsa).',
      ],
    ] },
    { id: 'purpose', h: '7. Ma’lumotlardan nima uchun foydalanamiz', body: [
      [
        'kabinetga kirishingiz va havolalarni boshqarishingiz uchun;',
        'havolalaringiz bo‘yicha o‘tishlar statistikasini ko‘rsatish uchun;',
        'to‘lovlarni qabul qilish va hisobvaraqlarni rasmiylashtirish uchun;',
        'fishing va zararli havolalarni aniqlash va bloklash uchun;',
        'Servis xavfsizligini ta’minlash, so‘rovlar chastotasini cheklash va suiiste’mollarning oldini olish uchun;',
        'xizmat xabarlarini yuborish uchun: kirish havolasi, to‘lovlar, shartlarning o‘zgarishi va bloklashlar haqidagi bildirishnomalar;',
        'yordam xizmatiga murojaatlarga javob berish uchun;',
        'qonunchilik talablarini, shu jumladan buxgalteriya hisobi va davlat organlarining so‘rovlariga javob berish talablarini bajarish uchun.',
      ],
      'Biz ma’lumotlaringizdan reklama uchun foydalanmaymiz va alohida roziligingizsiz reklama xabarlarini yubormaymiz.',
    ] },
    { id: 'recipients', h: '8. Ma’lumotlarni kimga beramiz', body: [
      'Biz ma’lumotlarni sotmaymiz. Ularga ishlov berishni faqat ko‘rsatilgan maqsadlar uchun zarur hajmda quyidagi shaxslarga topshiramiz:',
      [
        'Cloudflare, Inc. (AQSh; EU-U.S. Data Privacy Framework ishtirokchisi) — xosting, trafikni yetkazish tarmog‘i, ma’lumotlar bazasi, hujumlardan himoya va ilova xatolari jurnali;',
        'Resend (Plus Five Five, Inc., AQSh; EU-U.S. Data Privacy Framework ishtirokchisi) — kirish havolasi bilan xatlarni yuborish; ma’lumotlar AQShda saqlanadi, xatlar va ularni yetkazish jurnallari — 30 kun;',
        'Click, Payme, Uzum to‘lov tizimlari (O‘zbekiston) — to‘lov ulanganida to‘lovlarni qabul qilish va fiskal cheklar.',
      ],
      'Google va Telegram siz ushbu kirish usulini tanlaganingizda bizga kirish uchun ma’lumotlarni beradi. Davlat organlariga ma’lumotlar faqat qonunda bevosita nazarda tutilgan hollarda beriladi.',
      'Oluvchilarning amaldagi ro‘yxati doimo ushbu bo‘limda keltiriladi. Yangi oluvchi qo‘shilganda Siyosatni yangilaymiz.',
    ] },
    { id: 'storage', h: '9. Ma’lumotlar qayerda saqlanadi va transchegaraviy uzatish', body: [
      'Servis Cloudflare, Inc. (AQSh) infratuzilmasida joylashgan. Ma’lumotlar bazasi Cloudflare’ning G‘arbiy Yevropadagi (Yevropa Ittifoqi davlatlari yoki Buyuk Britaniyadagi) ma’lumotlar markazlarida joylashgan. Tashrif buyuruvchilarning so‘rovlariga Cloudflare tarmog‘ining ularga eng yaqin serverida ishlov beriladi, bu server O‘zbekistondan tashqarida joylashgan bo‘lishi mumkin. Kirish havolasi bilan xatlarni Plus Five Five, Inc. (Resend servisi, AQSh) yuboradi; xatlar ma’lumotlari Resend’da AQShda saqlanadi. Shu sababli shaxsga doir ma’lumotlar O‘zbekiston Respublikasi hududidan tashqariga uzatiladi.',
      'Ma’lumotlarni chet elda saqlash, ularga ishlov berish va ularni transchegaraviy uzatish «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunning 15-moddasi va 27¹-moddasining uchinchi qismi asosida shaxsga doir ma’lumotlar subyektlari huquqlarining bir xil himoya qilinishini ta’minlovchi chet davlatlar ro‘yxatiga (Vazirlar Mahkamasining 2026-yil 29-iyuldagi 415-son qarori) kiritilgan davlatlarga amalga oshiriladi: Yevropa Ittifoqi davlatlariga, Buyuk Britaniyaga hamda AQShga — EU-U.S. Data Privacy Framework ishtirokchisi bo‘lgan tashkilotlarga nisbatan. Cloudflare, Inc. va Plus Five Five, Inc. (Resend) EU-U.S. Data Privacy Framework ishtirokchilaridir (www.dataprivacyframework.gov reestri, 2026-yil 11-dekabrda tekshirilgan). Biz ularning ishtirokini kamida chorakda bir marta tekshiramiz. Agar oluvchining ishtiroki tugatilsa, unga ma’lumotlar uzatishni to‘xtatamiz yoki ishlov berishni ro‘yxatdagi davlatdagi oluvchiga o‘tkazamiz va Siyosatni yangilaymiz.',
      'Biz qonunga ko‘ra O‘zbekiston Respublikasi hududida saqlanishi shart bo‘lgan shaxsga doir ma’lumotlarga (biometrik va genetik ma’lumotlar, telekommunikatsiya operatorlari xizmatlaridan foydalanuvchilar ma’lumotlari) ishlov bermaymiz.',
    ] },
    { id: 'retention', h: '10. Saqlash muddatlari', body: [
      [
        'o‘tishlar statistikasi — o‘tish sanasidan boshlab 2 yilgacha; bepul tarifda so‘nggi 7 kun ko‘rsatiladi, avvalgi tarix pullik tarifga o‘tilganda ochilishi uchun saqlanadi;',
        'tashrif buyuruvchi identifikatori uchun sutkalik «tuz» — sutka tugaguniga qadar;',
        'brute-force hujumlaridan himoya kalitlari — 48 soatdan ko‘p emas;',
        'Cloudflare’dagi ilova xatolari jurnali (shaxsga doir ma’lumotlarsiz) — 7 kun;',
        'kirish havolasi bilan xatlar va ularni yetkazish jurnali Resend’da — 30 kun;',
        'kirish seansi — 30 sutkagacha (faollikda uzaytiriladi) yoki akkauntdan chiqqunga qadar;',
        'xatdagi kirish havolasi 15 daqiqa amal qiladi, u haqidagi yozuv 3 sutkadan kechiktirmay avtomatik ravishda o‘chiriladi;',
        'akkaunt ma’lumotlari, havolalar va sahifalar — akkaunt mavjud bo‘lgan davr mobaynida (akkaunt o‘chirilguniga qadar);',
        'akkauntdagi harakatlar jurnali — harakat sanasidan boshlab 180 kun. Akkaunt o‘chirilganda jurnal darhol o‘chiriladi;',
        'administratorlar harakatlari jurnali — 3 yil;',
        'hisobvaraqlar, obunalar va to‘lovlar to‘g‘risidagi ma’lumotlar — ular yaratilgan yil tugaganidan keyin 5 yil («Buxgalteriya hisobi to‘g‘risida»gi Qonunning 29-moddasi), shu jumladan akkaunt o‘chirilganidan keyin ham. Ular bilan birga psevdonimlashtirilgan holda akkauntning ichki identifikatori, ro‘yxatdan o‘tish sanasi, Oferta qabul qilingan sana va uning tahriri saqlanadi — telefon, pochta, ism va kirish usullarisiz; bunday akkauntga kirib bo‘lmaydi. Muddat tugagach, bu ma’lumotlar 3 kun ichida o‘chiriladi.',
      ],
    ] },
    { id: 'rights', h: '11. Sizning huquqlaringiz', body: [
      'Siz quyidagilarga haqlisiz: qanday ma’lumotlaringizga ishlov berayotganimizni bilish hamda ishlov berish asoslari, maqsadlari, muddatlari, oluvchilar va transchegaraviy uzatish haqida ma’lumot olish; ma’lumotlarni o‘zgartirish (aniqlashtirish) yoki to‘ldirish; ma’lumotlar to‘liq bo‘lmagan, eskirgan, noaniq, qonunga xilof ravishda olingan yoki ishlov berish maqsadlari uchun zarur bo‘lmagan hollarda ularga ishlov berishni vaqtincha to‘xtatib turishni yoki ularni yo‘q qilishni talab qilish; rozilikni qaytarib olish; harakatlarimiz ustidan vakolatli davlat organiga (O‘zbekiston Respublikasi Ichki ishlar vazirligi huzuridagi Migratsiya va personallashtirish departamenti) yoki sudga shikoyat qilish.',
      'Akkaunt ma’lumotlari, kirish usullari va seanslarni «Sozlamalar» bo‘limida ko‘rish va o‘zgartirish mumkin; u yerda akkauntni o‘chirish ham mumkin. O‘chirilganda havolalar, sahifalar, statistika, seanslar va kirish usullari darhol o‘chiriladi. Akkauntdagi harakatlar jurnali akkaunt bilan birga o‘chiriladi (10-bo‘limda ko‘rsatilgan hollar bundan mustasno). Hisobvaraqlar va to‘lovlar to‘g‘risidagi ma’lumotlarni qonunga ko‘ra saqlashimiz shart (10-bo‘lim).',
      'Shaxsga doir ma’lumotlar bo‘yicha so‘rovlarni ma’lumotlar bilan bog‘liq elektron pochta manzilidan yoki akkauntdan support@qr2.uz manziliga yoki Operatorning pochta manziliga (1-bo‘lim) xat orqali yuboring. Muddatlar: ma’lumotlarni o‘zgartirish yoki to‘ldirish — so‘rov olingan paytdan boshlab 3 kundan kechiktirmay, so‘ngra natija haqida sizga xabar beramiz; ma’lumotlaringizga ishlov berish haqidagi ma’lumot olish so‘roviga 10 kun ichida javob beramiz, rad etilgan taqdirda esa shu muddatda yozma asoslantirilgan rad javobini yuboramiz; rozilik qaytarib olinganda, rozilik asosida ishlov berilgan ma’lumotlarga ishlov berishni to‘xtatamiz va ularni keyingi ish kunidan kechiktirmay yo‘q qilamiz; ishlov berish maqsadiga erishilgan ma’lumotlarni, qonunga ko‘ra saqlashimiz shart bo‘lganlaridan tashqari (10-bo‘lim), 3 kun ichida yo‘q qilamiz; qonunni buzgan holda ishlov berilgan ma’lumotlarni talab olingan paytdan boshlab 1 ish kunidan kechiktirmay yo‘q qilamiz.',
    ] },
    { id: 'changes', h: '12. Siyosatga o‘zgartirishlar kiritish', body: [
      'Yangi tahrir sanasi ko‘rsatilgan holda ushbu sahifada e’lon qilinadi. Agar o‘zgarishlar muhim bo‘lsa, bu haqda kabinetda xabar beramiz. Agar ishlov berish maqsadlari o‘zgarsa, roziligingizni qaytadan so‘raymiz.',
    ] },
  ],
};

const T = {
  ru: {
    docs: 'Документы', terms: 'Публичная оферта', privacy: 'Политика конфиденциальности', segTerms: 'Оферта', segPrivacy: 'Конфиденциальность', edition: `Редакция от ${EDITION}`, toc: 'Содержание',
    sub: { terms: 'Условия использования сервиса коротких ссылок и QR-кодов QR2.uz.', privacy: 'Какие данные собирает QR2.uz, зачем и как долго их хранит.' },
  },
  uz: {
    docs: 'Hujjatlar', terms: 'Ommaviy oferta', privacy: 'Maxfiylik siyosati', segTerms: 'Oferta', segPrivacy: 'Maxfiylik', edition: `Tahrir: ${EDITION}`, toc: 'Mundarija',
    sub: { terms: 'QR2.uz qisqa havolalar va QR-kodlar servisidan foydalanish shartlari.', privacy: 'QR2.uz qanday ma’lumotlarni yig‘adi, nima uchun va qancha muddat saqlaydi.' },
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
