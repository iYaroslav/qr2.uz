// После выкладки старые чанки удаляются: открытая вкладка падает на динамическом импорте
// («Failed to fetch dynamically imported module»). Перезагружаем страницу один раз — она
// подтянет свежую сборку. Защита от цикла: не чаще раза в 30 секунд.
const KEY = 'qr2_chunk_reload';

export function reloadOnStaleChunks(): void {
  window.addEventListener('vite:preloadError', (e) => {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 30_000) return;
    e.preventDefault();
    sessionStorage.setItem(KEY, String(Date.now()));
    location.reload();
  });
}
