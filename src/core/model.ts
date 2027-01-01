/** Everything here is plain data, so a project can be saved, copied and undone as one value. */

export const MAX_SLIDES = 20;
export const MAX_ZOOM = 5;
export const SCHEMA_VERSION = 1;

export interface Size { width: number; height: number }

export type FormatId = '4:5' | '16:9' | '1:1' | '3:4' | '9:16';
export interface Format extends Size { id: FormatId; note: string }

export const FORMATS: Format[] = [
  { id: '4:5', width: 1080, height: 1350, note: 'Portrait' },
  { id: '16:9', width: 1920, height: 1080, note: 'Wide' },
  { id: '1:1', width: 1080, height: 1080, note: 'Square' },
  { id: '3:4', width: 1080, height: 1440, note: 'Tall' },
  { id: '9:16', width: 1080, height: 1920, note: 'Story / Reel' },
];

export const formatOf = (id: FormatId): Format => FORMATS.find((f) => f.id === id) ?? FORMATS[0]!;

export type LayoutNode =
  | { kind: 'frame'; id: string; lockedRatio?: number }
  | { kind: 'spacer' }
  | { kind: 'rows' | 'cols'; sizes: number[]; children: LayoutNode[] };

export interface Placement {
  mediaId: string;
  /** 1 just fills the frame. */
  zoom: number;
  /** The point of the (rotated) picture shown in the middle of the frame, from 0 to 1. */
  centerX: number;
  centerY: number;
  rotation: 0 | 90 | 180 | 270;
  flipped: boolean;
}

export interface Style {
  /** Gap, margin and corner radius are fractions of the slide's shorter side. */
  gap: number;
  margin: number;
  radius: number;
  background: string;
}

export interface Slide {
  id: string;
  layoutId: string;
  layout: LayoutNode;
  style: Style;
  frames: Record<string, Placement>;
  leftovers: string[];
}

/** The song that plays while you edit. It is never part of the exported files. */
export interface Music {
  title: string;
  artist: string;
  /** Address of the cover, or empty. */
  artwork: string;
  /** Where the song lives online, or empty for your own file. */
  link: string;
  /** Set for songs that are streamed. */
  trackId?: string;
  /** Set for your own file, which is kept with the other media. */
  mediaId?: string;
  /** Loudness along your own file, for the picture behind the snippet. */
  peaks?: number[];
  /** All in seconds. */
  duration: number;
  start: number;
  length: number;
}

export const MAX_SNIPPET = 60;

export interface Project {
  id: string;
  name: string;
  format: FormatId;
  slides: Slide[];
  music?: Music;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
}

export const newId = (): string => crypto.randomUUID();

export const DEFAULT_STYLE: Style = { gap: 0, margin: 0, radius: 0, background: '#FFFFFF' };

type Shape = 'F' | '_' | { lock: number } | { rows: Shape[]; sizes?: number[] } | { cols: Shape[]; sizes?: number[] };

/** Gives frames ids in reading order, so media can move between layouts. */
function build(shape: Shape, counter = { next: 0 }): LayoutNode {
  if (shape === '_') return { kind: 'spacer' };
  if (shape === 'F') return { kind: 'frame', id: `f${counter.next++}` };
  if ('lock' in shape) return { kind: 'frame', id: `f${counter.next++}`, lockedRatio: shape.lock };
  const kind = 'rows' in shape ? 'rows' : 'cols';
  const parts = 'rows' in shape ? shape.rows : shape.cols;
  return { kind, sizes: shape.sizes ?? parts.map(() => 1), children: parts.map((part) => build(part, counter)) };
}

export interface Preset { id: string; name: string; tree: LayoutNode; only?: FormatId[] }

const preset = (id: string, name: string, shape: Shape, only?: FormatId[]): Preset =>
  ({ id, name, tree: build(shape), ...(only && { only }) });

export const PRESETS: Preset[] = [
  preset('full', 'Full', 'F'),
  preset('two-rows', 'Two horizontal', { rows: ['F', 'F'] }),
  preset('two-cols', 'Two vertical', { cols: ['F', 'F'] }),
  preset('wide-top', 'Wide top, two below', { rows: ['F', { cols: ['F', 'F'] }] }),
  preset('wide-bottom', 'Two above, wide bottom', { rows: [{ cols: ['F', 'F'] }, 'F'] }),
  preset('tall-left', 'Tall left, two right', { cols: ['F', { rows: ['F', 'F'] }] }),
  preset('tall-right', 'Two left, tall right', { cols: [{ rows: ['F', 'F'] }, 'F'] }),
  preset('big-top', 'Big top, three below', { rows: ['F', { cols: ['F', 'F', 'F'] }], sizes: [2, 1] }),
  preset('big-bottom', 'Three above, big bottom', { rows: [{ cols: ['F', 'F', 'F'] }, 'F'], sizes: [1, 2] }),
  preset('film', 'Film strip', { rows: ['F', 'F', 'F'] }),
  preset('three-cols', 'Three columns', { cols: ['F', 'F', 'F'] }),
  preset('grid-4', 'Grid of 4', { rows: [{ cols: ['F', 'F'] }, { cols: ['F', 'F'] }] }),
  preset('grid-6', 'Grid of 6', { rows: [{ cols: ['F', 'F'] }, { cols: ['F', 'F'] }, { cols: ['F', 'F'] }] }),
  preset('grid-9', 'Grid of 9', {
    rows: [{ cols: ['F', 'F', 'F'] }, { cols: ['F', 'F', 'F'] }, { cols: ['F', 'F', 'F'] }],
  }),
  preset('two-wide', 'Two 16:9 stacked', { rows: ['_', { lock: 16 / 9 }, '_', { lock: 16 / 9 }, '_'] }, ['4:5', '3:4', '9:16']),
  preset('polaroid', 'Polaroid', { rows: ['_', { cols: ['_', 'F', '_'], sizes: [6, 88, 6] }, '_'], sizes: [6, 76, 18] }),
];

export const presetOf = (id: string): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;

export function frameIds(node: LayoutNode): string[] {
  if (node.kind === 'frame') return [node.id];
  return node.kind === 'spacer' ? [] : node.children.flatMap(frameIds);
}

export const place = (mediaId: string): Placement =>
  ({ mediaId, zoom: 1, centerX: 0.5, centerY: 0.5, rotation: 0, flipped: false });

export function newSlide(layoutId = 'full', style: Style = DEFAULT_STYLE): Slide {
  return { id: newId(), layoutId, layout: presetOf(layoutId).tree, style: { ...style }, frames: {}, leftovers: [] };
}

export function newProject(format: FormatId): Project {
  const now = Date.now();
  const name = new Date(now).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  return { id: newId(), name, format, slides: [newSlide()], createdAt: now, updatedAt: now, schemaVersion: SCHEMA_VERSION };
}

export const placementsInOrder = (slide: Slide): Placement[] =>
  frameIds(slide.layout).flatMap((id) => slide.frames[id] ?? []);

const mapSlide = (project: Project, slideId: string, change: (slide: Slide) => Slide): Project =>
  ({ ...project, slides: project.slides.map((slide) => (slide.id === slideId ? change(slide) : slide)) });

/** Puts leftovers into any empty frames. */
function settle(slide: Slide): Slide {
  const frames = { ...slide.frames };
  const leftovers = [...slide.leftovers];
  for (const id of frameIds(slide.layout)) {
    const next = frames[id] ? undefined : leftovers.shift();
    if (next) frames[id] = place(next);
  }
  return { ...slide, frames, leftovers };
}

function withLayout(slide: Slide, layoutId: string): Slide {
  const layout = presetOf(layoutId).tree;
  const ids = frameIds(layout);
  const items = placementsInOrder(slide);
  const frames: Record<string, Placement> = {};
  ids.forEach((id, i) => { const item = items[i]; if (item) frames[id] = item; });
  const extra = items.slice(ids.length).map((item) => item.mediaId);
  return settle({ ...slide, layoutId, layout, frames, leftovers: [...extra, ...slide.leftovers] });
}

export const setLayout = (project: Project, slideId: string, layoutId: string): Project =>
  mapSlide(project, slideId, (slide) => withLayout(slide, layoutId));

/** Deals all photos and videos out again, in order, over slides that share one layout. */
export function layoutForAll(project: Project, layoutId: string): Project {
  const items = project.slides.flatMap((slide) => [...placementsInOrder(slide), ...slide.leftovers.map(place)]);
  const layout = presetOf(layoutId).tree;
  const ids = frameIds(layout);
  const count = Math.min(MAX_SLIDES, Math.max(1, Math.ceil(items.length / ids.length)));
  const slides = Array.from({ length: count }, (_, i): Slide => {
    const base = project.slides[i] ?? newSlide(layoutId, project.slides.at(-1)?.style);
    const mine = items.slice(i * ids.length, (i + 1) * ids.length);
    const rest = i === count - 1 ? items.slice(count * ids.length).map((item) => item.mediaId) : [];
    return {
      ...base, layoutId, layout, leftovers: rest,
      frames: Object.fromEntries(mine.map((item, n) => [ids[n]!, item])),
    };
  });
  return { ...project, slides };
}

/**
 * Fills empty frames in order, starting at `from`, then adds slides like the last one used.
 * Anything past the slide limit waits in the last slide's leftovers.
 */
export function addMedia(project: Project, mediaIds: string[], from?: { slideId: string; frameId?: string }): Project {
  const queue = [...mediaIds];
  const startSlide = Math.max(0, project.slides.findIndex((slide) => slide.id === from?.slideId));
  const slides = project.slides.map((slide, i) => {
    if (i < startSlide) return slide;
    const ids = frameIds(slide.layout);
    const first = i === startSlide && from?.frameId ? Math.max(0, ids.indexOf(from.frameId)) : 0;
    const frames = { ...slide.frames };
    for (const id of [...ids.slice(first), ...ids.slice(0, first)]) {
      if (!frames[id] && queue.length > 0) frames[id] = place(queue.shift()!);
    }
    return { ...slide, frames };
  });
  const model = slides[startSlide]!;
  while (queue.length > 0 && slides.length < MAX_SLIDES) {
    const slide = newSlide(model.layoutId, model.style);
    for (const id of frameIds(slide.layout)) {
      const next = queue.shift();
      if (next) slide.frames[id] = place(next);
    }
    slides.push(slide);
  }
  if (queue.length > 0) {
    const last = slides[slides.length - 1]!;
    slides[slides.length - 1] = { ...last, leftovers: [...last.leftovers, ...queue] };
  }
  return { ...project, slides };
}

export const setPlacement = (project: Project, slideId: string, frameId: string, placement: Placement): Project =>
  mapSlide(project, slideId, (slide) => ({ ...slide, frames: { ...slide.frames, [frameId]: placement } }));

export const clearFrame = (project: Project, slideId: string, frameId: string): Project =>
  mapSlide(project, slideId, (slide) => {
    const { [frameId]: _gone, ...frames } = slide.frames;
    return { ...slide, frames };
  });

export interface FrameRef { slideId: string; frameId: string }

export function swapFrames(project: Project, a: FrameRef, b: FrameRef): Project {
  const find = (ref: FrameRef) => project.slides.find((slide) => slide.id === ref.slideId)?.frames[ref.frameId];
  const [first, second] = [find(a), find(b)];
  // A crop made for one frame rarely suits another, so start again from a plain fit.
  const moved = (p: Placement): Placement => ({ ...p, zoom: 1, centerX: 0.5, centerY: 0.5 });
  let next = first ? setPlacement(project, b.slideId, b.frameId, moved(first)) : clearFrame(project, b.slideId, b.frameId);
  next = second ? setPlacement(next, a.slideId, a.frameId, moved(second)) : clearFrame(next, a.slideId, a.frameId);
  return next;
}

/** Puts a leftover into a frame. Whatever was there takes its place in the tray. */
export const useLeftover = (project: Project, slideId: string, index: number, frameId?: string): Project =>
  mapSlide(project, slideId, (slide) => {
    const mediaId = slide.leftovers[index];
    const target = frameId ?? frameIds(slide.layout).find((id) => !slide.frames[id]) ?? frameIds(slide.layout)[0];
    if (!mediaId || !target) return slide;
    const old = slide.frames[target];
    const leftovers = slide.leftovers.flatMap((id, i) => (i === index ? (old ? [old.mediaId] : []) : [id]));
    return { ...slide, leftovers, frames: { ...slide.frames, [target]: place(mediaId) } };
  });

export const setStyle = (project: Project, slideId: string, patch: Partial<Style>): Project =>
  mapSlide(project, slideId, (slide) => ({ ...slide, style: { ...slide.style, ...patch } }));

export const styleForAll = (project: Project, style: Style): Project =>
  ({ ...project, slides: project.slides.map((slide) => ({ ...slide, style: { ...style } })) });

export function insertSlide(project: Project, at: number, slide: Slide): Project {
  if (project.slides.length >= MAX_SLIDES) return project;
  return { ...project, slides: [...project.slides.slice(0, at), slide, ...project.slides.slice(at)] };
}

export const duplicateSlide = (slide: Slide): Slide => ({ ...structuredClone(slide), id: newId() });

export function removeSlide(project: Project, slideId: string): Project {
  const slides = project.slides.filter((slide) => slide.id !== slideId);
  return { ...project, slides: slides.length > 0 ? slides : [newSlide()] };
}

export function moveSlide(project: Project, slideId: string, by: number): Project {
  const from = project.slides.findIndex((slide) => slide.id === slideId);
  const to = from + by;
  if (from < 0 || to < 0 || to >= project.slides.length) return project;
  const slides = [...project.slides];
  slides.splice(to, 0, ...slides.splice(from, 1));
  return { ...project, slides };
}

export const mediaIdsIn = (project: Project): string[] => [
  ...project.slides.flatMap((slide) => [...Object.values(slide.frames).map((p) => p.mediaId), ...slide.leftovers]),
  ...(project.music?.mediaId ? [project.music.mediaId] : []),
];

export function setMusic(project: Project, music: Music | null): Project {
  const { music: _old, ...rest } = project;
  return music ? { ...rest, music } : rest;
}

/** Keeps the snippet inside the song. */
export function cutMusic(music: Music, patch: { start?: number; length?: number }): Music {
  const length = Math.min(patch.length ?? music.length, music.duration, MAX_SNIPPET);
  const start = Math.max(0, Math.min(patch.start ?? music.start, music.duration - length));
  return { ...music, start, length };
}
