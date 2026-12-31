import { MAX_ZOOM, type LayoutNode, type Placement, type Size, type Style } from './model';

export interface Rect extends Size { x: number; y: number }
export interface FrameRect extends Rect { id: string }

/**
 * Turns a layout into whole-pixel frames at export size. The editor, thumbnails and export all
 * use this one function, so what you see is what you get.
 */
export function layoutFrames(layout: LayoutNode, size: Size, style: Style): FrameRect[] {
  const unit = Math.min(size.width, size.height);
  const margin = style.margin * unit;
  const frames: FrameRect[] = [];
  walk(layout, margin, margin, size.width - 2 * margin, size.height - 2 * margin, style.gap * unit, frames);
  return frames;
}

function walk(node: LayoutNode, x: number, y: number, width: number, height: number, gap: number, out: FrameRect[]): void {
  if (node.kind === 'spacer') return;
  if (node.kind === 'frame') {
    // Rounding the edges, not the sizes, keeps neighbours touching without a hairline between them.
    const [left, top, right, bottom] = [x, y, x + width, y + height].map(Math.round) as [number, number, number, number];
    out.push({ id: node.id, x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) });
    return;
  }
  const vertical = node.kind === 'rows';
  const total = vertical ? height : width;
  const across = vertical ? width : height;
  // A gap belongs only between two pictures, never beside a spacer.
  const gaps = node.children.map((child, i) => {
    const next = node.children[i + 1];
    return next && child.kind !== 'spacer' && next.kind !== 'spacer' ? gap : 0;
  });
  const free = total - gaps.reduce((sum, g) => sum + g, 0);

  const locked = node.children.map((child) => {
    if (child.kind !== 'frame' || !child.lockedRatio) return 0;
    return vertical ? across / child.lockedRatio : across * child.lockedRatio;
  });
  const lockedTotal = locked.reduce((sum, l) => sum + l, 0);
  const squeeze = lockedTotal > free ? free / lockedTotal : 1;
  const shares = node.children.map((_, i) => (locked[i] ? 0 : node.sizes[i] ?? 1));
  const shareTotal = shares.reduce((sum, s) => sum + s, 0) || 1;
  const rest = Math.max(0, free - lockedTotal);

  let at = vertical ? y : x;
  node.children.forEach((child, i) => {
    const length = locked[i] ? locked[i]! * squeeze : (shares[i]! / shareTotal) * rest;
    if (vertical) walk(child, x, at, width, length, gap, out);
    else walk(child, at, y, length, height, gap, out);
    at += length + gaps[i]!;
  });
}

const turned = (media: Size, placement: Placement): Size =>
  placement.rotation % 180 === 0 ? media : { width: media.height, height: media.width };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Limits zoom and position so that the picture always covers its frame. */
export function clampPlacement(placement: Placement, media: Size, frame: Size): Placement {
  const zoom = clamp(placement.zoom, 1, MAX_ZOOM);
  const shown = turned(media, placement);
  const scale = Math.max(frame.width / shown.width, frame.height / shown.height) * zoom;
  const halfX = frame.width / scale / shown.width / 2;
  const halfY = frame.height / scale / shown.height / 2;
  return {
    ...placement, zoom,
    centerX: clamp(placement.centerX, halfX, 1 - halfX),
    centerY: clamp(placement.centerY, halfY, 1 - halfY),
  };
}

export interface Fit {
  /** The drawn size of the unrotated media, in export pixels. */
  width: number;
  height: number;
  /** Moves, rotates and flips that box into the frame, whose corner is 0,0. Same order as CSS matrix(). */
  matrix: [number, number, number, number, number, number];
  /** Export pixels per media pixel. Above 1 the picture is enlarged and loses sharpness. */
  scale: number;
}

export function fitMedia(placement: Placement, media: Size, frame: Size): Fit {
  const p = clampPlacement(placement, media, frame);
  const shown = turned(media, p);
  const scale = Math.max(frame.width / shown.width, frame.height / shown.height) * p.zoom;
  const width = media.width * scale;
  const height = media.height * scale;
  const [shownWidth, shownHeight] = [shown.width * scale, shown.height * scale];

  let [a, b, c, d, e, f] = [1, 0, 0, 1, 0, 0];
  if (p.rotation === 90) [a, b, c, d, e, f] = [0, 1, -1, 0, height, 0];
  if (p.rotation === 180) [a, b, c, d, e, f] = [-1, 0, 0, -1, width, height];
  if (p.rotation === 270) [a, b, c, d, e, f] = [0, -1, 1, 0, 0, width];
  if (p.flipped) [a, c, e] = [-a, -c, shownWidth - e];

  return {
    width, height, scale,
    matrix: [a, b, c, d, e + frame.width / 2 - p.centerX * shownWidth, f + frame.height / 2 - p.centerY * shownHeight],
  };
}

/** Moves the picture under the finger. `dx` and `dy` are in export pixels. */
export function panPlacement(placement: Placement, media: Size, frame: Size, dx: number, dy: number): Placement {
  const p = clampPlacement(placement, media, frame);
  const shown = turned(media, p);
  const scale = Math.max(frame.width / shown.width, frame.height / shown.height) * p.zoom;
  return clampPlacement(
    { ...p, centerX: p.centerX - dx / (shown.width * scale), centerY: p.centerY - dy / (shown.height * scale) },
    media, frame,
  );
}

/** Zooms while keeping the point under the fingers still. `x` and `y` are measured from the frame's corner. */
export function zoomPlacement(placement: Placement, media: Size, frame: Size, factor: number, x: number, y: number): Placement {
  const zoom = clamp(placement.zoom * factor, 1, MAX_ZOOM);
  const shown = turned(media, placement);
  const base = Math.max(frame.width / shown.width, frame.height / shown.height);
  const [offX, offY] = [x - frame.width / 2, y - frame.height / 2];
  const shift = (offset: number, length: number) => offset / (length * base) * (1 / placement.zoom - 1 / zoom);
  return clampPlacement({
    ...placement, zoom,
    centerX: placement.centerX + shift(offX, shown.width),
    centerY: placement.centerY + shift(offY, shown.height),
  }, media, frame);
}

export const cornerRadius = (style: Style, size: Size): number => style.radius * Math.min(size.width, size.height);
