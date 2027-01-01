import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HEART, sittingCat, sleepingCat, walkingCat, yarn } from '../art/cat';
import { garland, mug, potted } from '../art/props';
import { Px } from '../art/px';
import { ROOM_HEIGHT, room, type CatMood } from '../art/scene';
import { toCanvas } from '../art/textures';
import { useTheme } from '../core/theme';

/** Eight pictures a second suits pixel art and keeps the phone cool. */
const TICK = 125;
const still = matchMedia('(prefers-reduced-motion: reduce)');

interface PixelsProps {
  width: number;
  height: number;
  /** Screen pixels per art pixel. Always a whole number. */
  scale?: number;
  draw: (tick: number) => Px;
  className?: string;
  animate?: boolean;
}

/** Shows pixel art. It only moves while it can be seen. */
export function Pixels({ width, height, scale = 2, draw, className, animate = true }: PixelsProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tick = useRef(0);
  useLayoutEffect(() => { toCanvas(draw(tick.current), canvas.current!); }, [draw]);
  useEffect(() => {
    if (!animate) return;
    let timer = 0;
    let visible = true;
    const run = () => {
      clearInterval(timer);
      if (!visible || document.hidden || still.matches) return;
      timer = window.setInterval(() => { tick.current++; toCanvas(draw(tick.current), canvas.current!); }, TICK);
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; run(); });
    observer.observe(canvas.current!);
    document.addEventListener('visibilitychange', run);
    still.addEventListener('change', run);
    run();
    return () => {
      clearInterval(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', run);
      still.removeEventListener('change', run);
    };
  }, [draw, animate]);
  return <canvas ref={canvas} className={`pixels${className ? ` ${className}` : ''}`} aria-hidden="true" style={{ width: width * scale, height: height * scale }} />;
}

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(box.current!.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return [box, width];
}

/** A mood that wears off again. */
function useMood(rest: CatMood): [CatMood, () => void] {
  const [mood, setMood] = useState<CatMood | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [mood ?? rest, () => {
    clearTimeout(timer.current);
    setMood('happy');
    timer.current = window.setTimeout(() => setMood(null), 2200);
  }];
}

export function Cabin() {
  const theme = useTheme();
  const [box, width] = useWidth();
  const [mood, pet] = useMood('asleep');
  const [watching, petWatcher] = useMood('awake');
  const scale = width >= 900 ? 3 : 2;
  const art = Math.ceil(width / scale);
  const scene = useMemo(() => (art > 0 ? room(art, theme === 'night') : null), [art, theme]);
  const draw = useMemo(() => (scene ? (tick: number) => scene.frame(tick, mood, watching) : null), [scene, mood, watching]);
  return (
    <div className="cabin" ref={box} style={{ height: ROOM_HEIGHT * scale }}>
      {scene && draw && (
        <>
          <Pixels width={art} height={ROOM_HEIGHT} scale={scale} draw={draw} />
          <button type="button" className="pet" aria-label="Pet the cat" onClick={pet}
            style={{ left: scene.cat.x * scale, top: scene.cat.y * scale, width: scene.cat.width * scale, height: scene.cat.height * scale }} />
          <button type="button" className="pet" aria-label="Pet the other cat" onClick={petWatcher}
            style={{ left: scene.watcher.x * scale, top: scene.watcher.y * scale, width: scene.watcher.width * scale, height: scene.watcher.height * scale }} />
        </>
      )}
    </div>
  );
}

export function Lights() {
  const [box, width] = useWidth();
  const art = Math.ceil(width / 2);
  const draw = useMemo(() => (tick: number) => { const p = new Px(Math.max(1, art), 15); garland(p, 0, tick, 44, 6); return p; }, [art]);
  return <div className="lights" ref={box}>{art > 0 && <Pixels width={art} height={15} draw={draw} />}</div>;
}

/** Naps next to the slides. Wide awake as long as there is nothing to lie next to. */
export function ShelfCat({ awake }: { awake: boolean }) {
  const [mood, pet] = useMood(awake ? 'awake' : 'asleep');
  const draw = useMemo(() => (tick: number) => {
    const p = new Px(46, 36);
    p.draw(sleepingCat(Math.floor(tick / 8) % 2 ? 1 : 0, mood !== 'asleep'), 0, 7);
    if (mood === 'happy') p.grid(22, 1 + (tick % 2), HEART, { '#': '#E8655A' });
    return p;
  }, [mood]);
  return <button type="button" className="shelf-cat" aria-label="Pet the cat" onClick={pet}><Pixels width={46} height={36} draw={draw} /></button>;
}

const PLANTS = { bush: [22, 24], cactus: [14, 20], tulip: [16, 25], trail: [20, 22] } as const;
export function Plant({ kind }: { kind: keyof typeof PLANTS }) {
  const draw = useMemo(() => () => potted(kind), [kind]);
  const [width, height] = PLANTS[kind];
  return <Pixels width={width} height={height} draw={draw} className="plant" animate={false} />;
}

const drawMug = (tick: number) => mug(tick);
export const Mug = () => <Pixels width={13} height={12} draw={drawMug} className="plant" />;

/** The cat follows the yarn from left to right as the export moves on. */
export function ChasingCat({ fraction }: { fraction: number }) {
  const [box, width] = useWidth();
  const art = Math.floor(width / 2);
  const latest = useRef(fraction);
  latest.current = fraction;
  const draw = useMemo(() => (tick: number) => {
    const p = new Px(Math.max(1, art), 34);
    const x = Math.round((art - 66) * latest.current);
    p.draw(walkingCat((tick % 4) as 0), x, 2);
    p.draw(yarn((tick % 4) as 0), x + 49, 17 - (tick % 4 === 1 ? 2 : 0));
    return p;
  }, [art]);
  return <div className="chase" ref={box}>{art > 0 && <Pixels width={art} height={34} draw={draw} />}</div>;
}

const drawParty = (tick: number) => {
  const p = new Px(120, 50);
  p.draw(sittingCat(([0, 1, 2, 1] as const)[Math.floor(tick / 2) % 4]!, 'happy'), 41, 10 - (tick < 8 && tick % 2 ? 3 : 0));
  // One short burst, then only the cat stays.
  for (let i = 0; i < 9 && tick < 8; i++) {
    const age = tick + (i % 3);
    const x = 60 + Math.cos(i * 2.1) * (22 + age * 2);
    const y = 26 - age * 1.6 + Math.sin(i * 1.3) * 12;
    if (i % 3 === 0) p.grid(x, y, HEART, { '#': '#E8655A' });
    else p.rect(x, y, 2, 2, i % 2 ? '#FFD27A' : '#F29A38');
  }
  return p;
};
export const HappyCat = () => <Pixels width={120} height={50} draw={drawParty} className="party" />;
