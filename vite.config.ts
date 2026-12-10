import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'src/web',
  publicDir: 'public',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../../dist', emptyOutDir: true, assetsDir: 'assets', sourcemap: false },
  server: { port: 5178, proxy: { '/api': 'http://127.0.0.1:8787' } },
});
