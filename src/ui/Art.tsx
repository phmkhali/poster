import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BOWL, LAMB, LYING, Sheep, bowl, trotting } from '../art/sheep';
import { garland, mug, potted } from '../art/props';
import { Px } from '../art/px';
import { ROOM_HEIGHT, room } from '../art/scene';
import { toCanvas } from '../art/textures';
import { useTheme } from '../core/theme';

/** Eight pictures a second suits pixel art and keeps the phone cool. */
const TICK = 125;
/** Running and jumping need more of them. */
const QUICK = 80;
/** How long a petted sheep stays happy. */
const HAPPY = 2300;
const still = matchMedia('(prefers-reduced-motion: reduce)');

interface PixelsProps {
  width: number;
  height: number;
  /** Screen pixels per art pixel. Always a whole number. */
  scale?: number;
  draw: (tick: number) => Px;
  className?: string;
  animate?: boolean;
  /** Milliseconds per picture. */
  every?: number;
}

/** Shows pixel art. It only moves while it can be seen. */
export function Pixels({ width, height, scale = 2, draw, className, animate = true, every = TICK }: PixelsProps) {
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
      timer = window.setInterval(() => { tick.current++; toCanvas(draw(tick.current), canvas.current!); }, every);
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
  }, [draw, animate, every]);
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

/** One sheep and its mood. Petting makes it happy for a while, and petting again starts over. */
function useSheep(rest: 'bowl' | 'asleep' | 'awake'): { next: () => Sheep; pet: () => void; pets: number } {
  const [pets, setPets] = useState(0);
  const until = useRef(0);
  const last = useRef(0);
  const sheep = useMemo(() => new Sheep(rest), [rest]);
  const next = useMemo(() => () => {
    const now = performance.now();
    // Redraws between two pictures, such as after a resize, must not speed anything up.
    if (now - last.current > TICK / 2) { last.current = now; sheep.next(now < until.current, still.matches); }
    return sheep;
  }, [sheep]);
  useEffect(() => {
    if (!pets) return;
    // Without animation nothing else would notice that the mood is over.
    const timer = setTimeout(() => setPets(0), HAPPY + 50);
    return () => clearTimeout(timer);
  }, [pets]);
  return {
    next, pets,
    pet: () => {
      until.current = performance.now() + HAPPY;
      last.current = 0;
      sheep.pet();
      setPets((n) => n + 1);
    },
  };
}

export function Cabin() {
  const theme = useTheme();
  const [box, width] = useWidth();
  const { next, pet, pets } = useSheep('bowl');
  const scale = width >= 900 ? 3 : 2;
  const art = Math.ceil(width / scale);
  const scene = useMemo(() => (art > 0 ? room(art, theme === 'night') : null), [art, theme]);
  const draw = useMemo(() => (scene ? (tick: number) => scene.frame(tick, next()) : null), [scene, next, pets]);
  return (
    <div className="cabin" ref={box} style={{ height: ROOM_HEIGHT * scale }}>
      {scene && draw && (
        <>
          <Pixels width={art} height={ROOM_HEIGHT} scale={scale} draw={draw} />
          <button type="button" className="pet" aria-label="Pet the sheep" onClick={pet}
            style={{ left: scene.sheep.x * scale, top: scene.sheep.y * scale, width: scene.sheep.width * scale, height: scene.sheep.height * scale }} />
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

const SHELF = 44;
/** Naps next to the slides. Wide awake as long as there is nothing to lie next to. */
export function ShelfSheep({ awake }: { awake: boolean }) {
  const { next, pet, pets } = useSheep(awake ? 'awake' : 'asleep');
  const draw = useMemo(() => () => {
    const sheep = next();
    const p = new Px(LYING.width, SHELF);
    p.draw(sheep.lying(), 0, SHELF - LYING.height, true);
    sheep.hearts(p, 34, 9);
    return p;
  }, [next, pets]);
  return <button type="button" className="shelf-sheep" aria-label="Pet the sheep" onClick={pet}><Pixels width={LYING.width} height={SHELF} draw={draw} /></button>;
}

const PLANTS = { bush: [22, 24], cactus: [14, 20], tulip: [16, 25], trail: [20, 22] } as const;
export function Plant({ kind }: { kind: keyof typeof PLANTS }) {
  const draw = useMemo(() => () => potted(kind), [kind]);
  const [width, height] = PLANTS[kind];
  return <Pixels width={width} height={height} draw={draw} className="plant" animate={false} />;
}

const drawMug = (tick: number) => mug(tick);
export const Mug = () => <Pixels width={13} height={12} draw={drawMug} className="plant" />;

/** The sheep trots to its bowl as the export moves on, and gets there when everything is done. */
export function TrottingSheep({ fraction }: { fraction: number }) {
  const [box, width] = useWidth();
  const art = Math.floor(width / 2);
  const latest = useRef(fraction);
  latest.current = fraction;
  const at = useRef(-1);
  const draw = useMemo(() => (tick: number) => {
    const p = new Px(Math.max(1, art), LAMB.height);
    // Progress arrives in jumps, so the sheep catches up bit by bit.
    const goal = Math.max(0, art - 76) * latest.current;
    at.current = at.current < 0 || still.matches ? goal : at.current + Math.min(4, Math.max(-4, (goal - at.current) * 0.3));
    const bowlX = art - BOWL.width;
    p.draw(bowl('back'), bowlX, LAMB.height - BOWL.height).draw(trotting(tick), Math.round(at.current), 0).draw(bowl('front'), bowlX, LAMB.height - BOWL.height);
    return p;
  }, [art]);
  return <div className="chase" ref={box}>{art > 0 && <Pixels width={art} height={LAMB.height} draw={draw} every={QUICK} />}</div>;
}

const PARTY = { width: 130, height: 74 };
const SPARKS = ['#FFD27A', '#F29A38', '#FFF4DC'];
/** Hops for joy when an export is done, then goes back to its hay. */
export function HappySheep() {
  const draw = useMemo(() => {
    const sheep = new Sheep('bowl');
    for (let i = 0; i < 4; i++) sheep.next(true);
    sheep.pet();
    let drawn = -1;
    return (tick: number) => {
      const p = new Px(PARTY.width, PARTY.height);
      if (tick !== drawn) { drawn = tick; if (tick === 12) sheep.pet(); sheep.next(tick < 32, still.matches); }
      // Sparks burst out behind the sheep, slow down, and fall a little. All of it is over in under a second.
      for (let i = 0; i < 16 && tick > 1 && tick < 12 && !still.matches; i++) {
        const t = (tick - 1) / 10;
        const reach = (1 - (1 - t) ** 2) * (36 + (i % 3) * 9);
        const angle = i / 16 * Math.PI * 2 + 0.2;
        const size = t < 0.7 ? 2 : 1;
        p.rect(62 + Math.cos(angle) * reach, 42 + Math.sin(angle) * reach * 0.6 + t * t * 7, size, size, SPARKS[i % 3]!);
      }
      const x = 26;
      const y = PARTY.height - LAMB.height;
      p.draw(bowl('back'), x + 48, y + 45).draw(sheep.standing(), x, y - sheep.height).draw(bowl('front'), x + 48, y + 45);
      sheep.hearts(p, x + 18, y + 5);
      return p;
    };
  }, []);
  return <Pixels width={PARTY.width} height={PARTY.height} draw={draw} className="party" every={QUICK} />;
}
