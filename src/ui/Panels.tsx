import { layoutFrames } from '../core/geometry';
import {
  DEFAULT_STYLE, FORMATS, MAX_SLIDES, PRESETS, duplicateSlide, formatOf, insertSlide, layoutForAll, moveSlide,
  newSlide, removeSlide, setLayout, setStyle, styleForAll, type FormatId, type Project, type Slide, type Style,
} from '../core/model';
import { edit, endSlide, slide as slideEdit } from '../core/store';
import { Icons } from './icons';

const SWATCHES = ['#FFFFFF', '#FBF3E4', '#E9D8BC', '#C98F5B', '#6B3E26', '#1D1512', '#5E7B4A', '#3E5F78', '#5B3F63', '#E8B4A8'];

export function LayoutPanel({ project, slide }: { project: Project; slide: Slide }) {
  const { width, height } = formatOf(project.format);
  const box = 52 / Math.max(width, height);
  return (
    <>
      <div className="layouts" role="group" aria-label="Layouts">
        {PRESETS.filter((p) => !p.only || p.only.includes(project.format)).map((p) => (
          <button key={p.id} type="button" className="layout" title={p.name} aria-label={p.name} aria-pressed={slide.layoutId === p.id}
            onClick={() => edit((q) => setLayout(q, slide.id, p.id))}>
            <svg width={width * box} height={height * box} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <rect className="layout-page" width={width} height={height} rx="60" />
              {layoutFrames(p.tree, { width, height }, { ...DEFAULT_STYLE, gap: 0.05, margin: 0.06 }).map((f) => (
                <rect key={f.id} className="layout-frame" x={f.x} y={f.y} width={f.width} height={f.height} rx="36" />
              ))}
            </svg>
          </button>
        ))}
      </div>
      {project.slides.length > 1 || slide.leftovers.length > 0 ? (
        <button type="button" className="quiet" onClick={() => edit((q) => layoutForAll(q, slide.layoutId))}>Use this layout on every slide</button>
      ) : null}
    </>
  );
}

function Slider({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (value: number) => void }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={0} max={max} step={max / 40} value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={endSlide} onPointerCancel={endSlide} onKeyUp={endSlide} onBlur={endSlide} />
    </label>
  );
}

export function StylePanel({ project, slide }: { project: Project; slide: Slide }) {
  const change = (patch: Partial<Style>) => slideEdit((p) => setStyle(p, slide.id, patch));
  const { style } = slide;
  return (
    <>
      <Slider label="Rounded corners" value={style.radius} max={0.25} onChange={(radius) => change({ radius })} />
      <Slider label="Gap" value={style.gap} max={0.08} onChange={(gap) => change({ gap })} />
      <Slider label="Margin" value={style.margin} max={0.12} onChange={(margin) => change({ margin })} />
      <div className="swatches" role="group" aria-label="Background colour">
        {SWATCHES.map((colour) => (
          <button key={colour} type="button" className="swatch" aria-label={`Background ${colour}`} style={{ '--swatch': colour } as React.CSSProperties}
            aria-pressed={style.background.toUpperCase() === colour} onClick={() => edit((p) => setStyle(p, slide.id, { background: colour }))} />
        ))}
        <label className="swatch swatch-custom" title="Pick any colour">
          <input type="color" aria-label="Pick any background colour" value={style.background}
            onChange={(event) => change({ background: event.target.value })} onBlur={endSlide} />
        </label>
      </div>
      {project.slides.length > 1 && (
        <button type="button" className="quiet" onClick={() => edit((p) => styleForAll(p, style))}>Use this style on every slide</button>
      )}
    </>
  );
}

export function SlidePanel({ project, index, goTo }: { project: Project; index: number; goTo: (index: number) => void }) {
  const slide = project.slides[index]!;
  const full = project.slides.length >= MAX_SLIDES;
  return (
    <div className="actions">
      <button type="button" disabled={index === 0} onClick={() => { edit((p) => moveSlide(p, slide.id, -1)); goTo(index - 1); }}><Icons.left />Move left</button>
      <button type="button" disabled={index === project.slides.length - 1} onClick={() => { edit((p) => moveSlide(p, slide.id, 1)); goTo(index + 1); }}><Icons.right />Move right</button>
      <button type="button" disabled={full} onClick={() => { edit((p) => insertSlide(p, index + 1, duplicateSlide(slide))); goTo(index + 1); }}><Icons.copy />Duplicate</button>
      <button type="button" disabled={full} onClick={() => { edit((p) => insertSlide(p, index + 1, newSlide(slide.layoutId, slide.style))); goTo(index + 1); }}><Icons.add />New slide</button>
      <button type="button" className="danger" onClick={() => { edit((p) => removeSlide(p, slide.id)); goTo(Math.max(0, index - 1)); }}><Icons.trash />Delete</button>
    </div>
  );
}

export function FormatPicker({ value, onPick }: { value: FormatId; onPick: (id: FormatId) => void }) {
  return (
    <div className="formats" role="group" aria-label="Format">
      {FORMATS.map((f, i) => {
        const side = (i < 2 ? 64 : 44) / Math.max(f.width, f.height);
        return (
          <button key={f.id} type="button" className="format" aria-pressed={value === f.id} onClick={() => onPick(f.id)}>
            <span className="format-shape" style={{ width: f.width * side, height: f.height * side }} />
            <b>{f.id}</b><small>{f.note}</small>
          </button>
        );
      })}
    </div>
  );
}
