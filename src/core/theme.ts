import { useSyncExternalStore } from 'react';

export type Theme = 'day' | 'night';

/** Without a choice of your own, day runs from 07:00 to 19:00 on the device's clock. */
const HOURS = { from: 7, to: 19 };
const KEY = 'poster-theme';
const listeners = new Set<() => void>();
let current: Theme = 'day';

function byClock(): Theme {
  const hour = new Date().getHours();
  return hour >= HOURS.from && hour < HOURS.to ? 'day' : 'night';
}

export function applyTheme(): void {
  const saved = localStorage.getItem(KEY);
  const next: Theme = saved === 'day' || saved === 'night' ? saved : byClock();
  if (next === current && document.documentElement.dataset.theme) return;
  current = next;
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'day' ? '#6F4327' : '#33201A');
  listeners.forEach((listener) => listener());
}

/** Choosing what the clock would show anyway hands control back to the clock. */
export function toggleTheme(): void {
  const next: Theme = current === 'day' ? 'night' : 'day';
  if (next === byClock()) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, next);
  applyTheme();
}

export const useTheme = (): Theme => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  () => current,
);
