import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { start } from './core/store';
import { applyTheme } from './core/theme';
import { App } from './ui/App';
import './ui/style.css';

applyTheme();
setInterval(applyTheme, 60_000);
document.addEventListener('visibilitychange', applyTheme);

void start();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
