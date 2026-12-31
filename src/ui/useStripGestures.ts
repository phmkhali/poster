import { useEffect, useRef, useState, type RefObject } from 'react';
import { layoutFrames, panPlacement, zoomPlacement } from '../core/geometry';
import { formatOf, setPlacement, swapFrames, type FrameRef, type Placement } from '../core/model';
import { edit, endSlide, getState, library, slide as slideEdit } from '../core/store';

const HOLD_MS = 350;
const MOVE_PX = 8;
const EDGE_PX = 48;

export interface Lift { from: FrameRef; over: FrameRef | null; x: number; y: number }

interface Touch { x: number; y: number }

const sameFrame = (a: FrameRef | null, b: FrameRef | null) => !!a && !!b && a.slideId === b.slideId && a.frameId === b.frameId;

function frameAt(x: number, y: number): FrameRef | null {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-frame]');
  return element ? { slideId: element.dataset.slide!, frameId: element.dataset.frame! } : null;
}

function details(ref: FrameRef) {
  const { project } = getState();
  const slide = project?.slides.find((s) => s.id === ref.slideId);
  const placement = slide?.frames[ref.frameId];
  const media = placement && library.get(placement.mediaId);
  const frame = project && slide && layoutFrames(slide.layout, formatOf(project.format), slide.style).find((f) => f.id === ref.frameId);
  return placement && media && frame ? { placement, media, frame } : null;
}

/**
 * Drag a selected picture to move it inside its frame, pinch or scroll to zoom, and press and
 * hold (or drag with a mouse) to lift a picture and swap it with another.
 */
export function useStripGestures(strip: RefObject<HTMLElement | null>, selected: FrameRef | null, scale: number) {
  const [lift, setLift] = useState<Lift | null>(null);
  const latest = useRef({ selected, scale });
  latest.current = { selected, scale };

  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const touches = new Map<number, Touch>();
    let from: FrameRef | null = null;
    let origin: Touch = { x: 0, y: 0 };
    let mode: 'idle' | 'waiting' | 'crop' | 'lift' = 'idle';
    let hold = 0;
    let scroll = 0;
    let wheelEnd = 0;
    let current: Lift | null = null;
    let blockClick = false;

    const crop = (change: (placement: Placement, box: NonNullable<ReturnType<typeof details>>) => Placement) => {
      const ref = from ?? latest.current.selected;
      const box = ref && details(ref);
      if (ref && box) slideEdit((project) => setPlacement(project, ref.slideId, ref.frameId, change(box.placement, box)));
    };
    const showLift = (next: Lift | null) => { current = next; setLift(next); };

    const startLift = (x: number, y: number) => {
      if (!from || !details(from)) return;
      mode = 'lift';
      blockClick = true;
      element.classList.add('lifting');
      showLift({ from, over: null, x, y });
      const step = () => {
        if (current) {
          const box = element.getBoundingClientRect();
          if (current.x < box.left + EDGE_PX) element.scrollLeft -= 9;
          if (current.x > box.right - EDGE_PX) element.scrollLeft += 9;
          scroll = requestAnimationFrame(step);
        }
      };
      scroll = requestAnimationFrame(step);
    };

    const stop = () => {
      clearTimeout(hold);
      cancelAnimationFrame(scroll);
      if (mode === 'crop') endSlide();
      element.classList.remove('lifting');
      showLift(null);
      mode = 'idle';
      from = null;
      touches.clear();
    };

    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (touches.size === 0) blockClick = false;
      const target = (event.target as Element).closest<HTMLElement>('[data-frame]');
      if (!target) return;
      const ref = { slideId: target.dataset.slide!, frameId: target.dataset.frame! };
      if (touches.size > 0 && !(sameFrame(ref, from) && sameFrame(ref, latest.current.selected))) return;
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size > 1) { clearTimeout(hold); mode = 'crop'; blockClick = true; return; }
      from = ref;
      origin = { x: event.clientX, y: event.clientY };
      mode = 'waiting';
      if (!details(ref)) return;
      if ('grip' in target.dataset) startLift(event.clientX, event.clientY);
      else hold = window.setTimeout(() => startLift(origin.x, origin.y), HOLD_MS);
    };

    const move = (event: PointerEvent) => {
      const before = touches.get(event.pointerId);
      if (!before || !from) return;
      const now = { x: event.clientX, y: event.clientY };
      if (mode === 'waiting') {
        if (Math.hypot(now.x - origin.x, now.y - origin.y) < MOVE_PX) return;
        clearTimeout(hold);
        if (sameFrame(from, latest.current.selected)) { mode = 'crop'; blockClick = true; }
        else if (event.pointerType === 'mouse' && details(from)) startLift(now.x, now.y);
        else return; // The strip scrolls.
      }
      if (mode === 'lift') {
        const over = frameAt(now.x, now.y);
        showLift({ from, over: sameFrame(over, from) ? null : over, ...now });
      }
      if (mode === 'crop') {
        const { scale } = latest.current;
        if (touches.size === 1) {
          crop((p, { media, frame }) => panPlacement(p, media, frame, (now.x - before.x) / scale, (now.y - before.y) / scale));
        } else {
          const other = [...touches].find(([id]) => id !== event.pointerId)![1];
          const node = element.querySelector(`button[data-slide="${from.slideId}"][data-frame="${from.frameId}"]`);
          const box = node!.getBoundingClientRect();
          const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
          crop((p, { media, frame }) => {
            const moved = panPlacement(p, media, frame, (now.x - before.x) / 2 / scale, (now.y - before.y) / 2 / scale);
            return zoomPlacement(moved, media, frame, factor, ((now.x + other.x) / 2 - box.left) / scale, ((now.y + other.y) / 2 - box.top) / scale);
          });
        }
      }
      touches.set(event.pointerId, now);
    };

    const up = (event: PointerEvent) => {
      if (!touches.delete(event.pointerId)) return;
      if (mode === 'crop' && touches.size > 0) return;
      if (mode === 'lift' && current?.over && event.type === 'pointerup') {
        const { from: a, over: b } = current;
        edit((project) => swapFrames(project, a, b!));
      }
      stop();
    };

    // Without this the browser would start scrolling and cancel the drag.
    const touchMove = (event: TouchEvent) => { if (mode === 'lift' || mode === 'crop') event.preventDefault(); };
    const click = (event: MouseEvent) => {
      if (blockClick) { event.stopPropagation(); event.preventDefault(); blockClick = false; }
    };
    const wheel = (event: WheelEvent) => {
      const ref = latest.current.selected;
      const node = (event.target as Element).closest<HTMLElement>('button[data-frame]');
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (!ref || !node || node.dataset.slide !== ref.slideId || node.dataset.frame !== ref.frameId) {
        // A plain mouse wheel only turns up and down, so let it move along the strip.
        element.scrollLeft += event.deltaY;
        event.preventDefault();
        return;
      }
      event.preventDefault();
      const box = node.getBoundingClientRect();
      const { scale } = latest.current;
      crop((p, { media, frame }) => zoomPlacement(p, media, frame, Math.exp(-event.deltaY * 0.004), (event.clientX - box.left) / scale, (event.clientY - box.top) / scale));
      clearTimeout(wheelEnd);
      wheelEnd = window.setTimeout(endSlide, 300);
    };
    const menu = (event: Event) => event.preventDefault();

    element.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    element.addEventListener('touchmove', touchMove, { passive: false });
    element.addEventListener('click', click, { capture: true });
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('contextmenu', menu);
    element.addEventListener('dragstart', menu);
    return () => {
      stop();
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      element.removeEventListener('touchmove', touchMove);
      element.removeEventListener('click', click, { capture: true });
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('contextmenu', menu);
      element.removeEventListener('dragstart', menu);
    };
  }, [strip]);

  return lift;
}
