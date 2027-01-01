import type { Theme } from '../core/theme';
import { C, logs, planks } from './props';
import { Px, seeded } from './px';
import { DAY, NIGHT, light } from './scene';

export function toCanvas(p: Px, canvas = document.createElement('canvas')): HTMLCanvasElement {
  canvas.width = p.width;
  canvas.height = p.height;
  canvas.getContext('2d')!.putImageData(new ImageData(p.data, p.width, p.height), 0, 0);
  return canvas;
}

/** Wood for the walls, bars and shelves, drawn once per theme and handed to the stylesheet. */
export function applyTextures(theme: Theme): void {
  const night = theme === 'night';
  const ambient = night ? NIGHT : DAY;
  const wall = new Px(220, 130);
  logs(wall, 0, 130, 17);
  light(wall, [ambient[0] * (night ? 1 : 0.84), ambient[1] * (night ? 0.98 : 0.8), ambient[2] * (night ? 0.9 : 0.78)], []);
  const bar = new Px(200, 42);
  planks(bar, 0, 42, 14, 8);
  light(bar, night ? [0.62, 0.55, 0.56] : [0.86, 0.82, 0.8], []);
  const shelf = new Px(160, 10);
  shelf.rect(0, 0, 160, 3, C.oakHi).rect(0, 3, 160, 5, C.oak).rect(0, 8, 160, 1, C.oakLine).rect(0, 9, 160, 1, C.logLine);
  const random = seeded(4);
  for (let i = 0; i < 26; i++) shelf.rect(Math.floor(random() * 160), 1 + Math.floor(random() * 6), 4 + Math.floor(random() * 10), 1, random() > 0.5 ? C.oakLo : C.oakHi);
  light(shelf, night ? [0.8, 0.7, 0.62] : [1, 1, 1], []);
  for (const [name, p] of [['wall', wall], ['bar', bar], ['shelf', shelf]] as const) {
    document.documentElement.style.setProperty(`--${name}`, `url(${toCanvas(p).toDataURL()})`);
  }
}
