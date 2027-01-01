import { Px, layered, seeded } from './px.ts';

/** One palette for everything that isn't a sheep. Night is made by lighting, not by other colours. */
export const C = {
  log: '#8F5A34', logHi: '#A96F43', logLo: '#744526', logLine: '#4A2A17',
  plank: '#7A4A2C', plankHi: '#8E5A37', plankLo: '#643A21', plankLine: '#3E2213',
  oak: '#B67C48', oakHi: '#D09A62', oakLo: '#8F5C32', oakLine: '#56331B',
  stone: '#8D8078', stoneHi: '#A89B90', stoneLo: '#6E625C', stoneLine: '#4B413D', soot: '#241814',
  leaf: '#5E7B4A', leafHi: '#86A665', leafLo: '#43603A', leafLine: '#2C4028',
  clay: '#B9623C', clayHi: '#D58258', clayLo: '#914526',
  red: '#A83A30', redHi: '#C8564A', redLo: '#7E2822', cream: '#F4E4C6', creamLo: '#D9C29C',
  fire: '#FFD27A', ember: '#E2572B', flame: '#F29A38', core: '#FFF4CC', wire: '#3A2618',
  blue: '#5B7F96', blueLo: '#3E5F78', plum: '#5B3F63',
};

/** Round logs, one above the other. Repeats cleanly after 13 rows. */
export function logs(p: Px, y0: number, height: number, seed = 7): void {
  const random = seeded(seed);
  for (let y = y0; y < y0 + height; y += 13) {
    p.rect(0, y, p.width, 13, C.log).rect(0, y, p.width, 1, C.logLine).rect(0, y + 1, p.width, 2, C.logHi)
      .rect(0, y + 10, p.width, 2, C.logLo).rect(0, y + 12, p.width, 1, C.logLine);
    for (let i = 0; i < p.width / 9; i++) {
      p.rect(Math.floor(random() * p.width), y + 3 + Math.floor(random() * 7), 4 + Math.floor(random() * 9), 1, random() > 0.5 ? C.logLo : C.logHi);
    }
    if (random() > 0.4) {
      const x = Math.floor(random() * p.width);
      p.ellipse(x, y + 6, 3, 2.2, C.logLo).ellipse(x, y + 6, 1.4, 1.1, C.logLine);
    }
  }
}

/** Floorboards, or the planks that the editor's bars are made of. */
export function planks(p: Px, y0: number, height: number, row = 9, seed = 3): void {
  const random = seeded(seed);
  for (let y = y0; y < y0 + height; y += row) {
    p.rect(0, y, p.width, row, C.plank).rect(0, y, p.width, 1, C.plankHi).rect(0, y + row - 1, p.width, 1, C.plankLine);
    for (let i = 0; i < p.width / 12; i++) {
      p.rect(Math.floor(random() * p.width), y + 2 + Math.floor(random() * (row - 4)), 5 + Math.floor(random() * 12), 1, random() > 0.45 ? C.plankLo : C.plankHi);
    }
    for (let x = Math.floor(random() * 40); x < p.width; x += 46 + Math.floor(random() * 30)) {
      p.rect(x, y, 1, row, C.plankLine).set(x + 2, y + 2, C.plankLine).set(x - 2, y + 2, C.plankLine);
    }
  }
}

export function potted(kind: 'bush' | 'cactus' | 'tulip' | 'trail' | 'tall'): Px {
  const [w, h] = { bush: [22, 24], cactus: [14, 20], tulip: [16, 25], trail: [20, 22], tall: [34, 52] }[kind] as [number, number];
  const m = Math.floor(w / 2);
  const pot = (width: number, height: number) => (p: Px) => {
    const top = h - 1 - height;
    p.rect(m - width / 2, top, width, 3, C.clayHi);
    for (let i = 3; i < height; i++) {
      const inset = Math.floor(i / 4);
      p.rect(m - width / 2 + 1 + inset, top + i, width - 2 - inset * 2, 1, C.clay).rect(m + width / 2 - 3 - inset, top + i, 2, 1, C.clayLo);
    }
  };
  const leaf = (x: number, y: number, rx: number, ry: number) => (p: Px) => {
    p.ellipse(x, y, rx, ry, C.leaf).ellipse(x - 0.5, y - ry * 0.35, rx * 0.6, ry * 0.45, C.leafHi);
  };
  if (kind === 'cactus') {
    return layered(w, h, C.leafLine, [
      (p) => p.ellipse(7, 8, 3.6, 6.6, C.leaf).rect(5, 4, 1, 9, C.leafHi).rect(8, 5, 1, 8, C.leafLo).rect(2, 7, 2, 4, C.leaf).rect(2, 10, 4, 2, C.leaf).rect(11, 5, 2, 4, C.leaf).rect(9, 8, 4, 2, C.leaf),
      (p) => p.rect(6, 1, 3, 2, '#F2A6A0'), pot(10, 7),
    ]);
  }
  if (kind === 'tulip') {
    return layered(w, h, C.leafLine, [
      (p) => p.line(8, 17, 4, 8, C.leaf).line(8, 17, 8, 6, C.leaf).line(8, 17, 12, 9, C.leaf).ellipse(5, 14, 1.5, 3, C.leafHi).ellipse(11, 14, 1.5, 3, C.leaf),
      (p) => p.rect(2, 4, 4, 4, C.redHi).set(3, 3, C.redHi).set(5, 3, C.redHi).rect(5, 5, 1, 3, C.red),
      (p) => p.rect(11, 5, 4, 4, C.fire).set(11, 4, C.fire).set(14, 4, C.fire).rect(14, 6, 1, 3, C.flame),
      (p) => p.rect(6, 2, 4, 4, '#F2A6A0').set(7, 1, '#F2A6A0').set(9, 1, '#F2A6A0').rect(9, 3, 1, 3, '#D98580'), pot(10, 7),
    ]);
  }
  if (kind === 'trail') {
    return layered(w, h, C.leafLine, [
      pot(10, 8), leaf(6, 11, 3.5, 2.6), leaf(14, 11, 3.5, 2.6), leaf(10, 9, 4, 3), leaf(3, 14, 2.4, 2), leaf(17, 15, 2.4, 2), leaf(2, 18, 1.8, 1.8), leaf(17, 19, 1.8, 1.8),
    ]);
  }
  if (kind === 'tall') {
    return layered(w, h, C.leafLine, [
      (p) => p.line(17, 38, 9, 16, C.leafLo).line(17, 38, 25, 14, C.leafLo).line(17, 38, 17, 8, C.leafLo),
      leaf(6, 22, 5, 3.4), leaf(28, 21, 5, 3.4), leaf(8, 13, 6, 4), leaf(26, 11, 6, 4), leaf(17, 6, 5, 5), leaf(11, 29, 5, 3.2), leaf(24, 29, 5, 3.2), leaf(17, 18, 5, 4), pot(18, 15),
    ]);
  }
  return layered(w, h, C.leafLine, [
    leaf(5, 9, 4, 3.4), leaf(17, 9, 4, 3.4), leaf(8, 4, 3.6, 3.4), leaf(14, 4, 3.6, 3.4), leaf(11, 8, 4.4, 4), leaf(6, 13, 3.6, 2.6), leaf(16, 13, 3.6, 2.6), pot(13, 9),
  ]);
}

/** A plant in a hanging basket, with vines that fall past it. */
export function hangingPlant(rope = 12): Px {
  const y = rope;
  return layered(26, rope + 34, C.leafLine, [
    (p) => p.line(13, 0, 6, y + 3, C.creamLo).line(13, 0, 20, y + 3, C.creamLo),
    (p) => p.ellipse(13, y + 7, 7.5, 5.5, C.oak).rect(5, y + 2, 17, 2, C.oakHi).rect(8, y + 9, 10, 1, C.oakLo),
    ...([[4, 1], [9, -1], [14, -2], [19, 0], [22, 2], [3, 7], [22, 9], [4, 13], [21, 15], [3, 19], [22, 21], [5, 25], [9, 9], [17, 10], [10, 15], [16, 17]] as const).map(([x, dy], i) => (p: Px) => {
      p.ellipse(x, y + dy + 1, 2.6 - (i > 7 ? 0.5 : 0), 2, i % 3 ? C.leaf : C.leafHi).set(x - 1, y + dy, C.leafHi);
    }),
  ]);
}

const LETTERS: Record<string, string[]> = {
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  S: ['.###.', '#...#', '#....', '.###.', '....#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  r: ['....', '....', '#.##', '##..', '#...', '#...', '#...'],
};

export const SIGN = { width: 84, height: 25 };

/** The app's name on a wooden board, hanging on two ropes. The letters are the pixel font at double size. */
export function sign(rope = 8): Px {
  const { width, height } = SIGN;
  const p = new Px(width, rope + height);
  p.rect(12, 0, 1, rope + 2, C.creamLo).rect(width - 13, 0, 1, rope + 2, C.creamLo);
  p.rect(1, rope, width - 2, height, C.oakLine).rect(0, rope + 1, width, height - 2, C.oakLine).rect(1, rope + 1, width - 2, height - 2, C.oak)
    .rect(1, rope + 1, width - 2, 1, C.oakHi).rect(1, rope + height - 3, width - 2, 2, C.oakLo);
  const random = seeded(5);
  for (let i = 0; i < 14; i++) p.rect(3 + Math.floor(random() * (width - 16)), rope + 3 + Math.floor(random() * (height - 7)), 4 + Math.floor(random() * 7), 1, i % 2 ? C.oakLo : C.oakHi);
  for (const [shift, colour] of [[1, C.oakLine], [0, '#FFF4DC']] as const) {
    [...'POSTer'].forEach((letter, i) => LETTERS[letter]!.forEach((row, y) => [...row].forEach((dot, x) => {
      if (dot === '#') p.rect(8 + (i * 6 + x) * 2 + shift, rope + 5 + y * 2 + shift, 2, 2, colour);
    })));
  }
  for (const [x, y] of [[3, 3], [width - 4, 3], [3, height - 5], [width - 4, height - 5]] as const) p.set(x, rope + y, C.oakLine);
  return p;
}

/** The view through the window. `scroll` moves the rain. */
export function windowView(width: number, height: number, night: boolean, tick: number): Px {
  const p = new Px(width, height);
  const sky = night ? ['#2B2444', '#3A2C54', '#5B3F63', '#8A5468', '#B8705F'] : ['#8FB0BE', '#A3C0C8', '#B9CFCF', '#CFDCD2', '#E4E4CF'];
  sky.forEach((colour, i) => {
    const y = Math.floor(i * height / 5);
    p.rect(0, y, width, Math.ceil(height / 5) + 1, colour);
    for (let x = i % 2; i && x < width; x += 2) p.set(x, y - 1, colour);
  });
  if (night) {
    p.ellipse(width - 11, 9, 4.5, 4.5, '#FBE8BE').ellipse(width - 9, 8, 3.5, 3.5, sky[0]!);
    for (const [x, y] of [[5, 5], [14, 9], [23, 4], [30, 12], [8, 15]] as const) p.set(x, y, '#F4E4C6');
  }
  const far = night ? '#4A3A5A' : '#8CA79A';
  const near = night ? '#2A2A3C' : '#5F8268';
  for (let x = 0; x < width; x++) {
    const hill = Math.round(height * 0.66 + Math.sin(x / 9) * 3);
    p.rect(x, hill, 1, height - hill, far);
  }
  for (const [x, size] of [[4, 20], [13, 14], [24, 17], [33, 23], [43, 15], [51, 19]] as const) {
    for (let i = 0; i < size; i++) {
      const half = Math.floor((i % 6) * 0.5 + i * 0.22);
      p.rect(x - half, height - size + i - 2, half * 2 + 1, 1, near);
    }
  }
  p.rect(0, height - 3, width, 3, near);
  const random = seeded(11);
  for (let i = 0; i < width * height / 46; i++) {
    const x = Math.floor(random() * width);
    const y = (Math.floor(random() * height) + tick * (2 + (i % 2))) % height;
    p.rect(x, y, 1, 2 + (i % 2), night ? '#8C86B0' : '#F2F7F4');
  }
  return p;
}

/** Window frame, plaid curtains and a sill. The glass is left empty. */
export function windowFrame(width: number, height: number): Px {
  const p = new Px(width + 30, height + 18);
  const x = 15;
  const y = 7;
  p.rect(x - 4, y - 4, width + 8, 4, C.oak).rect(x - 4, y + height, width + 8, 4, C.oak).rect(x - 4, y, 4, height, C.oak).rect(x + width, y, 4, height, C.oak);
  p.rect(x - 4, y - 4, width + 8, 1, C.oakHi).rect(x - 1, y - 1, width + 2, 1, C.oakLine).rect(x - 1, y, 1, height, C.oakLine).rect(x + width, y, 1, height, C.oakLine);
  p.rect(x + width / 2 - 1, y, 3, height, C.oak).rect(x + width / 2 + 1, y, 1, height, C.oakLo).rect(x, y + height / 2 - 1, width, 3, C.oak).rect(x, y + height / 2 + 1, width, 1, C.oakLo);
  for (const side of [0, 1]) {
    for (let j = 0; j < height + 3; j++) {
      // Held back by a tie two thirds of the way down.
      const w = Math.round(15 - Math.max(0, 1 - Math.abs(j - height * 0.66) / (height * 0.5)) * 8);
      for (let i = 0; i < w; i++) {
        const px = side ? width + 29 - i : i;
        const fold = (i + 1) % 4 === 0;
        p.set(px, j + 4, i === w - 1 ? C.redLo : (i % 6 < 2) !== (j % 8 < 3) ? (fold ? C.red : C.redHi) : i % 6 < 2 ? C.redLo : C.red);
        if (j % 8 === 6 && i % 2) p.set(px, j + 4, C.creamLo);
      }
    }
    p.rect(side ? width + 22 : 0, Math.round(height * 0.66) + 4, 8, 2, C.fire);
  }
  p.rect(0, 2, width + 30, 2, C.oakLine).ellipse(1, 2.5, 2, 2, C.oakHi).ellipse(width + 28, 2.5, 2, 2, C.oakHi);
  p.rect(6, y + height + 4, width + 18, 2, C.oakHi).rect(6, y + height + 6, width + 18, 3, C.oak).rect(6, y + height + 9, width + 18, 1, C.oakLine);
  return p;
}

export const HEARTH = { width: 76, opening: { x: 20, y: 30, width: 36, height: 32 } };

/** Stone chimney with a mantelpiece. Stands on the floor, `height` tall. */
export function fireplace(height: number): Px {
  const p = new Px(HEARTH.width, height);
  const random = seeded(21);
  const top = height - 74;
  const stones = (x0: number, y0: number, w: number, h: number) => {
    p.rect(x0, y0, w, h, C.stoneLine);
    for (let y = y0, row = 0; y < y0 + h; y += 8, row++) {
      for (let x = x0 - (row % 2 ? 5 : 0); x < x0 + w;) {
        const sw = 8 + Math.floor(random() * 7);
        const tone = random();
        const [a, b] = tone > 0.7 ? [C.stoneHi, C.stone] : tone > 0.3 ? [C.stone, C.stoneLo] : ['#96806C', '#776452'];
        for (let j = 0; j < 7; j++) {
          for (let i = 0; i < sw - 1; i++) {
            if ((i === 0 || i === sw - 2) && (j === 0 || j === 6)) continue;
            const px = x + i;
            if (px >= x0 && px < x0 + w && y + j < y0 + h) p.set(px, y + j, j === 0 ? C.stoneHi : j > 4 ? b : a);
          }
        }
        x += sw;
      }
    }
  };
  stones(12, 0, 52, top + 8);
  stones(4, top + 12, 68, 62);
  p.rect(0, top + 6, 76, 2, C.oakHi).rect(0, top + 8, 76, 4, C.oak).rect(0, top + 12, 76, 1, C.oakLine).rect(3, top + 13, 70, 1, C.oakLo);
  const { x, width: w, height: h } = HEARTH.opening;
  const y = height - h;
  p.rect(x - 3, y - 1, w + 6, h + 1, C.stoneHi).rect(x - 1, y - 5, w + 2, 5, C.stoneHi).rect(x - 3, y - 1, 1, h, C.stoneLine).rect(x + w + 2, y - 1, 1, h, C.stoneLine).rect(x, y - 6, w, 1, C.stoneLine);
  p.rect(x, y, w, h, C.soot).rect(x + 2, y - 2, w - 4, 2, C.soot);
  p.rect(0, height - 4, 76, 4, C.stoneLo).rect(0, height - 4, 76, 1, C.stoneHi);
  // Firewood in the grate
  for (const [lx, ly] of [[x + 5, height - 9], [x + 17, height - 9], [x + 11, height - 13]] as const) {
    p.rect(lx, ly, 14, 4, C.logLo).rect(lx, ly, 14, 1, C.logHi).rect(lx, ly, 3, 4, C.oakHi).set(lx + 1, ly + 1, C.oakLo);
  }
  return p;
}

/** Flames, `width` wide. Four ticks make a loop that doesn't look like one. */
export function flames(width: number, height: number, tick: number): Px {
  const p = new Px(width, height);
  const mid = (width - 1) / 2;
  const layer = (reach: number, spread: number, colour: string, shift: number) => {
    for (let x = 0; x < width; x++) {
      const from = Math.abs(x - mid) / (mid * spread);
      if (from > 1) continue;
      const wave = Math.sin(x * 0.9 + tick * 1.7 + shift) * 0.16 + Math.sin(x * 0.47 - tick * 2.3 + shift) * 0.14;
      const tall = Math.round(height * reach * Math.max(0, (1 - from ** 1.8) * (0.84 + wave)));
      p.rect(x, height - tall, 1, tall, colour);
    }
  };
  layer(1, 1, C.ember, 0);
  layer(0.78, 0.84, C.flame, 1);
  layer(0.54, 0.64, C.fire, 2);
  layer(0.28, 0.4, C.core, 3);
  for (let i = 0; i < 3; i++) p.set(mid + Math.sin(tick * 1.3 + i * 2.4) * width * 0.34, (i * 7 + 40 - tick * 2) % 9, i % 2 ? C.fire : C.flame);
  return p;
}

export function rug(width = 92): Px {
  const p = new Px(width, 20);
  const cx = (width - 1) / 2;
  const rings = [[1, C.redLo], [0.95, C.red], [0.82, C.cream], [0.76, C.leafLo], [0.66, C.cream], [0.6, C.red], [0.36, C.redHi], [0.2, C.cream]] as const;
  for (const [size, colour] of rings) p.ellipse(cx, 9.5, cx * size, 9.5 * size, colour);
  for (let x = 2; x < width; x += 5) {
    const y = 9.5 + 9.5 * Math.sqrt(Math.max(0, 1 - ((x - cx) / cx) ** 2));
    p.set(x, y, C.creamLo);
  }
  return p;
}

export function armchair(): Px {
  return layered(50, 50, '#33291F', [
    (p) => p.rect(8, 44, 4, 5, C.oakLo).rect(38, 44, 4, 5, C.oakLo),
    (p) => p.ellipse(25, 12, 17, 11, C.leaf).rect(8, 12, 34, 26, C.leaf).rect(12, 8, 3, 24, C.leafHi).rect(36, 10, 4, 24, C.leafLo)
      .rect(24, 14, 2, 2, C.leafLo).rect(18, 20, 2, 2, C.leafLo).rect(30, 20, 2, 2, C.leafLo),
    (p) => p.rect(10, 29, 30, 9, C.leafHi).rect(10, 35, 30, 3, C.leaf),
    (p) => p.rect(8, 37, 34, 8, C.leaf).rect(8, 43, 34, 2, C.leafLo),
    (p) => p.ellipse(7, 27, 5.5, 5, C.leaf).rect(2, 27, 10, 18, C.leaf).rect(3, 25, 3, 18, C.leafHi),
    (p) => p.ellipse(43, 27, 5.5, 5, C.leaf).rect(38, 27, 10, 18, C.leaf).rect(45, 27, 3, 18, C.leafLo),
    (p) => { // Blanket over the arm
      p.rect(36, 22, 12, 17, C.cream);
      for (let y = 22; y < 39; y++) for (let x = 36; x < 48; x++) if (x % 5 === 1 || y % 5 === 2) p.set(x, y, x % 5 === 1 && y % 5 === 2 ? C.redLo : C.redHi);
      for (let x = 36; x < 48; x += 2) p.set(x, 39, C.cream);
    },
  ]);
}

export function bookshelf(height = 84): Px {
  const p = new Px(48, height);
  p.rect(0, 0, 48, height, C.oakLine).rect(1, 1, 46, height - 1, C.oak).rect(1, 1, 46, 1, C.oakHi);
  const random = seeded(9);
  const spines = [C.red, C.blue, C.leaf, C.cream, C.plum, C.clay, C.blueLo, C.leafHi, C.fire];
  for (let y = 4, row = 0; y + 18 < height; y += 20, row++) {
    p.rect(4, y, 40, 17, '#4A2D1A');
    for (let x = 5; x < 42;) {
      if (random() > 0.86) { x += 4; continue; }
      const w = 2 + Math.floor(random() * 3);
      const h = 9 + Math.floor(random() * 6);
      if (x + w > 43) break;
      const colour = spines[Math.floor(random() * spines.length)]!;
      p.rect(x, y + 17 - h, w, h, colour).rect(x + w - 1, y + 17 - h, 1, h, C.logLine).rect(x, y + 19 - h, w - 1, 1, C.creamLo);
      x += w;
    }
    p.rect(1, y + 17, 46, 2, C.oakHi).rect(1, y + 19, 46, 1, C.oakLo);
    if (row === 1) p.rect(28, y, 14, 17, '#4A2D1A').draw(mug(0), 30, y + 5);
  }
  return p;
}

/** A mug with rising steam. */
export function mug(tick: number): Px {
  const p = new Px(13, 12);
  p.rect(1, 5, 8, 7, C.cream).rect(1, 5, 8, 1, '#FFFDF7').rect(7, 6, 2, 6, C.creamLo).rect(9, 6, 2, 1, C.cream).rect(10, 7, 1, 2, C.cream).rect(9, 9, 2, 1, C.creamLo).rect(3, 7, 3, 3, C.redHi);
  for (const x of [3, 6]) for (let y = 0; y < 4; y++) if ((y + tick + x) % 4 > 0) p.set(x + ((y + tick) % 4 > 1 ? 1 : 0), y, '#E9DCCB');
  return p;
}

export function candle(tick: number): Px {
  const p = new Px(7, 13);
  p.rect(2, 5, 3, 7, C.cream).rect(4, 6, 1, 6, C.creamLo).rect(0, 11, 7, 2, C.oakHi).set(3, 4, C.logLine);
  p.rect(3, tick % 2 ? 1 : 0, 1, 3, C.fire).rect(tick % 4 > 1 ? 2 : 4, 2, 1, 2, C.flame).set(3, 3, C.core);
  return p;
}

export function lantern(tick: number): Px {
  const p = new Px(15, 22);
  p.rect(5, 0, 5, 1, C.wire).rect(4, 1, 1, 3, C.wire).rect(10, 1, 1, 3, C.wire).rect(3, 4, 9, 3, C.stoneLine).rect(5, 3, 5, 1, C.stoneLine)
    .rect(2, 7, 11, 11, C.stoneLine).rect(3, 7, 9, 11, '#F7B95A').rect(4, 8, 7, 9, C.fire).rect(7, 7, 1, 11, C.stoneLine).rect(1, 18, 13, 3, C.stoneLine).rect(2, 18, 11, 1, C.stoneLo);
  p.rect(6, 11 - (tick % 2), 3, 5, C.core);
  return p;
}

export function firewood(): Px {
  const p = new Px(40, 22);
  for (const [x, y] of [[4, 16], [13, 16], [22, 16], [31, 16], [9, 9], [18, 9], [27, 9], [14, 3], [23, 3]] as const) {
    p.ellipse(x + 1, y + 1, 5, 4.4, C.logLine).ellipse(x + 1, y + 1, 4, 3.5, C.oakHi).ellipse(x + 1, y + 1, 2.5, 2.1, C.oak).set(x + 1, y + 1, C.oakLo);
  }
  return p;
}

const BULBS = ['#FFD27A', '#FFB35C', '#F7E3A1', '#F29A6A'];
/** String lights. Returns where the bulbs hang so they can also light the wall. */
export function garland(p: Px, y: number, tick: number, swag = 54, drop = 7): { x: number; y: number }[] {
  const at = (x: number) => y + Math.round(drop * (1 - ((x % swag) / swag * 2 - 1) ** 2));
  const bulbs: { x: number; y: number }[] = [];
  for (let x = 0; x < p.width; x++) {
    const top = at(x);
    for (let j = Math.min(top, at(x + 1)); j <= Math.max(top, at(x + 1)); j++) p.set(x, j, C.wire);
  }
  for (let x = 5, i = 0; x < p.width; x += 11, i++) {
    const top = at(x) + 1;
    const dim = (i * 5 + Math.floor(tick / 3)) % 9 === 0;
    p.set(x, top, C.wire);
    p.rect(x - 1, top + 1, 3, 3, dim ? '#C98A4A' : BULBS[i % 4]!).set(x, top + 4, dim ? '#C98A4A' : BULBS[i % 4]!);
    if (!dim) p.set(x, top + 2, C.core);
    bulbs.push({ x, y: top + 2 });
  }
  return bulbs;
}
