import { LAMB, type Sheep, bowl } from './sheep.ts';
import {
  C, HEARTH, armchair, bookshelf, candle, fireplace, firewood, flames, garland, hangingPlant, lantern, logs, mug, planks,
  potted, rug, sign, windowFrame, windowView,
} from './props.ts';
import { Px, type Colour, rgb } from './px.ts';

export interface Light { x: number; y: number; radius: number; strength: number; colour: Colour }

/** Lights a drawing in clear steps, with a fine checker between them, so it still looks like pixel art. */
export function light(p: Px, ambient: readonly [number, number, number], lights: readonly Light[], grain = 0.5): void {
  const sources = lights.map((l) => ({ ...l, tone: rgb(l.colour).map((c) => c / 255) }));
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const i = (y * p.width + x) * 4;
      if (!p.data[i + 3]) continue;
      let [r, g, b] = ambient;
      for (const l of sources) {
        const distance = Math.hypot(x - l.x, (y - l.y) * 1.15) / l.radius;
        if (distance >= 1) continue;
        const level = Math.floor((1 - distance) ** 1.4 * l.strength * 9 + ((x + y) % 2) * grain) / 9;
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

export interface Room {
  width: number;
  /** Where the sheep can be tapped. */
  sheep: { x: number; y: number; width: number; height: number };
  frame: (tick: number, sheep: Sheep) => Px;
}

/** Darkens the floor under something. */
function shadow(p: Px, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 >= 1 || !p.filled(x, y)) continue;
      for (let c = 0; c < 3; c++) p.data[(y * p.width + x) * 4 + c]! *= 0.72;
    }
  }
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
  // The sheep eats on the rug, with the bowl between it and the fire.
  const sheepX = wide ? mid - 46 : Math.max(0, mid - 76);
  const sheepY = FLOOR - 33;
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
  for (const [x, y, w, slope] of [[56, 27, 5, 1], [46, 30, 4, -1], [78, 24, 5, 0], [70, 30, 6, 1], [38, 28, 4, 0], [84, 29, 4, -1]] as const) base.line(sheepX + x, FLOOR + y, sheepX + x + w, FLOOR + y + slope, w > 4 ? '#D9B36A' : '#B98F4A');
  const mantel = FLOOR + 4 - 74 + 6;
  base.draw(potted('cactus'), hearthX + 5, mantel - 19);
  base.draw(windowFrame(GLASS.width, GLASS.height), windowX, windowY);
  const sill = glassY + GLASS.height + 5;
  base.draw(potted('tulip'), glassX - 2, sill - 23).draw(potted('bush'), glassX + 22, sill - 22);
  if (wide) base.draw(hangingPlant(6), mid - 72, 5);
  const title = sign(wide ? 12 : 4);
  const titleX = wide ? mid - 42 : mid - 58;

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

  // The sheep stands in the same light as the room, only a little brighter, so it stays the star.
  // The sheep and its bowl get one even tone. Rings of firelight would cut through the white wool.
  const lit = (sprite: Px): Px => {
    light(sprite, night ? [0.93, 0.87, 0.83] : [0.99, 0.98, 0.96], [], 0);
    return sprite;
  };

  return {
    width,
    sheep: { x: sheepX, y: sheepY, ...LAMB },
    frame(tick, sheep) {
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
      const hop = sheep.height;
      const bowlX = sheepX + 48;
      const bowlY = sheepY + 46;
      shadow(p, sheepX + 27, sheepY + 58, 25 - hop, 2.6);
      shadow(p, bowlX + 14, bowlY + 13, 13, 2.4);
      p.draw(lit(bowl('back')), bowlX, bowlY);
      p.draw(lit(sheep.standing()), sheepX, sheepY - hop);
      p.draw(lit(bowl('front')), bowlX, bowlY);
      sheep.hearts(p, sheepX + 18, sheepY + 5);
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
