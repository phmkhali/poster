import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  MAX_SLIDES, MAX_ZOOM, addMedia, clearFrame, duplicateSlide, formatOf, insertSlide, newSlide, place, setPlacement,
  useLeftover as withLeftover, type FormatId, type FrameRef, type Placement, type Project,
} from '../core/model';
import { closeProject, edit, renameProject, endSlide, getState, importFiles, library, redo, slide as slideEdit, undo, useStore } from '../core/store';
import { fitMedia, layoutFrames } from '../core/geometry';
import { playMusic, toggleMusic, usePlayer } from '../media/music';
import { Lights, Plant, ShelfSheep } from './Art';
import { ExportSheet } from './ExportSheet';
import { Icons } from './icons';
import { MusicPanel, MusicSearch } from './MusicPanel';
import { NameField } from './NameField';
import { FormatPicker, LayoutPanel, SlidePanel, StylePanel } from './Panels';
import { Preview } from './Preview';
import { SlideView } from './SlideView';
import { useStripGestures } from './useStripGestures';

type Panel = 'layout' | 'style' | 'slide' | 'format' | 'music';
type Target = { slideId: string; frameId?: string; replace?: boolean };

const mediaFiles = (list: FileList | null | undefined) =>
  [...(list ?? [])].filter((file) => /^(image|video)\//.test(file.type) || /\.(heic|heif|mov|mp4|m4v)$/i.test(file.name));

const frameOn = (ref: FrameRef | null | undefined, slideId: string) => (ref?.slideId === slideId ? ref.frameId : undefined);

export function Editor() {
  const { project, canUndo, canRedo, saving, adding } = useStore() as ReturnType<typeof useStore> & { project: Project };
  const size = formatOf(project.format);
  const [active, setActive] = useState(0);
  const [selected, setSelected] = useState<FrameRef | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [overlay, setOverlay] = useState<'preview' | 'export' | 'music' | null>(null);
  const player = usePlayer();
  const [dropping, setDropping] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef<Target | null>(null);
  const lastTap = useRef({ at: 0, key: '' });
  const [area, setArea] = useState({ width: 0, height: 0 });

  const index = Math.min(active, project.slides.length - 1);
  const slide = project.slides[index]!;
  // Leave the edge of the neighbouring slide in view, so it always reads as one strip.
  const scale = Math.min((area.height - 56) / size.height, (area.width * (size.width > size.height ? 0.92 : 0.8)) / size.width);
  const slideWidth = size.width * scale;
  const lift = useStripGestures(strip, selected, scale);

  const chosen = selected && project.slides.find((s) => s.id === selected.slideId);
  const placement = selected && chosen?.frames[selected.frameId];
  const media = placement && library.get(placement.mediaId);
  const frame = chosen && layoutFrames(chosen.layout, size, chosen.style).find((f) => f.id === selected.frameId);

  useLayoutEffect(() => {
    const element = stage.current!;
    const measure = () => setArea({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { music } = project;
  const songUrl = music?.mediaId && library.get(music.mediaId)?.videoUrl;
  const song = music && `${music.trackId ?? ''}${music.mediaId ?? ''}`;
  const playing = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (playing.current !== song) { playing.current = song; playMusic(music, songUrl); return; }
    // The snippet itself moved. Wait until the drag is over, then play it from its new beginning.
    const timer = setTimeout(() => playMusic(music, songUrl), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line
  }, [song, songUrl, music?.start, music?.length]);
  useEffect(() => () => { playing.current = undefined; playMusic(undefined); }, []);

  const goTo = useCallback((to: number, smooth = true) => {
    setActive(to);
    // Wait for a new or moved slide to be on the page.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const node = strip.current?.querySelectorAll('.strip-slide')[to];
      node?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: smooth ? 'smooth' : 'instant' });
    }));
  }, []);

  // Keep the same slide in the middle when the size changes, for example when a panel opens.
  useLayoutEffect(() => {
    if (strip.current && slideWidth > 0) strip.current.scrollLeft = index * slideWidth;
    // Only when the size changes, not on every slide change.
    // eslint-disable-next-line
  }, [slideWidth]);

  const onScroll = () => {
    if (slideWidth <= 0) return;
    const at = Math.round(strip.current!.scrollLeft / slideWidth);
    setActive(Math.max(0, Math.min(project.slides.length - 1, at)));
  };

  const pick = (to: Target) => {
    target.current = to;
    const input = picker.current!;
    input.multiple = !to.replace;
    input.click();
  };

  const add = useCallback(async (files: File[], to: Target) => {
    const ids = await importFiles(files);
    if (ids.length === 0) return;
    if (to.replace && to.frameId) {
      edit((p) => setPlacement(p, to.slideId, to.frameId!, place(ids[0]!)));
      return;
    }
    edit((p) => addMedia(p, ids, to.frameId ? { slideId: to.slideId, frameId: to.frameId } : { slideId: to.slideId }));
  }, []);

  const onPicked = () => {
    const input = picker.current!;
    const files = mediaFiles(input.files);
    input.value = '';
    if (files.length > 0 && target.current) void add(files, target.current);
  };

  const change = (next: Partial<Placement>) => {
    if (selected && placement) edit((p) => setPlacement(p, selected.slideId, selected.frameId, { ...placement, ...next }));
  };

  const onStripClick = (event: React.MouseEvent) => {
    const button = (event.target as Element).closest<HTMLElement>('button[data-frame]');
    if (!button) { if (!(event.target as Element).closest('button')) setSelected(null); return; }
    const ref = { slideId: button.dataset.slide!, frameId: button.dataset.frame! };
    const filled = project.slides.find((s) => s.id === ref.slideId)?.frames[ref.frameId];
    if (!filled) { setSelected(null); pick(ref); return; }
    const key = `${ref.slideId}/${ref.frameId}`;
    if (lastTap.current.key === key && event.timeStamp - lastTap.current.at < 300) {
      edit((p) => setPlacement(p, ref.slideId, ref.frameId, { ...filled, zoom: 1, centerX: 0.5, centerY: 0.5 }));
    }
    lastTap.current = { at: event.timeStamp, key };
    setSelected(ref);
    setPanel(null);
    const at = project.slides.findIndex((s) => s.id === ref.slideId);
    if (at !== index) goTo(at);
  };

  useEffect(() => {
    if (overlay) return;
    const onKey = (event: KeyboardEvent) => {
      const command = event.metaKey || event.ctrlKey;
      const typing = event.target instanceof HTMLInputElement && event.target.type !== 'range';
      if (typing) return;
      const key = event.key.toLowerCase();
      if (command && key === 'z') { event.preventDefault(); (event.shiftKey ? redo : undo)(); }
      else if (command && key === 'e') { event.preventDefault(); setOverlay('export'); }
      else if (command && key === 'd') {
        event.preventDefault();
        if (getState().project!.slides.length < MAX_SLIDES) { edit((p) => insertSlide(p, index + 1, duplicateSlide(p.slides[index]!))); goTo(index + 1); }
      } else if (command) return;
      else if ((key === 'delete' || key === 'backspace') && selected) { edit((p) => clearFrame(p, selected.slideId, selected.frameId)); setSelected(null); }
      else if (key === 'escape') { setSelected(null); setPanel(null); }
      else if (event.target instanceof HTMLInputElement) return;
      else if (key === ' ' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); setOverlay('preview'); }
      else if (key === 'arrowright') { event.preventDefault(); goTo(Math.min(getState().project!.slides.length - 1, index + 1)); }
      else if (key === 'arrowleft') { event.preventDefault(); goTo(Math.max(0, index - 1)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay, index, selected, goTo]);

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDropping(false);
    const files = mediaFiles(event.dataTransfer.files);
    if (files.length === 0) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-frame]');
    void add(files, hit ? { slideId: hit.dataset.slide!, frameId: hit.dataset.frame! } : { slideId: slide.id });
  };

  const toggle = (next: Panel) => { setSelected(null); setPanel((now) => (now === next ? null : next)); };
  const empty = project.slides.every((s) => Object.keys(s.frames).length === 0);
  const soft = media && placement && frame && fitMedia(placement, media, frame).scale > 1.6;
  const tool = (name: Panel, label: string, icon: React.ReactNode) => (
    <button type="button" className="tool" aria-pressed={panel === name} onClick={() => toggle(name)}>{icon}{label}</button>
  );

  return (
    <div className="editor" onDragOver={(event) => { event.preventDefault(); setDropping(true); }}
      onDragLeave={(event) => { if (!event.relatedTarget) setDropping(false); }} onDrop={onDrop}>
      <header className="bar">
        <button type="button" className="icon" aria-label="Back to your carousels" disabled={!!adding} onClick={closeProject}><Icons.back /></button>
        <button type="button" className="pill" aria-pressed={panel === 'format'} aria-label={`Format ${project.format}`} onClick={() => toggle('format')}>{project.format}</button>
        <span className="bar-name"><NameField name={project.name} onRename={(name) => renameProject(project.id, name)} /></span>
        <span className={`saved${saving === 'failed' ? ' failed' : ''}`} role="status">{adding ? '' : saving === 'failed' ? 'Not saved' : saving === 'saved' ? 'Saved' : ''}</span>
        {music && (
          <button type="button" className="icon mute" aria-label={player.muted || player.blocked ? 'Turn music on' : 'Mute music'} onClick={toggleMusic}>
            {player.muted || player.blocked ? <Icons.mute /> : <Icons.sound />}
          </button>
        )}
        <button type="button" className="icon" aria-label="Undo" disabled={!canUndo} onClick={undo}><Icons.undo /></button>
        <button type="button" className="icon" aria-label="Redo" disabled={!canRedo} onClick={redo}><Icons.redo /></button>
        <button type="button" className="pill primary" disabled={empty || !!adding} onClick={() => { setSelected(null); setPanel(null); setOverlay('export'); }}>Export</button>
      </header>

      <div className={`stage${dropping ? ' dropping' : ''}`} ref={stage}>
        <Lights />
        <div className="strip" ref={strip} onScroll={onScroll} onClick={onStripClick}
          style={{ paddingInline: Math.max(0, (area.width - slideWidth) / 2) }}>
          {area.width > 0 && project.slides.map((s, i) => (
            <div key={s.id} className="strip-slide" aria-label={`Slide ${i + 1} of ${project.slides.length}`} role="group">
              <SlideView slide={s} size={size} scale={scale} small={Math.abs(i - index) > 2}
                playing={i === index && !overlay} editable
                selectedFrame={frameOn(selected, s.id)} liftedFrame={frameOn(lift?.from, s.id)} overFrame={frameOn(lift?.over, s.id)} />
            </div>
          ))}
          {project.slides.length < MAX_SLIDES && (
            <button type="button" className="next-slide" aria-label="Add a slide" style={{ height: size.height * scale }}
              onClick={() => { edit((p) => insertSlide(p, p.slides.length, newSlide(slide.layoutId, slide.style))); goTo(project.slides.length); }}><Icons.add /></button>
          )}
        </div>
        {adding && (
          <div className="adding" role="status">
            <span>Adding {adding.done + 1} of {adding.total}</span>
            <progress max={adding.total} value={adding.done} />
          </div>
        )}
      </div>

      <div className="ledge">
      <Plant kind="tulip" />
      <nav className="thumbs" aria-label="Slides">
        {project.slides.map((s, i) => (
          <button key={s.id} type="button" className="thumb" aria-label={`Go to slide ${i + 1}`} aria-current={i === index}
            ref={(node) => { if (i === index) node?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }} onClick={() => goTo(i)}>
            <SlideView slide={s} size={size} scale={44 / size.height} small />
          </button>
        ))}
      </nav>
      <ShelfSheep awake={empty} />
      </div>

      {slide.leftovers.length > 0 && (
        <div className="leftovers">
          <span>Leftovers</span>
          {slide.leftovers.map((id, i) => {
            const item = library.get(id);
            return item && (
              <button key={`${id}${i}`} type="button" aria-label={`Use leftover ${i + 1}`}
                onClick={() => edit((p) => withLeftover(p, slide.id, i, selected?.slideId === slide.id ? selected.frameId : undefined))}>
                <img src={item.thumbUrl} alt="" />
              </button>
            );
          })}
        </div>
      )}

      <div className="dock">
        {selected && placement && media ? (
          <>
            <div className="panel panel-crop">
              <label className="slider"><span>Zoom</span>
                <input type="range" min={1} max={MAX_ZOOM} step={0.02} value={placement.zoom}
                  onChange={(event) => { const zoom = Number(event.target.value); slideEdit((p) => setPlacement(p, selected.slideId, selected.frameId, { ...placement, zoom })); }}
                  onPointerUp={endSlide} onPointerCancel={endSlide} onKeyUp={endSlide} onBlur={endSlide} />
              </label>
              <p className="hint">{soft ? 'This close, the picture may look blurry.' : 'Drag to move. Pinch to zoom. Hold to swap.'}</p>
            </div>
            <div className="tools">
              <button type="button" className="tool" onClick={() => pick({ ...selected, replace: true })}><Icons.replace />Replace</button>
              <button type="button" className="tool" onClick={() => change({ rotation: ((placement.rotation + 90) % 360) as Placement['rotation'], centerX: 0.5, centerY: 0.5 })}><Icons.rotate />Rotate</button>
              <button type="button" className="tool" onClick={() => change({ flipped: !placement.flipped, centerX: 1 - placement.centerX })}><Icons.flip />Flip</button>
              <button type="button" className="tool" onClick={() => { edit((p) => clearFrame(p, selected.slideId, selected.frameId)); setSelected(null); }}><Icons.trash />Remove</button>
              <button type="button" className="tool" onClick={() => setSelected(null)}><Icons.check />Done</button>
            </div>
          </>
        ) : (
          <>
            {panel && (
              <div className={`panel panel-${panel}`} key={panel}>
                {panel === 'layout' && <LayoutPanel project={project} slide={slide} />}
                {panel === 'style' && <StylePanel project={project} slide={slide} />}
                {panel === 'music' && music && <MusicPanel music={music} onChange={() => setOverlay('music')} onRemove={() => setPanel(null)} />}
                {panel === 'slide' && <SlidePanel project={project} index={index} goTo={goTo} />}
                {panel === 'format' && <FormatPicker value={project.format} onPick={(format: FormatId) => edit((p) => (p.format === format ? p : { ...p, format }))} />}
              </div>
            )}
            <div className="tools">
              {tool('layout', 'Layout', <Icons.layout />)}
              {tool('style', 'Style', <Icons.style />)}
              <button type="button" className="tool tool-add" disabled={!!adding} aria-label="Add photos and videos" onClick={() => pick({ slideId: slide.id })}><span><Icons.add /></span></button>
              {tool('slide', 'Slide', <Icons.slides />)}
              <button type="button" className="tool" aria-pressed={panel === 'music'} onClick={() => (music ? toggle('music') : setOverlay('music'))}><Icons.music />Music</button>
              <button type="button" className="tool" disabled={empty} onClick={() => { setPanel(null); setOverlay('preview'); }}><Icons.play />Preview</button>
            </div>
          </>
        )}
      </div>

      <input ref={picker} type="file" accept="image/*,video/*" multiple hidden onChange={onPicked} data-testid="picker" />
      {lift && <Ghost refTo={lift.from} project={project} x={lift.x} y={lift.y} />}
      {overlay === 'preview' && <Preview project={project} start={index} onClose={() => setOverlay(null)} />}
      {overlay === 'music' && <MusicSearch onClose={() => setOverlay(null)} onPicked={() => { setOverlay(null); setSelected(null); setPanel('music'); }} />}
      {overlay === 'export' && <ExportSheet project={project} onClose={() => setOverlay(null)} />}
    </div>
  );
}

function Ghost({ refTo, project, x, y }: { refTo: FrameRef; project: Project; x: number; y: number }) {
  const placement = project.slides.find((s) => s.id === refTo.slideId)?.frames[refTo.frameId];
  const media = placement && library.get(placement.mediaId);
  return media ? <img className="ghost" src={media.thumbUrl} alt="" style={{ left: x, top: y }} /> : null;
}
