// 14 регионов Узбекистана. Ключи — как в прототипе RegionMap; iso — код ISO 3166-2:UZ
// (Cloudflare отдаёт его в request.cf.regionCode без префикса страны).
export const UZ_REGIONS = [
  { key: 'kk', iso: 'QR', ru: 'Каракалпакстан', ruFull: 'Республика Каракалпакстан', uz: 'Qoraqalpog‘iston', uzFull: 'Qoraqalpog‘iston Respublikasi' },
  { key: 'xo', iso: 'XO', ru: 'Хорезм', ruFull: 'Хорезмская обл.', uz: 'Xorazm', uzFull: 'Xorazm viloyati' },
  { key: 'na', iso: 'NW', ru: 'Навои', ruFull: 'Навоийская обл.', uz: 'Navoiy', uzFull: 'Navoiy viloyati' },
  { key: 'bu', iso: 'BU', ru: 'Бухара', ruFull: 'Бухарская обл.', uz: 'Buxoro', uzFull: 'Buxoro viloyati' },
  { key: 'ji', iso: 'JI', ru: 'Джизак', ruFull: 'Джизакская обл.', uz: 'Jizzax', uzFull: 'Jizzax viloyati' },
  { key: 'sa', iso: 'SA', ru: 'Самарканд', ruFull: 'Самаркандская обл.', uz: 'Samarqand', uzFull: 'Samarqand viloyati' },
  { key: 'qa', iso: 'QA', ru: 'Кашкадарья', ruFull: 'Кашкадарьинская обл.', uz: 'Qashqadaryo', uzFull: 'Qashqadaryo viloyati' },
  { key: 'su', iso: 'SU', ru: 'Сурхандарья', ruFull: 'Сурхандарьинская обл.', uz: 'Surxondaryo', uzFull: 'Surxondaryo viloyati' },
  { key: 'si', iso: 'SI', ru: 'Сырдарья', ruFull: 'Сырдарьинская обл.', uz: 'Sirdaryo', uzFull: 'Sirdaryo viloyati' },
  { key: 'to', iso: 'TO', ru: 'Ташк. обл.', ruFull: 'Ташкентская обл.', uz: 'Toshkent vil.', uzFull: 'Toshkent viloyati' },
  { key: 'tc', iso: 'TK', ru: 'г. Ташкент', ruFull: 'г. Ташкент', uz: 'Toshkent sh.', uzFull: 'Toshkent shahri' },
  { key: 'nm', iso: 'NG', ru: 'Наманган', ruFull: 'Наманганская обл.', uz: 'Namangan', uzFull: 'Namangan viloyati' },
  { key: 'fe', iso: 'FA', ru: 'Фергана', ruFull: 'Ферганская обл.', uz: 'Farg‘ona', uzFull: 'Farg‘ona viloyati' },
  { key: 'an', iso: 'AN', ru: 'Андижан', ruFull: 'Андижанская обл.', uz: 'Andijon', uzFull: 'Andijon viloyati' },
] as const;

export type UzRegionKey = (typeof UZ_REGIONS)[number]['key'];

/** Регион клика: ключ области UZ, 'uz' (Узбекистан, область неизвестна), 'abroad' (другая страна), 'unknown'. */
export type ClickRegion = UzRegionKey | 'uz' | 'abroad' | 'unknown';

const BY_ISO = new Map<string, UzRegionKey>(UZ_REGIONS.map((r) => [r.iso, r.key]));

export function regionFromGeo(country: string | null | undefined, regionCode: string | null | undefined): ClickRegion {
  if (!country || country === 'XX' || country === 'T1') return 'unknown';
  if (country.toUpperCase() !== 'UZ') return 'abroad';
  const code = (regionCode || '').toUpperCase().replace(/^UZ-/, '');
  return BY_ISO.get(code) ?? 'uz';
}

export function regionName(key: string, lang: 'ru' | 'uz', full = false): string {
  const r = UZ_REGIONS.find((x) => x.key === key);
  if (r) return lang === 'ru' ? (full ? r.ruFull : r.ru) : full ? r.uzFull : r.uz;
  if (key === 'abroad') return lang === 'ru' ? 'Вне Узбекистана' : 'O‘zbekistondan tashqarida';
  if (key === 'uz') return lang === 'ru' ? 'Узбекистан, регион не определён' : 'O‘zbekiston, hudud aniqlanmagan';
  return lang === 'ru' ? 'Не определено' : 'Aniqlanmagan';
}
