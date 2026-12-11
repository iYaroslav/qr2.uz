// Точка входа админки (root.qr2.uz) — отдельная сборка Vite (vite.admin.config.ts → dist/_root),
// в бандл публичного сайта не попадает.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '../styles/globals.css';
import '../styles/qr2.css';
import '../styles/app.css';
import '../styles/pages-admin.css';
import { AdminApp } from './AdminApp';
import { reloadOnStaleChunks } from '../lib/stale-chunks';

reloadOnStaleChunks();

const el = document.getElementById('root');
if (!el) throw new Error('#root missing');
createRoot(el).render(<StrictMode><AdminApp /></StrictMode>);
