import { Px, layered } from './px.ts';

const W = '#FFFDF7';
const SHADE = '#E6D6C2';
const DEEP = '#CDB79F';
const LINE = '#5A3A2A';
const PINK = '#F2A6A0';
const BLUSH = '#F8CFC4';
const EYE = '#3A2A24';
const IRIS = '#7FA36B';
const COLLAR = '#C8503C';
const BELL = '#FFD27A';

/** A soft, wide triangle. `lean` tips the point outwards. */
const ear = (p: Px, x: number, y: number, height: number, lean: number) => {
  for (let i = 0; i < height; i++) {
    const half = 1 + Math.floor(i * 0.55);
    const shift = lean * Math.floor((height - 1 - i) / 2.5);
    p.rect(x - half + shift, y + i, half * 2 + 1, 1, W);
    if (i > 1) p.rect(x - half + 2 + shift, y + i, Math.max(1, half * 2 - 3), 1, PINK);
  }
};

const mouth = (p: Px, x: number, y: number) => {
  p.rect(x - 1, y - 2, 3, 1, PINK).set(x, y - 1, PINK);
  for (const [i, j] of [[-3, 0], [-2, 1], [-1, 1], [0, 0], [1, 1], [2, 1], [3, 0]] as const) p.set(x + i, y + j, LINE);
};

/** A round eye, four wide and five tall, with a light in it. */
const eye = (p: Px, x: number, y: number) => {
  p.rect(x + 1, y, 2, 5, EYE).rect(x, y + 1, 4, 3, EYE).rect(x + 1, y + 3, 2, 1, IRIS).rect(x + 1, y + 1, 1, 1, W);
};

/** Curled up asleep. `breath` lifts the back by one pixel. `awake` raises the head and opens the eyes. */
export function sleepingCat(breath: 0 | 1, awake = false): Px {
  const up = awake ? 4 : 0;
  return layered(46, 30, LINE, [
    (p) => p.ellipse(27, 19 - breath * 0.5, 16, 8.5 + breath * 0.5, W)
      .tint(W, SHADE, (x, y) => ((x - 25) / 16) ** 2 + ((y - 15) / 8) ** 2 > 1)
      .tint(SHADE, DEEP, (x, y) => ((x - 24) / 17) ** 2 + ((y - 13) / 9.5) ** 2 > 1),
    (p) => { // Hind leg
      p.ellipse(33, 22, 6.5, 4.5, W).tint(W, SHADE, (_x, y) => y > 24);
    },
    (p) => { // Tail around the front
      for (let i = 0; i <= 26; i++) p.ellipse(41 - i, 24.5 + Math.sin(i / 26 * Math.PI) * 1.6, 2.1, 1.9, i < 21 ? W : SHADE);
    },
    (p) => {
      const y = 17 - up;
      ear(p, 6, y - 10, 6, -1);
      ear(p, 17, y - 10, 6, 1);
      p.ellipse(11.5, y, 10, 7.6, W).tint(W, SHADE, (x, j) => ((x - 11.5) / 10.5) ** 2 + ((j - y + 2) / 7.5) ** 2 > 1);
      if (awake) {
        for (const x of [5, 15]) eye(p, x, y - 3);
      } else {
        for (const x of [5, 15]) p.set(x, y, EYE), p.rect(x + 1, y + 1, 2, 1, EYE), p.set(x + 3, y, EYE);
      }
      mouth(p, 12, y + 3);
      p.rect(3, y + 2, 2, 2, BLUSH).rect(19, y + 2, 2, 2, BLUSH);
    },
    (p) => { p.ellipse(9, 26, 3.2, 1.8, W); p.set(8, 27, SHADE); p.set(10, 27, SHADE); },
  ]);
}

/** Sits facing you. The tail sways, and happy eyes close into arcs. */
export function sittingCat(tail: 0 | 1 | 2, mood: 'open' | 'blink' | 'happy' = 'open'): Px {
  return layered(38, 40, LINE, [
    (p) => {
      const sway = [-1.5, 0, 1.5][tail]!;
      for (let i = 0; i <= 18; i++) p.ellipse(25 + Math.sin(i / 18 * 2.4) * 7 + (i / 18) ** 2 * sway, 35 - i * 0.95, 1.9, 1.9, i > 14 ? SHADE : W);
    },
    (p) => p.ellipse(16, 29, 9, 9.3, W).rect(8, 33, 17, 4, W)
      .tint(W, SHADE, (x, y) => ((x - 14) / 9) ** 2 + ((y - 27) / 10) ** 2 > 1),
    (p) => { p.ellipse(12, 36, 3.4, 2.2, W); p.set(11, 37, SHADE); p.set(13, 37, SHADE); },
    (p) => { p.ellipse(20, 36, 3.4, 2.2, W); p.set(19, 37, SHADE); p.set(21, 37, SHADE); },
    (p) => {
      ear(p, 8, 2, 8, -1);
      ear(p, 24, 2, 8, 1);
      p.ellipse(16, 14, 12.4, 9.4, W).tint(W, SHADE, (x, y) => ((x - 15) / 12.6) ** 2 + ((y - 12) / 9.5) ** 2 > 1);
      for (const x of [8, 21]) {
        if (mood === 'open') eye(p, x, 12);
        if (mood === 'blink') p.rect(x, 15, 4, 1, EYE);
        if (mood === 'happy') p.set(x, 15, EYE), p.set(x + 1, 14, EYE), p.set(x + 2, 14, EYE), p.set(x + 3, 15, EYE);
      }
      mouth(p, 16, 19);
      p.rect(5, 17, 3, 2, BLUSH).rect(25, 17, 3, 2, BLUSH);
    },
    (p) => { p.rect(10, 23, 13, 2, COLLAR); p.rect(15, 24, 3, 3, BELL); p.set(16, 26, LINE); },
  ]);
}

/** Trots to the right. */
export function walkingCat(step: 0 | 1 | 2 | 3): Px {
  const bob = step % 2;
  const legs = [[0, 3, -2, 2], [1, 1, 0, 0], [-2, 2, 1, 4], [0, 0, 1, 1]][step]!;
  return layered(46, 32, LINE, [
    (p) => { for (let i = 0; i <= 13; i++) p.ellipse(8 - Math.sin(i / 13 * 2.2) * 4, 18 - i * 1.05 + bob, 1.8, 1.8, i > 10 ? SHADE : W); },
    (p) => p.rect(12 + legs[0]!, 21, 4, 7, SHADE),
    (p) => p.rect(28 + legs[2]!, 21, 4, 7, SHADE),
    (p) => p.ellipse(20, 19 + bob, 13, 6.5, W).tint(W, SHADE, (_x, y) => y > 22 + bob),
    (p) => p.rect(8 + legs[1]!, 21, 4, 7, W),
    (p) => p.rect(25 + legs[3]!, 21, 4, 7, W),
    (p) => {
      const y = 13 + bob;
      ear(p, 28, y - 10, 6, -1);
      ear(p, 38, y - 10, 6, 1);
      p.ellipse(33, y, 9, 7, W).tint(W, SHADE, (x, j) => ((x - 33) / 9.5) ** 2 + ((j - y + 2) / 7) ** 2 > 1);
      for (const x of [28, 36]) eye(p, x, y - 3);
      mouth(p, 34, y + 3);
      p.rect(26, y + 2, 2, 1, BLUSH).rect(39, y + 2, 2, 1, BLUSH);
    },
  ]);
}

export function yarn(turn: 0 | 1 | 2 | 3): Px {
  return layered(15, 15, '#6E2A22', [(p) => {
    p.ellipse(7, 7, 5.6, 5.6, '#C8503C');
    const angle = turn * Math.PI / 4;
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++) {
        if (!p.filled(x, y)) continue;
        // Two sets of curved threads crossing each other
        const u = (x - 7) * Math.cos(angle) + (y - 7) * Math.sin(angle);
        const v = (y - 7) * Math.cos(angle) - (x - 7) * Math.sin(angle);
        const ring = Math.round(Math.hypot(u + 7, v + 2));
        if (v > u * 0.5 - 1 ? ring % 3 === 0 : Math.round(Math.hypot(u - 6, v + 7)) % 3 === 0) p.set(x, y, '#9C3A2C');
      }
    }
    p.rect(4, 4, 2, 1, '#E8806A').set(3, 5, '#E8806A');
  }]);
}

export const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
