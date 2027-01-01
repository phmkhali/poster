import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatOf, frameIds, type Project } from '../core/model';
import { library } from '../core/store';
import { holdMusic, restartMusic, toggleMusic, usePlayer } from '../media/music';
import { Icons } from './icons';
import { SlideView } from './SlideView';

/** The carousel as someone would swipe through it in a feed. */
export function Preview({ project, start, onClose }: { project: Project; start: number; onClose: () => void }) {
  const size = formatOf(project.format);
  const pages = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(start);
  const [sound, setSound] = useState(false);
  const [width, setWidth] = useState(0);
  const player = usePlayer();
  const silence = useCallback(() => setSound(false), []);

  useLayoutEffect(() => {
    const fit = () => setWidth(Math.min(window.innerWidth, 560, (window.innerHeight - 190) * size.width / size.height));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [size]);
  useLayoutEffect(() => { if (pages.current && width) pages.current.scrollLeft = start * width; }, [start, width]);

  // The song starts over, the way it would under the finished post.
  useEffect(() => { restartMusic(); return () => holdMusic('clip', false); }, []);
  // iOS may stop one sound when another begins, so a clip's own sound pauses the song.
  useEffect(() => holdMusic('clip', sound), [sound]);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') pages.current?.scrollBy({ left: width, behavior: 'smooth' });
      if (event.key === 'ArrowLeft') pages.current?.scrollBy({ left: -width, behavior: 'smooth' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, width]);

  const slide = project.slides[at];
  // The same choice as the export: the first clip that has sound.
  const speaker = slide && frameIds(slide.layout).find((id) => library.get(slide.frames[id]?.mediaId ?? '')?.hasSound);

  return (
    <div className="overlay preview" role="dialog" aria-modal="true" aria-label="Preview" ref={dialog} tabIndex={-1}>
      <header className="bar">
        <button type="button" className="icon" aria-label="Close preview" onClick={onClose}><Icons.close /></button>
        <span className="grow" />
        {project.music && (
          <button type="button" className="icon" aria-label={player.muted || player.blocked ? 'Turn music on' : 'Mute music'} onClick={() => { setSound(false); toggleMusic(); }}>
            {player.muted || player.blocked || sound ? <Icons.musicOff /> : <Icons.music />}
          </button>
        )}
        {speaker && (
          <button type="button" className="icon" aria-label={sound ? 'Turn clip sound off' : 'Turn clip sound on'} onClick={() => setSound(!sound)}>
            {sound ? <Icons.sound /> : <Icons.mute />}
          </button>
        )}
      </header>
      <div className="post" style={{ width }}>
        <div className="post-head"><span className="avatar" /><span className="line" /></div>
        <div className="pages" ref={pages} style={{ height: width * size.height / size.width }}
          onScroll={() => width && setAt(Math.max(0, Math.min(project.slides.length - 1, Math.round(pages.current!.scrollLeft / width))))}>
          {project.slides.map((s, i) => (
            <SlideView key={s.id} slide={s} size={size} scale={width / size.width} playing={i === at} small={Math.abs(i - at) > 2}
              soundFrame={sound && i === at ? speaker : undefined} onSilenced={silence} />
          ))}
        </div>
        {project.slides.length > 1 && <span className="count">{at + 1}/{project.slides.length}</span>}
        <div className="dots" aria-hidden="true">{project.slides.map((s, i) => <i key={s.id} className={i === at ? 'on' : ''} />)}</div>
      </div>
    </div>
  );
}
