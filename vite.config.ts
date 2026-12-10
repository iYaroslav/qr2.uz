import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API = `http://127.0.0.1:${process.env.QR2_API_PORT || 8787}`;

export default defineConfig({
  root: 'src/web',
  publicDir: 'public',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../../dist', emptyOutDir: true, assetsDir: 'assets', sourcemap: false },
  // QR2_API_PORT — порт wrangler dev, если не 8787 (напр. параллельный стенд: vite --port 5194, wrangler dev --port 8794).
  // Origin подменяем на адрес API: иначе проверка Origin в API (src/server/app.ts) отклоняет POST из dev-сервера.
  server: { port: 5178, proxy: { '/api': { target: API, changeOrigin: true, headers: { origin: API } } } },
});
