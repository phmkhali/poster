import { Px } from './px.ts';

const WOOL = '#F5F0E1';
const DAB = '#DAD4C4';
const SHADE = '#CFC6B8';
const FAR = '#D9D1C2';
const FAR_LO = '#B7ACA0';
const LINE = '#47372F';
const HOOF = '#5A4B45';
const NOSE = '#DDA698';
const INNER = '#E3BFB0';
const STRING = '#B9503C';
const STRAW = '#D9B36A';
const STRAW_LO = '#B98F4A';

type Point = readonly [number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Fills a shape given by its corners. */
function fill(p: Px, points: readonly Point[], colour: string): void {
  const top = Math.floor(Math.min(...points.map(([, y]) => y)));
  const bottom = Math.ceil(Math.max(...points.map(([, y]) => y)));
  for (let y = top; y <= bottom; y++) {
    const cuts: number[] = [];
    points.forEach(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length]!;
      const middle = y + 0.5;
      if ((y0 <= middle) !== (y1 <= middle)) cuts.push(x0 + (middle - y0) / (y1 - y0) * (x1 - x0));
    });
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      for (let x = Math.ceil(cuts[i]! - 0.5); x + 0.5 < cuts[i + 1]!; x++) p.set(x, y, colour);
    }
  }
}

/** A limb that gets thinner from joint to joint. */
function limb(p: Px, joints: readonly (readonly [number, number, number])[], colour: string): void {
  const left = joints.map(([x, y, w]): Point => [x - w / 2, y]);
  const right = joints.map(([x, y, w]): Point => [x + w / 2, y]).reverse();
  fill(p, [...left, ...right], colour);
}

/** Lays one woolly part over another. Where they overlap, a soft edge is enough; the dark outline comes later. */
function overlay(p: Px, part: Px): void {
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      if (part.filled(x, y) || !p.filled(x, y)) continue;
      if (part.filled(x - 1, y) || part.filled(x + 1, y) || part.filled(x, y - 1)) p.set(x, y, SHADE);
    }
  }
  p.draw(part, 0, 0);
}

export interface Step { swing: number; lift: number }
const STILL: Step = { swing: 0, lift: 0 };

export interface Pose {
  /** 0 holds the head up, 1 has it down in the bowl. */
  graze?: number;
  /** Turns the face towards you. Only with the head up. */
  facing?: boolean;
  eyes?: 'open' | 'closed' | 'happy';
  /** The lower jaw, for chewing. */
  jaw?: 0 | 1;
  straw?: boolean;
  /** Ears from -1 (hanging) to 1 (up). */
  perk?: number;
  tail?: number;
  breath?: number;
  /** How far the body sinks towards the feet. Negative stretches it. */
  sink?: number;
  /** Hind far, hind near, front far, front near. */
  legs?: readonly Step[];
}

type Place = (x: number, y: number) => Point;

/** The head seen from the front: round forehead, long muzzle, ears to both sides. */
function faceShape(p: Px, on: Place, perk: number, jaw: number): void {
  fill(p, [on(-5, 0), on(-1, -1.6), on(4, -1), on(7, 2), on(7.6, 6), on(6.8, 10), on(4.6, 14), on(4, 17.6 + jaw), on(2, 19.2 + jaw), on(-2, 19.2 + jaw), on(-4, 17.6 + jaw), on(-4.6, 14), on(-6.8, 10), on(-7.6, 5)], WOOL);
  for (const side of [-1, 1]) {
    const drop = 2 - perk * 2.4;
    fill(p, [on(side * 5.5, 2), on(side * 9, 1 + drop * 0.3), on(side * 13.5, 3 + drop), on(side * 14.5, 5.5 + drop * 1.2), on(side * 12, 6.6 + drop), on(side * 7, 6.4)], WOOL);
  }
}

function faceDetails(p: Px, on: Place, { eyes = 'open', perk = 0, jaw = 0, straw = false }: Pick<Pose, 'eyes' | 'perk' | 'jaw' | 'straw'>): void {
  const dot = (x: number, y: number, colour: string) => { const [i, j] = on(x, y); p.set(Math.floor(i), Math.floor(j), colour); };
  const [cx, cy] = on(0, 0).map(Math.round) as [number, number];
  for (const [i, outer] of [[cx - 5, -1], [cx + 3, 2]] as const) {
    // The outer corner hangs a little, which makes the look gentle.
    if (eyes === 'open') p.rect(i, cy + 7, 2, 3, LINE).set(i + outer, cy + 9, LINE).set(i, cy + 7, '#A8988C');
    else if (eyes === 'happy') p.rect(i, cy + 7, 2, 1, LINE).set(i - 1, cy + 8, LINE).set(i + 2, cy + 8, LINE);
    else p.rect(i, cy + 9, 2, 1, LINE).set(i - 1, cy + 8, LINE).set(i + 2, cy + 8, LINE);
  }
  for (const side of [-1, 1]) for (const [u, v] of [[9, 4], [10, 4], [11, 5], [12, 5]] as const) dot(side * u + (side < 0 ? 0 : -0.5), v + 1 - perk * 1.6, INNER);
  for (const [x, y] of [[-2, 3], [-1, 2], [1, 3], [2, 4], [0, 5], [-4, 11], [4, 11]] as const) dot(x, y, DAB);
  p.rect(cx - 2, cy + 14, 4, 1, NOSE).rect(cx - 1, cy + 15, 2, 1, NOSE).set(cx - 2, cy + 15, LINE).set(cx + 1, cy + 15, LINE);
  const m = cy + 17 + jaw;
  p.rect(cx - 1, cy + 16, 2, 1, DAB).rect(cx - 1, m, 2, 1, LINE);
  if (straw) {
    p.line(cx - 7, m - 2, cx - 2, m, STRAW).line(cx - 6, m + 3 - jaw, cx - 2, m, STRAW_LO).line(cx + 1, m, cx + 6, m - 2, STRAW).line(cx + 2, m, cx + 4, m + 3 - jaw, STRAW_LO);
  }
}

/** A thin red string. It only shows on wool. */
function string(p: Px, [x0, y0]: Point, [x1, y1]: Point, [hx, hy]: Point): void {
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const hang = Math.sin(t * Math.PI);
    const x = Math.round(mix(x0, x1, t) + hang * hx);
    const y = Math.round(mix(y0, y1, t) + hang * hy);
    if (p.filled(x, y)) p.set(x, y, STRING);
  }
}

export const LAMB = { width: 72, height: 60 };
const OX = 4;
const OY = 13;
const FOOT = 44;

/** Where the head sits and where it points, from looking ahead to eating. */
function headAt(graze: number): { x: number; y: number; angle: number } {
  const a = 1 - graze;
  return {
    x: a * a * 45 + 2 * a * graze * 56 + graze * graze * 56,
    y: a * a * -5 + 2 * a * graze * 1 + graze * graze * 21,
    angle: mix(30, 97, graze) * Math.PI / 180,
  };
}

export function lamb({ graze = 0, facing = false, eyes = 'open', jaw = 0, straw = false, perk = 0, tail = 0, breath = 0, sink = 0, legs = [STILL, STILL, STILL, STILL] }: Pose = {}): Px {
  const { width, height } = LAMB;
  const at = (x: number, y: number): Point => [x + OX, y + OY + sink];
  const sprite = new Px(width, height);

  // Legs: the hind knee bends backwards, the front knee forwards.
  const leg = (p: Px, hind: boolean, near: boolean, x: number, { swing, lift }: Step) => {
    const [hx, hy] = at(x, hind ? 24 : 27);
    const foot: Point = [hx + swing + (hind ? 3 : 0), FOOT + OY - lift - (near ? 0 : 1)];
    const bend = (hind ? -1 : 1) * (0.5 + lift * 0.55 + Math.max(0, sink) * 0.5);
    const knee: Point = [mix(hx, foot[0], 0.52) + bend + (hind ? -0.6 : 0), mix(hy, foot[1], 0.52)];
    const wide = near ? 1 : 0.9;
    limb(p, [[hx, hy, (hind ? 10 : 8) * wide], [knee[0], knee[1], 6 * wide], [foot[0] - 0.3, foot[1] - 4, 5 * wide], [foot[0], foot[1] + 1, 6 * wide]], near ? WOOL : FAR);
    const w = Math.round(6 * wide);
    p.rect(Math.round(foot[0] - w / 2), Math.round(foot[1]) - 1, w, 2, HOOF);
  };
  const far = new Px(width, height);
  leg(far, true, false, 17, legs[0]!);
  leg(far, false, false, 39, legs[2]!);
  far.tint(FAR, FAR_LO, (_x, y) => y < 31 + OY + sink);
  sprite.draw(far.outline(LINE), 0, 0);

  // Body, neck and head are one woolly shape.
  const p = new Px(width, height);
  const head = facing ? { x: 47, y: -8, angle: 0 } : headAt(graze);
  const cos = Math.cos(head.angle);
  const sin = Math.sin(head.angle);
  const onHead = (x: number, y: number): Point => at(head.x + x * cos - y * sin, head.y + x * sin + y * cos);
  const b = breath * 0.6;
  // The tail hangs and wags from its root.
  limb(p, [[...at(5.5, 9), 4], [...at(3 + tail * 0.8, 13), 4.5], [...at(3 + tail * 2, 17), 3]], WOOL);
  fill(p, [
    at(4, 12), at(5, 8.5), at(9, 5.5 - b), at(16, 2.6 - b), at(21, 2.8 - b), at(30, 6 - b), at(38, 6.5 - b), at(43, 11),
    at(45, 19), at(44.5, 25), at(41, 29), at(35, 29.5), at(28, 27.5 + b), at(20, 25 + b), at(15, 27), at(7, 26), at(4.5, 19),
  ], WOOL);
  const root = facing ? [at(35, 7), at(41, 0), at(54, 2), at(51, 14), at(45, 26), at(37, 22)] : [at(35, 7), onHead(-1, 0.5), onHead(4, 11.5), at(45, 24), at(40, 29)];
  fill(p, root, WOOL);
  leg(p, true, true, 11, legs[1]!);
  leg(p, false, true, 33, legs[3]!);

  // The red string lies around the neck, under the head.
  const between = (from: Point, to: Point, t: number): Point => [mix(from[0], to[0], t), mix(from[1], to[1], t)];
  const [from, to] = facing
    ? [at(38, 12), at(53, 9)]
    : [between(at(35, 7), onHead(-1, 0.5), mix(0.3, 0.5, graze)), between(at(45, 24), onHead(4, 11.5), mix(0.7, 0.5, graze))];
  string(p, from, to, facing ? [0, 6.5] : [-1.5 * cos, -1.5 * sin]);

  const part = new Px(width, height);
  if (facing) faceShape(part, onHead, perk, jaw);
  else {
    fill(part, [onHead(-2, 7), onHead(-1, 1), onHead(3, -1.2), onHead(7, -1.3), onHead(10.5, 0.2), onHead(14, 1.8), onHead(16.6, 3.2), onHead(17.3, 5.6), onHead(16.4, 8.2 + jaw), onHead(13.6, 9.6 + jaw), onHead(9, 11), onHead(5, 12.6), onHead(1, 12)], WOOL);
    p.draw(part, 0, 0);
  }
  if (facing) overlay(p, part);
  const ear = mix(2.75 - perk * 0.45, 3.3 - perk * 0.35, graze);
  const along = (t: number, w: number): Point => onHead(2.5 + Math.cos(ear) * 9.5 * t - Math.sin(ear) * w, 2 + Math.sin(ear) * 9.5 * t + Math.cos(ear) * w);
  if (!facing) {
    const leaf = new Px(width, height);
    fill(leaf, [along(0, -1.5), along(0.4, -2.6), along(0.8, -2), along(1.03, 0), along(0.8, 2), along(0.4, 2.6), along(0, 1.5)], WOOL);
    overlay(p, leaf);
  }

  // Tufts of wool break up the outline of the back, the chest and the belly.
  for (const [x, y] of [[8, 5], [13, 3], [18, 2], [25, 3], [31, 5], [38, 29], [4, 19], [5, 24]] as const) {
    const [i, j] = at(x, y);
    p.set(i, j, WOOL);
    p.set(i + 1, j, WOOL);
  }

  // Shade under the belly and between the legs, then loose dabs of grey in the wool.
  p.tint(WOOL, DAB, (x, y) => { const i = x - OX; const j = y - OY - sink; return j > 23 && j < 29 && i > 17 && i < 30 && j > 23.5 + Math.abs(i - 22) * 0.35; });
  const dab = (x: number, y: number, rows: readonly string[]) => { const [i, j] = at(x, y); rows.forEach((row, v) => [...row].forEach((c, u) => { if (c === '#' && p.filled(Math.round(i + u), Math.round(j + v))) p.set(i + u, j + v, DAB); })); };
  dab(7, 11, ['.##', '#..']);
  dab(6, 15, ['#', '#']);
  dab(26, 15, ['##']);
  dab(31, 17, ['.##', '##.']);
  dab(26, 20, ['.#', '.#', '#.']);
  dab(36, 24, ['.###', '##..']);
  dab(12, 27, ['#', '#', '#']);
  // The fold in front of the thigh
  const fold = at(17, 22);
  p.rect(fold[0], fold[1], 1, 3, SHADE).rect(fold[0] - 1, fold[1] + 3, 1, 2, SHADE);

  p.outline(LINE);

  // The face comes last, so nothing covers it.
  if (facing) faceDetails(p, onHead, { eyes, perk, jaw, straw });
  else {
    const dot = (x: number, y: number, colour: string) => { const [i, j] = onHead(x, y); p.set(Math.floor(i), Math.floor(j), colour); };
    const [ex, ey] = onHead(7.5, 4).map(Math.floor) as [number, number];
    if (eyes === 'open') p.rect(ex, ey, 2, 2, LINE).set(ex, ey, '#8A7A70').set(ex + (graze > 0.5 ? 0 : 2), ey + (graze > 0.5 ? 2 : 1), LINE);
    else p.rect(ex - 1, ey + 1, 3, 1, LINE);
    for (const [x, y] of [[5, 9], [6, 9], [7, 8], [10, 4], [11, 5]] as const) dot(x, y, DAB);
    dot(15.9, 4.2, LINE); dot(15, 4.6, LINE);
    dot(16.4, 5.4, NOSE); dot(15.6, 5.7, NOSE); dot(16, 6.3, NOSE);
    for (const [x, y] of [[16, 7.4], [15, 7.6], [14, 7.6], [13, 7.2]] as const) dot(x, y + jaw * 0.4, LINE);
    for (const t of [0.35, 0.5, 0.65, 0.8]) { const [i, j] = along(t, 0); p.set(Math.floor(i), Math.floor(j), INNER); }
    if (straw) {
      const [mx, my] = onHead(16.4, 7.2).map(Math.round) as [number, number];
      p.line(mx, my, mx + 5, my + 2 - jaw, STRAW).line(mx - 1, my + 1, mx + 2, my + 5 - jaw, STRAW_LO).line(mx, my, mx + 4, my - 2 + jaw, STRAW);
    }
  }
  return sprite.draw(p, 0, 0);
}

export const LYING = { width: 54, height: 42 };

/** Lies in a bundle and looks at you. `lift` raises the head from asleep (0) to awake (6). */
export function lyingLamb({ lift = 0, eyes = 'closed', jaw = 0, straw = false, perk = 0, tail = 0, breath = 0 }: Pick<Pose, 'eyes' | 'jaw' | 'straw' | 'perk' | 'tail' | 'breath'> & { lift?: number } = {}): Px {
  const p = new Px(LYING.width, LYING.height);
  const b = breath;
  limb(p, [[5, 22, 4], [4 + tail, 26, 4.5], [4 + tail * 2, 30, 3]], WOOL);
  fill(p, [[3.5, 30], [4, 23], [8, 17.5 - b], [14, 14.6 - b], [22, 14.4 - b], [30, 16 - b * 0.5], [39, 20], [44, 27], [45, 36], [42, 39.5], [9, 39.5], [5, 37]], WOOL);
  for (const [x, y] of [[11, 15], [18, 13], [25, 14]] as const) p.rect(x, y - Math.round(b), 2, 1, WOOL);
  p.tint(WOOL, DAB, (x, y) => y > 36 && x < 30);
  const hind = new Px(LYING.width, LYING.height);
  fill(hind, [[8, 33], [13, 28.5], [20, 30], [23, 35], [27, 37], [27, 40], [11, 40]], WOOL);
  hind.rect(26, 38, 3, 2, HOOF);
  overlay(p, hind);
  for (const [x, y] of [[9, 22], [10, 21], [17, 20], [18, 20], [14, 25], [20, 25], [21, 24]] as const) p.set(x, y, DAB);
  const fore = new Px(LYING.width, LYING.height);
  fill(fore, [[31, 36.5], [44, 36], [49, 37.5], [49, 40], [31, 40]], WOOL);
  fore.rect(48, 38, 3, 2, HOOF);
  overlay(p, fore);
  const on: Place = (x, y) => [36 + x, 19 - lift + y];
  if (lift > 2) string(p, [28, 31 - lift], [45, 30 - lift], [0, 8.4]);
  const head = new Px(LYING.width, LYING.height);
  faceShape(head, on, perk, jaw);
  overlay(p, head);
  p.outline(LINE);
  faceDetails(p, on, { eyes, perk, jaw, straw });
  return p;
}

export const BOWL = { width: 28, height: 15 };
const BLUE = '#3F668C';

/** The feeding bowl. Its back is drawn before the sheep and its front after, so the muzzle dips into the hay. */
export function bowl(part: 'back' | 'front'): Px {
  const p = new Px(BOWL.width, BOWL.height);
  if (part === 'back') {
    p.ellipse(13.5, 5, 12.5, 3.6, '#2C4A69').outline('#1F3042');
    p.ellipse(13.5, 5.6, 10.5, 2.6, '#8A6637');
    for (const [x0, y0, x1, y1, c] of [[5, 5, 10, 3, STRAW], [8, 6, 14, 5, STRAW_LO], [11, 3, 16, 5, STRAW], [15, 4, 21, 6, STRAW], [18, 5, 22, 3, STRAW_LO], [13, 6, 19, 4, STRAW], [16, 1, 18, 4, STRAW], [8, 2, 10, 5, STRAW_LO]] as const) p.line(x0, y0, x1, y1, c);
    return p;
  }
  for (let y = 6; y < 14; y++) {
    const half = y < 8 ? 12.5 - (8 - y) * 0.2 : 12 - (y - 8) * 0.75;
    for (let x = 0; x < BOWL.width; x++) {
      const d = (x - 13.5) / half;
      if (Math.abs(d) > 1) continue;
      // The front rim curves like the back one.
      const rim = 5 + Math.sqrt(1 - Math.min(1, (x - 13.5) ** 2 / 12.5 ** 2)) * 3.4;
      if (y < rim) continue;
      p.set(x, y, y < rim + 1.2 ? '#6F98BE' : d > 0.45 ? '#2F5072' : d < -0.6 ? '#4F7AA3' : BLUE);
    }
  }
  const edge = new Px(BOWL.width, BOWL.height).draw(p, 0, 0).outline('#1F3042');
  // No line along the rim, where the hay begins.
  for (let y = 6; y < BOWL.height; y++) for (let x = 0; x < BOWL.width; x++) if (edge.filled(x, y) && (p.filled(x, y) || !p.filled(x, y + 1))) p.data.set(edge.data.subarray((y * BOWL.width + x) * 4, (y * BOWL.width + x) * 4 + 4), (y * BOWL.width + x) * 4);
  return p;
}

const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const SMALL_HEART = ['.#.#.', '#####', '.###.', '..#..'];
const RED = '#E8655A';

/** Crouch, take off, hang in the air, land softly. */
const HOP = [
  { sink: 2, up: 0, tuck: 0 }, { sink: -1, up: 3, tuck: 0 }, { sink: 0, up: 6, tuck: 3 }, { sink: 0, up: 7, tuck: 4 }, { sink: 0, up: 5, tuck: 2 },
  { sink: -1, up: 2, tuck: 0 }, { sink: 2, up: 0, tuck: 0 }, { sink: 1, up: 0, tuck: 0 },
] as const;

/** One round of the day at the bowl, in pictures. Most of it is eating. */
const ROUND = 300;
const plan = (tick: number): 'eat' | 'chew' | 'look' => { const t = tick % ROUND; return t < 110 || t >= 215 ? 'eat' : t < 145 ? 'chew' : 'look'; };

/**
 * Remembers what the sheep is doing from one picture to the next, so every movement has a beginning and an end.
 * Call `next` once per picture, then draw.
 */
export class Sheep {
  private readonly rest: 'bowl' | 'asleep' | 'awake';
  private tick = 0;
  private age = 99;
  private happy = false;
  private calm = false;
  private graze = 1;
  private facing = false;
  private blink = 0;
  private lift = 0;
  /** The picture in which a petted sheep was ready to hop. */
  private ready = 0;

  constructor(rest: 'bowl' | 'asleep' | 'awake') {
    this.rest = rest;
    if (rest === 'awake') this.lift = 6;
  }

  /** Being petted starts the hop. */
  pet(): void { this.age = -1; this.ready = 0; }

  next(happy: boolean, calm = false): void {
    this.tick++;
    this.age++;
    this.happy = happy;
    this.calm = calm;
    const wish = happy ? 'look' : plan(this.tick);
    const up = happy || this.rest === 'awake' ? 6 : 0;
    if (calm) {
      // Nothing may move, so go straight to one good picture.
      this.facing = this.happy;
      this.graze = this.happy ? 0 : 1;
      this.lift = up;
      this.blink = 0;
      return;
    }
    if (happy && this.facing) this.blink = 0;
    else if (this.blink > 0) this.blink--;
    else if ([0, 37, 39, 83].includes(this.tick % 113)) this.blink = 1;
    // The head turns while the eyes are shut, as it does in hand-drawn films.
    const turn = wish === 'look' && this.graze === 0;
    if (turn !== this.facing && (wish === 'look' ? this.graze === 0 : true)) { this.facing = turn; this.blink = happy ? 0 : 2; }
    const goal = wish === 'eat' && !this.facing ? 1 : 0;
    const way = goal - this.graze;
    // Starts quickly, arrives slowly.
    this.graze = Math.abs(way) < 0.06 ? goal : this.graze + Math.sign(way) * Math.min(happy ? 0.34 : 0.2, Math.max(0.06, Math.abs(way) * 0.45));
    this.lift += Math.sign(up - this.lift);
    if (happy && !this.facing) this.ready = this.age + 1;
  }

  /** The hop waits until the head is up and looks at you. */
  private get hop() { return this.happy && !this.calm && this.facing ? HOP[this.age - this.ready] : undefined; }
  get height(): number { return this.hop?.up ?? 0; }

  private get perk(): number {
    if (this.happy) return this.calm ? 0.6 : this.hop && this.height > 0 ? -0.8 : this.age % 6 < 3 ? 1 : 0.3;
    return [0.9, -0.6, 0.5][(this.tick + 47) % 67] ?? 0;
  }
  private get tail(): number {
    const t = (this.tick + 20) % 79;
    return this.happy || t < 16 ? (this.calm ? 0 : [0, 1, 0, -1][this.tick % 4]!) : 0;
  }
  private get breath(): number { return this.calm ? 0 : this.tick % 24 < 12 ? 0 : 1; }

  standing(): Px {
    const hop = this.hop;
    const eating = this.graze === 1;
    const chewing = !this.calm && !this.happy && !eating && this.graze < 0.3;
    const bite = this.tick % 22;
    return lamb({
      // While eating, the head pulls at the hay, then rests and chews.
      graze: eating && !this.calm && bite < 10 ? 1 - [0, 0.04, 0.08, 0.04, 0][bite % 5]! : this.graze,
      facing: this.facing,
      eyes: this.happy && this.facing ? 'happy' : this.blink > 0 ? 'closed' : 'open',
      jaw: ((chewing && this.tick % 5 < 2) || (eating && !this.calm && bite >= 10 && bite % 4 < 2) ? 1 : 0),
      straw: !eating && !this.happy && this.graze < 0.8 && plan(this.tick) !== 'eat',
      perk: this.perk,
      tail: this.tail,
      breath: this.breath,
      sink: hop?.sink ?? 0,
      ...(hop && { legs: [1, 2, -1, -2].map((swing) => ({ swing: hop.tuck ? swing : 0, lift: hop.tuck })) }),
    });
  }

  lying(): Px {
    const up = this.lift > 3;
    return lyingLamb({
      lift: this.lift,
      eyes: !up ? 'closed' : this.happy ? 'happy' : this.blink > 0 ? 'closed' : 'open',
      perk: up ? this.perk : this.perk * 0.5 - 0.2,
      tail: this.tail,
      breath: this.breath,
    });
  }

  /** Three hearts rise one after another: small, full, small, gone. */
  hearts(p: Px, x: number, y: number): void {
    if (!this.happy) return;
    const heart = (i: number, j: number, rows: readonly string[]) => {
      // The dark edge keeps it readable in front of the window and the plants.
      p.draw(new Px(9, 8).grid(1, 1, rows, { '#': RED }).outline('#6B2420'), i - 1, j - 1);
    };
    if (this.calm) { heart(x, y - 4, HEART); return; }
    for (const [delay, side] of [[2, 0], [6, 8], [10, -5]] as const) {
      const a = this.age - delay;
      if (a < 0 || a > 8) continue;
      const sway = Math.round(Math.sin(a * 0.9 + delay));
      if (a < 1 || a > 6) heart(x + side + sway + 1, y - a + 1, SMALL_HEART);
      else heart(x + side + sway, y - a, HEART);
    }
  }

  get sleeps(): boolean { return this.lift === 0 && this.rest === 'asleep'; }
}

/** Trots to the right in eight pictures. Diagonal legs move together, and ears and tail follow the body a little late. */
export function trotting(tick: number): Px {
  const step = (phase: number): Step => {
    const t = ((tick / 8 + phase) % 1) * 2;
    return t < 1 ? { swing: 5 - t * 10, lift: 0 } : { swing: -5 + (t - 1) * 10, lift: Math.round(Math.sin((t - 1) * Math.PI) * 4) };
  };
  const late = ((tick + 7) % 8) / 8;
  return lamb({
    graze: 0.06 + Math.sin(late * 4 * Math.PI) * 0.05,
    sink: [0, 0, 1, 1][tick % 4]!,
    perk: Math.sin(late * 4 * Math.PI) * 0.9,
    tail: Math.sin(late * 2 * Math.PI),
    legs: [step(0), step(0.5), step(0.5), step(0)],
    eyes: tick % 41 === 0 ? 'closed' : 'open',
  });
}
