/** A tiny pixel canvas. Plain arrays, so the art can also be drawn and checked outside a browser. */
export type Colour = string;

const cache = new Map<Colour, [number, number, number]>();
export function rgb(colour: Colour): [number, number, number] {
  let value = cache.get(colour);
  if (!value) {
    const n = parseInt(colour.slice(1), 16);
    value = [n >> 16, (n >> 8) & 255, n & 255];
    cache.set(colour, value);
  }
  return value;
}

export class Px {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  set(x: number, y: number, colour: Colour): this {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return this;
    const [r, g, b] = rgb(colour);
    const i = (y * this.width + x) * 4;
    this.data[i] = r;
    this.data[i + 1] = g;
    this.data[i + 2] = b;
    this.data[i + 3] = 255;
    return this;
  }

  filled(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height && this.data[(y * this.width + x) * 4 + 3]! > 0;
  }

  rect(x: number, y: number, width: number, height: number, colour: Colour): this {
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) this.set(x + i, y + j, colour);
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, colour: Colour): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 0.99) this.set(x, y, colour);
      }
    }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, colour: Colour, size = 1): this {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / steps);
      const y = Math.round(y0 + (y1 - y0) * i / steps);
      this.rect(x, y, size, size, colour);
    }
    return this;
  }

  /** Draws rows of letters, each letter being a colour in the palette. Anything else stays empty. */
  grid(x: number, y: number, rows: readonly string[], palette: Record<string, Colour>): this {
    rows.forEach((row, j) => [...row].forEach((key, i) => {
      const colour = palette[key];
      if (colour) this.set(x + i, y + j, colour);
    }));
    return this;
  }

  draw(other: Px, x: number, y: number, flip = false): this {
    x = Math.round(x);
    y = Math.round(y);
    for (let j = 0; j < other.height; j++) {
      for (let i = 0; i < other.width; i++) {
        const from = (j * other.width + (flip ? other.width - 1 - i : i)) * 4;
        if (!other.data[from + 3] || x + i < 0 || x + i >= this.width || y + j < 0 || y + j >= this.height) continue;
        this.data.set(other.data.subarray(from, from + 4), ((y + j) * this.width + x + i) * 4);
      }
    }
    return this;
  }

  /** Adds a one-pixel outline around everything drawn so far. */
  outline(colour: Colour): this {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.filled(x, y)) continue;
        if (this.filled(x - 1, y) || this.filled(x + 1, y) || this.filled(x, y - 1) || this.filled(x, y + 1)) edge.push([x, y]);
      }
    }
    edge.forEach(([x, y]) => this.set(x, y, colour));
    return this;
  }

  /** Recolours pixels of one colour where the test passes. Used for shading. */
  tint(from: Colour, to: Colour, where: (x: number, y: number) => boolean): this {
    const [r, g, b] = rgb(from);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const i = (y * this.width + x) * 4;
        if (this.data[i + 3] && this.data[i] === r && this.data[i + 1] === g && this.data[i + 2] === b && where(x, y)) this.set(x, y, to);
      }
    }
    return this;
  }
}

/** Builds a sprite from outlined parts, back to front, so overlapping parts stay readable. */
export function layered(width: number, height: number, outline: Colour, parts: ((p: Px) => void)[]): Px {
  const sprite = new Px(width, height);
  for (const part of parts) {
    const layer = new Px(width, height);
    part(layer);
    sprite.draw(layer.outline(outline), 0, 0);
  }
  return sprite;
}

/** The same "random" numbers every time, so the wood grain never jumps. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
