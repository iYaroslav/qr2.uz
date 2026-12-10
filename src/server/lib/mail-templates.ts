// Письмо со ссылкой входа: простое HTML + текст, по-русски или по-узбекски.
import type { MailMessage } from '../auth-providers';

const TXT = {
  ru: {
    login: { subject: 'Вход в QR2.uz', title: 'Вход в QR2.uz', lead: 'Нажмите кнопку, чтобы войти в кабинет QR2.uz.', button: 'Войти в QR2.uz' },
    link: { subject: 'Привязка почты к QR2.uz', title: 'Подтвердите почту', lead: 'Нажмите кнопку, чтобы входить в QR2.uz по ссылке на эту почту.', button: 'Подтвердить почту' },
    ttl: 'Ссылка действует 15 минут и сработает один раз.',
    ignore: 'Если вы не запрашивали письмо, просто удалите его — без перехода по ссылке ничего не произойдёт.',
    alt: 'Если кнопка не открывается, скопируйте адрес в браузер:',
  },
  uz: {
    login: { subject: 'QR2.uz’ga kirish', title: 'QR2.uz’ga kirish', lead: 'QR2.uz kabinetiga kirish uchun tugmani bosing.', button: 'QR2.uz’ga kirish' },
    link: { subject: 'Pochtani QR2.uz’ga ulash', title: 'Pochtani tasdiqlang', lead: 'Bu pochtaga yuborilgan havola orqali QR2.uz’ga kirish uchun tugmani bosing.', button: 'Pochtani tasdiqlash' },
    ttl: 'Havola 15 daqiqa amal qiladi va bir marta ishlaydi.',
    ignore: 'Agar xatni siz so‘ramagan bo‘lsangiz, uni o‘chirib tashlang — havolaga o‘tmasangiz, hech narsa bo‘lmaydi.',
    alt: 'Tugma ochilmasa, manzilni brauzerga nusxalang:',
  },
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function magicLinkEmail(to: string, url: string, lang: 'ru' | 'uz', purpose: 'login' | 'link'): MailMessage {
  const t = TXT[lang];
  const p = t[purpose];
  const text = `${p.title}\n\n${p.lead}\n\n${url}\n\n${t.ttl}\n${t.ignore}\n\n— QR2.uz`;
  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f4f5f7;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">
<tr><td style="padding:28px 28px 8px;font-size:22px;font-weight:700;letter-spacing:-0.02em">QR2<span style="color:#6b7280;font-weight:500">.uz</span></td></tr>
<tr><td style="padding:8px 28px 0"><h1 style="margin:0 0 8px;font-size:20px;line-height:1.3">${esc(p.title)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#374151">${esc(p.lead)}</p>
<a href="${esc(url)}" style="display:inline-block;background:#2357c9;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">${esc(p.button)}</a>
<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#6b7280">${esc(t.ttl)}<br>${esc(t.ignore)}</p>
<p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#9ca3af">${esc(t.alt)}<br><span style="word-break:break-all">${esc(url)}</span></p>
</td></tr>
<tr><td style="padding:24px 28px 28px;font-size:12px;color:#9ca3af">QR2.uz — ${lang === 'ru' ? 'короткие ссылки и QR-коды' : 'qisqa havolalar va QR-kodlar'}</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject: p.subject, html, text };
}
