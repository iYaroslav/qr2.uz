// Отдельная сборка админки (root.qr2.uz): src/web/admin.html → dist/_root, ассеты под /_root/assets.
// В бандл публичного сайта код админки не попадает; на qr2.uz пути /_root/* отдают 404 (src/server/app.ts).
//
// Разработка: npx vite -c vite.admin.config.ts (порт 5197) — открывать http://root.localhost:5197.
// wrangler dev переписывает Host на qr2.uz, поэтому прокси передаёт хост админки в x-qr2-host
// (воркер верит ему только при DEV_HOST_HEADER=1 и http — см. worker.ts).
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

const API = `http://127.0.0.1:${process.env.QR2_API_PORT || 8787}`;
const ADMIN_HOST = process.env.QR2_ADMIN_HOST || 'root.localhost';

/** Dev: любой путь, кроме ассетов и /api, отдаёт admin.html (SPA). */
function adminSpa(): Plugin {
  return {
    name: 'qr2-admin-spa',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url || '/';
        if (req.method === 'GET' && !url.startsWith('/_root/') && !url.startsWith('/api/') && !/\.\w+($|\?)/.test(url) && (req.headers.accept || '').includes('text/html')) req.url = '/_root/admin.html';
        next();
      });
    },
  };
}

export default defineConfig({
  root: 'src/web',
  base: '/_root/',
  publicDir: false,
  plugins: [react(), tailwindcss(), adminSpa()],
  build: { outDir: '../../dist/_root', emptyOutDir: true, assetsDir: 'assets', sourcemap: false, rollupOptions: { input: path.resolve(import.meta.dirname, 'src/web/admin.html') } },
  server: {
    port: 5197,
    proxy: { '/api': { target: API, changeOrigin: true, headers: { origin: API, 'x-qr2-host': ADMIN_HOST } } },
  },
});
