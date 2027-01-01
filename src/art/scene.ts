import { HEART, sittingCat, sleepingCat, yarn } from './cat.ts';
import {
  C, HEARTH, armchair, bookshelf, candle, fireplace, firewood, flames, garland, hangingPlant, lantern, logs, mug, planks,
  potted, rug, sign, windowFrame, windowView,
} from './props.ts';
import { Px, type Colour, rgb } from './px.ts';

export interface Light { x: number; y: number; radius: number; strength: number; colour: Colour }

/** Lights a drawing in clear steps, with a fine checker between them, so it still looks like pixel art. */
export function light(p: Px, ambient: readonly [number, number, number], lights: readonly Light[]): void {
  const sources = lights.map((l) => ({ ...l, tone: rgb(l.colour).map((c) => c / 255) }));
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const i = (y * p.width + x) * 4;
      if (!p.data[i + 3]) continue;
      let [r, g, b] = ambient;
      for (const l of sources) {
        const distance = Math.hypot(x - l.x, (y - l.y) * 1.15) / l.radius;
        if (distance >= 1) continue;
        const level = Math.floor((1 - distance) ** 1.4 * l.strength * 9 + ((x + y) % 2) * 0.5) / 9;
        r += level * l.tone[0]!; g += level * l.tone[1]!; b += level * l.tone[2]!;
      }
      p.data[i] = p.data[i]! * Math.min(r, 1.35);
      p.data[i + 1] = p.data[i + 1]! * Math.min(g, 1.35);
      p.data[i + 2] = p.data[i + 2]! * Math.min(b, 1.35);
    }
  }
}

export const NIGHT = [0.4, 0.36, 0.46] as const;
export const DAY = [0.94, 0.92, 0.88] as const;
export const ROOM_HEIGHT = 158;
const FLOOR = 118;
const GLASS = { width: 40, height: 46 };

export type CatMood = 'asleep' | 'awake' | 'happy';
export interface Room {
  width: number;
  /** Where the sleeping cat can be tapped. */
  cat: { x: number; y: number; width: number; height: number };
  /** And the one that sits. */
  watcher: { x: number; y: number; width: number; height: number };
  /** `watching` is the mood of the cat that sits. */
  frame: (tick: number, mood: CatMood, watching: CatMood) => Px;
}

/** The cabin, built around its middle so it fits any width. Wider screens get more furniture. */
export function room(width: number, night: boolean): Room {
  const mid = Math.floor(width / 2);
  const wide = width >= 300;
  const windowX = wide ? mid - 138 : Math.max(-4, mid - 99);
  const hearthX = wide ? mid + 58 : Math.min(width - HEARTH.width + 4, mid + 24);
  const windowY = 30;
  const glassX = windowX + 15;
  const glassY = windowY + 7;
  const catX = wide ? mid - 24 : mid - 32;
  const catY = FLOOR + 1;
  const watcherX = wide ? windowX + 20 : windowX + 8;
  const fireX = hearthX + HEARTH.opening.x;

  const base = new Px(width, ROOM_HEIGHT);
  logs(base, 0, FLOOR);
  base.rect(0, 0, width, 5, C.oakLo).rect(0, 5, width, 1, C.oakLine).rect(0, 4, width, 1, C.oak);
  planks(base, FLOOR, ROOM_HEIGHT - FLOOR, 10);
  base.rect(0, FLOOR - 4, width, 4, C.oakLo).rect(0, FLOOR - 4, width, 1, C.oak).rect(0, FLOOR, width, 1, C.plankLine);
  base.draw(fireplace(FLOOR + 4), hearthX, 0);
  base.draw(rug(wide ? 120 : 96), mid - (wide ? 66 : 58), FLOOR + 15);
  if (wide) {
    base.draw(bookshelf(), windowX - 66, FLOOR - 82).draw(potted('trail'), windowX - 64, FLOOR - 103).draw(potted('cactus'), windowX - 36, FLOOR - 101);
    base.draw(armchair(), windowX + 64, FLOOR - 36);
    base.draw(potted('tall'), hearthX - 42, FLOOR - 46);
    base.draw(firewood(), hearthX + 84, FLOOR - 16);
    if (width > 380) base.draw(hangingPlant(), hearthX + 92, 5).draw(potted('tall'), windowX - 108, FLOOR - 44);
    if (width > 460) base.draw(armchair(), hearthX + 134, FLOOR - 36).draw(potted('bush'), windowX - 142, FLOOR - 18);
  }
  const mantel = FLOOR + 4 - 74 + 6;
  base.draw(potted('cactus'), hearthX + 5, mantel - 19);
  base.draw(windowFrame(GLASS.width, GLASS.height), windowX, windowY);
  const sill = glassY + GLASS.height + 5;
  base.draw(potted('tulip'), glassX - 2, sill - 23).draw(potted('bush'), glassX + 22, sill - 22);
  if (wide) base.draw(hangingPlant(6), mid - 62, 5);
  const title = sign(wide ? 12 : 9);
  const titleX = wide ? mid - 33 : mid - 40;

  // Three steps of firelight, prepared once, so each tick only has to copy one.
  const glow = [0, 1, 2].map((step) => {
    const lit = new Px(width, ROOM_HEIGHT);
    lit.data.set(base.data);
    const strings = garland(new Px(width, 30), 7, 0);
    light(lit, night ? NIGHT : DAY, [
      { x: fireX + 18, y: FLOOR - 12, radius: (night ? 104 : 74) + step * 4, strength: night ? 0.95 + step * 0.05 : 0.3 + step * 0.03, colour: '#FFB35C' },
      { x: hearthX + 62, y: mantel - 8, radius: 24, strength: night ? 0.4 : 0.1, colour: '#FFD27A' },
      ...(wide ? [{ x: hearthX + 92, y: FLOOR - 26, radius: 40, strength: night ? 0.5 : 0.1, colour: '#FFC46A' }] : []),
      { x: glassX + 20, y: glassY + 24, radius: 62, strength: night ? 0.16 : 0.3, colour: night ? '#9C8CD8' : '#FFF6DC' },
      ...strings.filter((_, i) => i % 2 === 0).map(({ x, y }) => ({ x, y, radius: 19, strength: night ? 0.42 : 0.14, colour: '#FFD27A' })),
    ]);
    return lit;
  });
  const signLit = new Px(title.width, title.height);
  signLit.data.set(title.data);
  light(signLit, night ? [0.96, 0.88, 0.78] : [1, 1, 1], []);

  return {
    width,
    cat: { x: catX, y: catY, width: 46, height: 30 },
    watcher: { x: watcherX, y: FLOOR - 14, width: 38, height: 40 },
    frame(tick, mood, watching) {
      const p = new Px(width, ROOM_HEIGHT);
      p.data.set(glow[[0, 1, 2, 1, 0, 2, 1, 1][tick % 8]!]!.data);
      // Only the glass shows the view: the frame, curtains and plants in front stay as they are.
      const view = windowView(GLASS.width, GLASS.height, night, tick);
      for (let y = 0; y < GLASS.height; y++) {
        for (let x = 0; x < GLASS.width; x++) {
          if (glass[y * GLASS.width + x]) p.data.set(view.data.subarray((y * GLASS.width + x) * 4, (y * GLASS.width + x) * 4 + 4), ((glassY + y) * width + glassX + x) * 4);
        }
      }
      p.draw(flames(28, 24, tick), fireX + 4, FLOOR - 26);
      p.draw(candle(tick), hearthX + 58, mantel - 13).draw(mug(tick), hearthX + 32, mantel - 12);
      if (wide) p.draw(lantern(tick), hearthX + 96, FLOOR - 37);
      garland(p, 7, tick);
      p.draw(signLit, titleX, 6);
      // The second cat keeps watch under the window.
      const blink = tick % 34 === 0;
      const watcher = sittingCat(([0, 1, 2, 1] as const)[Math.floor(tick / 5) % 4]!, watching === 'happy' ? 'happy' : blink ? 'blink' : 'open');
      p.draw(watcher, watcherX, FLOOR - 14);
      if (watching === 'happy') p.grid(watcherX + 32, FLOOR - 16 - (tick % 2), HEART, { '#': '#E8655A' });
      p.draw(yarn(0), wide ? mid + 44 : mid + 31, FLOOR + 22);
      p.draw(sleepingCat(Math.floor(tick / 8) % 2 ? 1 : 0, mood !== 'asleep'), catX, catY);
      if (mood === 'asleep') {
        const rise = Math.floor(tick / 3) % 6;
        p.grid(catX + 14 + (rise % 2), catY - 2 - rise, ['####', '..#.', '.#..', '####'], { '#': '#FFF4DC' });
      } else {
        p.grid(catX + 8, catY - 8 - (tick % 2), HEART, { '#': '#E8655A' });
      }
      return p;
    },
  };

}

const glass = ((): boolean[] => {
  const probe = new Px(GLASS.width + 60, GLASS.height + 60);
  probe.draw(windowFrame(GLASS.width, GLASS.height), 0, 0);
  const sill = 7 + GLASS.height + 5;
  probe.draw(potted('tulip'), 15 - 2, sill - 23).draw(potted('bush'), 15 + 22, sill - 22);
  return Array.from({ length: GLASS.width * GLASS.height }, (_, i) => !probe.filled(15 + (i % GLASS.width), 7 + Math.floor(i / GLASS.width)));
})();
