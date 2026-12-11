// Резервные коды 2FA — общее для админа и пользователей: формат xxxx-xxxx, нормализация ввода.
const BACKUP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const BACKUP_CODES = 10;

export function newBackupCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(8));
  let s = '';
  for (const x of b) s += BACKUP_ALPHABET[x % BACKUP_ALPHABET.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}

export const normBackup = (code: string): string => code.toLowerCase().replace(/[^a-z0-9]/g, '');
