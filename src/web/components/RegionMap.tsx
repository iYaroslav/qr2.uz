// Порт RegionMap.dc.html: плиточная схема 14 регионов, 5 ступеней оттенка акцента.
import { usePrefs } from '../lib/prefs';
import { UZ_REGIONS } from '../../shared/regions';

const POS: Record<string, [number, number, number, number]> = {
  kk: [1, 1, 2, 2], xo: [2, 3, 1, 1], na: [3, 1, 1, 2], bu: [3, 3, 1, 1], ji: [4, 2, 1, 1], sa: [4, 3, 1, 1], qa: [4, 4, 1, 1],
  su: [5, 4, 1, 1], si: [5, 2, 1, 1], to: [6, 1, 1, 1], tc: [6, 2, 1, 1], nm: [7, 1, 1, 1], fe: [7, 2, 1, 1], an: [8, 2, 1, 1],
};
const MIX = [12, 24, 36, 50, 90];
const bucket = (v: number) => (v >= 20 ? 4 : v >= 8 ? 3 : v >= 4 ? 2 : v >= 2 ? 1 : 0);
const fmt = (v: number) => (v >= 10 || v === 0 ? Math.round(v) : Math.round(v * 10) / 10).toString().replace('.', ',') + '%';

/** values: доля переходов по ключу региона, в процентах от всех переходов из Узбекистана. */
export function RegionMap({ values }: { values: Record<string, number> }) {
  const { lang } = usePrefs();
  const ru = lang === 'ru';
  return (
    <div className="col g3">
      <div className="tilemap" role="list" aria-label={ru ? 'Доля переходов по регионам Узбекистана' : 'O‘zbekiston hududlari bo‘yicha o‘tishlar ulushi'}>
        {UZ_REGIONS.map((r) => {
          const v = values[r.key] || 0, b = bucket(v), p = POS[r.key];
          const full = ru ? r.ruFull : r.uzFull;
          return (
            <div key={r.key} className="tile" role="listitem" tabIndex={0} title={full + ' — ' + fmt(v)} aria-label={full + ': ' + fmt(v)}
              style={{ gridColumn: `${p[0]} / span ${p[2]}`, gridRow: `${p[1]} / span ${p[3]}`, background: `color-mix(in srgb, var(--accent) ${MIX[b]}%, var(--card))`, color: b === 4 ? 'var(--accent-foreground)' : 'var(--foreground)' }}>
              <span className="n">{ru ? r.ru : r.uz}</span><span className="tnum fw6">{fmt(v)}</span>
            </div>
          );
        })}
      </div>
      <div className="row g3 wrap t12 muted">
        <span>{ru ? 'Доля переходов:' : 'O‘tishlar ulushi:'}</span>
        {['< 2%', '2–4%', '4–8%', '8–20%', '≥ 20%'].map((l, i) => (
          <span key={l} className="row g1"><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, border: '1px solid var(--border)', background: `color-mix(in srgb, var(--accent) ${MIX[i]}%, var(--card))` }} />{l}</span>
        ))}
      </div>
    </div>
  );
}
