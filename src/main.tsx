import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { start } from './core/store';
import { App } from './ui/App';
import './ui/style.css';

/** Day runs from 07:00 to 19:00 on the device's clock. */
const DAY = { from: 7, to: 19 };
function applyTheme(): void {
  const hour = new Date().getHours();
  const theme = hour >= DAY.from && hour < DAY.to ? 'day' : 'night';
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#FBF3E4' : '#21140F');
}
applyTheme();
setInterval(applyTheme, 60_000);
document.addEventListener('visibilitychange', applyTheme);

void start();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
