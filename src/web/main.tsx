import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './styles/globals.css';
import './styles/qr2.css';
import './styles/app.css';
import { App } from './App';
import { reloadOnStaleChunks } from './lib/stale-chunks';

reloadOnStaleChunks();

// Картинки не перетаскиваются нигде (в т.ч. вставленные не через <Img>).
document.addEventListener('dragstart', (e) => {
  if (e.target instanceof HTMLImageElement) e.preventDefault();
});

const el = document.getElementById('root');
if (!el) throw new Error('#root missing');
createRoot(el).render(<StrictMode><App /></StrictMode>);
