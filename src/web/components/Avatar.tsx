import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

/** Круглая аватарка: фото (наш адрес /api/avatar/…); нет фото или не загрузилось — запасной вариант (инициалы). */
export function Avatar({ src, className = '', style, children }: { src?: string | null; className?: string; style?: CSSProperties; children: ReactNode }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return (
    <span className={'avatar ' + className} style={style}>
      {src && !bad ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} /> : children}
    </span>
  );
}
