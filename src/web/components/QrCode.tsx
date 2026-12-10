// Порт QrCode.dc.html, но с настоящей матрицей QR.
import { useMemo, type ReactNode } from 'react';
import { qrGeom, type QrOpts } from '../lib/qr';

export function QrCode({ text, size = 240, o, aria, logoNode, quiet, logoFrac }: { text: string; size?: number; o: QrOpts; aria?: string; /** Свой логотип в центре вместо «qr2» (нужен o.logo: ECC H, модули очищены). */ logoNode?: ReactNode; /** Тихая зона в модулях (по умолчанию 2). */ quiet?: number; /** Доля стороны QR под логотип (по умолчанию 0.22; для ECC H до ~0.3). */ logoFrac?: number }) {
  const g = useMemo(() => qrGeom(text, o, quiet, logoFrac), [text, o.style, o.eyes, o.logo, quiet, logoFrac]);
  const eye = o.eye || o.fg;
  const lp = Math.round((size * g.logoBox) / g.total);
  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'stretch', fontFamily: 'var(--font-sans)', ...(o.frame ? { padding: Math.round(size / 24), paddingBottom: 0, background: o.fg, borderRadius: 8, overflow: 'hidden' } : {}) }}>
      <div style={{ position: 'relative', width: size, height: size, background: o.bg, ...(o.frame ? { borderRadius: 4, overflow: 'hidden' } : {}) }}>
        <svg viewBox={`0 0 ${g.total} ${g.total}`} width={size} height={size} role="img" aria-label={aria ?? 'QR: ' + text} shapeRendering={o.style === 'square' && o.eyes === 'square' ? 'crispEdges' : 'geometricPrecision'} style={{ display: 'block' }}>
          <rect x={0} y={0} width={g.total} height={g.total} fill={o.bg} />
          <path d={g.data} fill={o.fg} />
          <path d={g.eyesOuter} fill={eye} fillRule="evenodd" />
          <path d={g.eyesInner} fill={eye} />
        </svg>
        {o.logo && (
          <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: lp, height: lp, transform: 'translate(-50%, -50%)', display: 'grid', placeItems: 'center', background: o.bg }}>
            {logoNode ? <span style={{ display: 'grid', placeItems: 'center', width: '92%', height: '92%', borderRadius: '22%', overflow: 'hidden' }}>{logoNode}</span> : <span style={{ display: 'grid', placeItems: 'center', width: '86%', height: '86%', borderRadius: 4, background: o.fg, color: o.bg, fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: Math.max(8, Math.round(lp * 0.3)) }}>qr2</span>}
          </div>
        )}
      </div>
      {o.frame && <div style={{ color: o.bg, textAlign: 'center', fontWeight: 600, letterSpacing: '.04em', fontSize: Math.max(12, Math.round(size / 14)), lineHeight: 1, padding: Math.round(size / 20) + 'px 0' }}>{o.caption}</div>}
    </div>
  );
}
