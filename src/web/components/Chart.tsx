// Порт Chart.dc.html: линия / столбцы со стеком, сетка, подсказки по hover и Tab.
export interface Series { name: string; values: number[]; color?: string; dash?: boolean }

export function Chart({ kind = 'line', height = 240, labels, series, suffix = '', aria }: { kind?: 'line' | 'bar'; height?: number; labels: string[]; series: Series[]; suffix?: string; aria?: string }) {
  const n = Math.max(1, labels.length);
  const fmt = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + suf;
  const suf = suffix;
  const short = (v: number) => (v >= 1000 ? (Math.round(v / 100) / 10 + 'k').replace('.0k', 'k') : String(Math.round(v)) + suf);
  let max = 0;
  for (let i = 0; i < n; i++) {
    if (kind === 'bar') max = Math.max(max, series.reduce((s, se) => s + (se.values[i] || 0), 0));
    else for (const se of series) max = Math.max(max, se.values[i] || 0);
  }
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(max, 1))));
  let nice = Math.ceil((max / mag) * 1.1 / 0.5) * 0.5 * mag;
  if (max < 4) nice = 4;
  if (nice <= 0) nice = 1;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const X = (i: number) => ((i + 0.5) / n) * 100;
  const path = (se: Series) => se.values.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(2) + ' ' + (100 - (v / nice) * 100).toFixed(2)).join('');
  const step = Math.max(1, Math.ceil(n / 7));
  const label = aria ?? series.map((s) => s.name).join(', ') + (labels.length ? ', ' + labels[0] + '–' + labels[n - 1] : '');
  return (
    // overflow-x: clip — скрытые подсказки у краёв не расширяют страницу (сверху подсказка по-прежнему видна)
    <div className="chart" style={{ height, overflowX: 'clip' }} role="figure" aria-label={label}>
      <div className="plot">
        {ticks.map((f) => <div key={f} className="gl" style={{ top: 100 - f * 100 + '%' }}><span className="yl">{short(nice * f)}</span></div>)}
        {kind === 'line' && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[...series].reverse().map((se) => (
              <path key={se.name} d={path(se)} fill="none" stroke={se.color || 'var(--chart-1)'} strokeWidth={2} strokeDasharray={se.dash ? '5 4' : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            ))}
          </svg>
        )}
        {kind === 'bar' && (
          <div className="bars" aria-hidden="true">
            {labels.map((l, i) => {
              const tot = series.reduce((s, se) => s + (se.values[i] || 0), 0);
              return (
                <div key={l + i} className="bar" style={{ height: (tot / nice) * 100 + '%' }}>
                  {series.map((se, k) => <span key={se.name} style={{ display: 'block', height: ((se.values[i] || 0) / Math.max(tot, 1)) * 100 + '%', background: se.color || 'var(--chart-1)', borderTop: k ? '1px solid var(--card)' : undefined }} />)}
                </div>
              );
            })}
          </div>
        )}
        {labels.map((l, i) => (i % step === 0 ? <span key={'x' + i} className="xl" style={{ left: X(i) + '%' }}>{l}</span> : null))}
        <div className="hits">
          {labels.map((l, i) => (
            <div key={'h' + i} className="hit" tabIndex={0} aria-label={l + ': ' + series.map((se) => se.name + ' ' + fmt(se.values[i] || 0)).join(', ')}>
              <span className="guide" />
              <div className="tt" style={i < n / 3 ? { left: 0, transform: 'translate(0, -4px)' } : i >= (2 * n) / 3 ? { left: 'auto', right: 0, transform: 'translate(0, -4px)' } : undefined}>
                <div className="fw6" style={{ marginBottom: 4 }}>{l}</div>
                {series.map((se) => (
                  <div key={se.name} className="row g2 between" style={{ gap: 16 }}>
                    <span className="row g2"><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: se.color || 'var(--chart-1)' }} />{se.name}</span>
                    <span className="fw5 tnum">{fmt(se.values[i] || 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
