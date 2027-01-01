import { zip } from 'fflate';
import { useEffect, useRef, useState } from 'react';
import { formatOf, frameIds, type Project } from '../core/model';
import { library } from '../core/store';
import { ExportError, exportSlide } from '../media/export';
import { holdMusic } from '../media/music';
import { canShare, describeDevice, describeVideo, formatReport, loadRuns, megabytes, saveRuns, type Run } from '../media/report';
import { TrottingSheep, HappySheep } from './Art';
import { Icons } from './icons';
import { SlideView } from './SlideView';

type Status =
  | { step: 'choose'; error?: string; message?: string }
  | { step: 'running'; done: number; total: number; fraction: number }
  /** On an iPhone, saving needs a tap of its own once the files exist. */
  | { step: 'ready'; files: File[]; message?: string }
  | { step: 'saved'; message: string };

const CHECKS = ['Plays in Photos', 'Sound in sync', 'Right way up', 'Colours normal', 'Instagram takes all files'];
const SHARP = 'poster-sharp';

function download(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name.replace(/[/\\\\:]/g, '-');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function ExportSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const size = formatOf(project.format);
  const filled = project.slides.filter((s) => Object.keys(s.frames).length > 0).map((s) => s.id);
  const [chosen, setChosen] = useState(() => new Set<string>());
  const [sharp, setSharp] = useState(() => localStorage.getItem(SHARP) !== 'no');
  /** Finished files, so nothing is made twice while this page is open. */
  const finished = useRef(new Map<string, File>());
  /** Slides that had to be made smaller than their originals, with the width they got. */
  const reduced = useRef(new Map<number, number>());
  const isPhone = matchMedia('(pointer: coarse)').matches;
  const [status, setStatus] = useState<Status>({ step: 'choose' });
  const [runs, setRuns] = useState(loadRuns);
  const abort = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const running = status.step === 'running';

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !abort.current) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); abort.current?.abort(); };
  }, [onClose]);

  useEffect(() => { holdMusic('export', true); return () => holdMusic('export', false); }, []);

  const keep = (next: Run[]) => { setRuns(next); saveRuns(next); };
  const log = (change: (run: Run) => Run) => setRuns((now) => {
    const next = now.map((run, i) => (i === now.length - 1 ? change(run) : run));
    saveRuns(next);
    return next;
  });

  const start = async (ids: ReadonlySet<string>) => {
    const wanted = project.slides.map((slide, i) => ({ slide, number: i + 1 })).filter(({ slide }) => ids.has(slide.id));
    const slides = wanted.filter(({ slide }) => !finished.current.has(slide.id));
    const filesOf = () => wanted.map(({ slide }) => finished.current.get(slide.id)!);
    if (slides.length === 0) { save(filesOf()); return; }
    const controller = new AbortController();
    abort.current = controller;
    const run: Run = { number: (runs.at(-1)?.number ?? 0) + 1, lines: [`${project.format}, ${slides.length} of ${project.slides.length} slides`], shares: [], checks: [] };
    let made = 0;
    let wasHidden = false;
    const onHide = () => { wasHidden ||= document.hidden; };
    document.addEventListener('visibilitychange', onHide);
    const wake = await navigator.wakeLock?.request('screen').catch(() => null);
    let at = 0;
    try {
      for (const { slide, number } of slides) {
        at = number;
        setStatus({ step: 'running', done: made, total: slides.length, fraction: 0 });
        const result = await exportSlide(slide, project.format, library, {
          number, sharp, signal: controller.signal,
          onProgress: (fraction) => setStatus({ step: 'running', done: made, total: slides.length, fraction }),
        });
        finished.current.set(slide.id, result.file);
        if (result.reducedTo) reduced.current.set(number, result.reducedTo);
        made++;
        if (result.duration > 0) {
          for (const { mediaId } of Object.values(slide.frames)) {
            const media = library.get(mediaId);
            if (media?.type === 'video') run.lines.push(`Slide ${number} clip in: ${await describeVideo(media.file)}`);
          }
          run.lines.push(`Slide ${number} out: ${await describeVideo(result.file)}`, `Slide ${number} took ${result.seconds.toFixed(1)} s for ${result.duration.toFixed(1)} s. ${result.notes.join('. ')}`);
        } else {
          run.lines.push(`Slide ${number} out: JPEG, ${megabytes(result.file.size)}, took ${result.seconds.toFixed(1)} s. ${result.notes.join('. ')}`);
        }
      }
      const files = filesOf();
      run.lines.push(`Can share all: ${canShare(files) ? 'yes' : 'no'}. Page hidden during export: ${wasHidden ? 'yes' : 'no'}`);
      keep([...runs, run]);
      if (isPhone && canShare(files)) setStatus({ step: 'ready', files });
      else save(files);
    } catch (error) {
      if (controller.signal.aborted) {
        setStatus({ step: 'choose' });
      } else {
        const where = error instanceof ExportError ? error.stage : 'export';
        run.lines.push(`FAILED on slide ${at} at "${where}": ${error instanceof Error ? error.message : String(error)}. Page hidden: ${wasHidden ? 'yes' : 'no'}`);
        keep([...runs, run]);
        setStatus({ step: 'choose', error: wasHidden
          ? `Slide ${at} stopped because the page went to the background. Keep it open and try again.`
          : `Slide ${at} couldn’t be exported. Try replacing its video or photo, then export again.` });
      }
    } finally {
      document.removeEventListener('visibilitychange', onHide);
      void wake?.release().catch(() => {});
      abort.current = null;
    }
  };

  /** Must run directly inside a tap: iOS refuses to share after any earlier waiting. */
  const share = (files: File[]) => {
    const finish = (outcome: string, next: Status) => {
      log((run) => ({ ...run, shares: [...run.shares, `Share ${files.length}: ${outcome}`] }));
      setStatus(next);
    };
    navigator.share({ files }).then(
      () => finish('completed', { step: 'saved', message: 'Saved. In Instagram, pick the slides in order.' }),
      (error: unknown) => (error instanceof DOMException && error.name === 'AbortError'
        ? finish('closed', { step: 'ready', files, message: 'Nothing saved yet. Tap again when you’re ready.' })
        : finish(`failed, ${String(error)}`, { step: 'choose', error: 'Saving them together didn’t work. Tick fewer slides and save those.' })),
    );
  };

  const save = (files: File[]) => {
    if (isPhone && canShare(files)) { share(files); return; }
    const done: Status = { step: 'saved', message: files.length === 1 ? 'Downloaded.' : `Downloaded ${files.length} slides in one zip file.` };
    if (files.length === 1) { download(files[0]!, files[0]!.name); setStatus(done); return; }
    void Promise.all(files.map(async (file) => [file.name, new Uint8Array(await file.arrayBuffer())] as const)).then((entries) => {
      // The files are already compressed, so just pack them.
      zip(Object.fromEntries(entries), { level: 0 }, (error, data) => {
        if (error) { setStatus({ step: 'choose', error: 'The zip couldn’t be made. Tick one slide at a time and download those.' }); return; }
        download(new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${project.name}.zip`);
        setStatus(done);
      });
    });
  };

  const pickQuality = (next: boolean) => {
    if (next === sharp) return;
    finished.current.clear();
    reduced.current.clear();
    localStorage.setItem(SHARP, next ? 'yes' : 'no');
    setSharp(next);
    setStatus({ step: 'choose' });
  };

  const height = 150;
  const count = chosen.size;
  const verb = isPhone ? 'Save' : 'Download';
  const gaps = project.slides.flatMap((s, i) =>
    (filled.includes(s.id) && frameIds(s.layout).some((id) => !s.frames[id]) ? [i + 1] : []));
  const smaller = [...reduced.current].map(([number, width]) => `Slide ${number} was made ${width} pixels wide, because this device couldn’t manage its full size.`).join(' ');
  const busy = running || status.step === 'ready';
  return (
    <div className="overlay export" role="dialog" aria-modal="true" aria-label="Export" ref={dialog} tabIndex={-1}>
      <header className="bar">
        <button type="button" className="icon" aria-label="Close export" disabled={running} onClick={onClose}><Icons.close /></button>
        <h2>Export</h2>
      </header>
      <div className="export-body">
        <div className="export-slides" role="group" aria-label="Choose slides">
          {project.slides.map((slide, i) => (
            <button key={slide.id} type="button" className="export-slide" aria-pressed={chosen.has(slide.id)} disabled={busy || !filled.includes(slide.id)}
              aria-label={`Select slide ${i + 1}`} onClick={() => setChosen((now) => { const next = new Set(now); if (!next.delete(slide.id)) next.add(slide.id); return next; })}>
              <SlideView slide={slide} size={size} scale={height / size.height} small />
              <span className="tick">{chosen.has(slide.id) && <Icons.check />}</span>
              <small>{i + 1}</small>
            </button>
          ))}
        </div>

        {(status.step === 'choose' || status.step === 'saved') && (
          <section className="card">
            {status.step === 'saved' && <div className="done"><HappySheep /><p role="status">{status.message} {smaller}</p></div>}
            {status.step === 'choose' && status.error && <p className="error" role="alert">{status.error}</p>}
            {gaps.length > 0 && <p>{gaps.length === 1 ? `Slide ${gaps[0]} has` : `Slides ${gaps.join(', ')} have`} empty frames. They’ll show the background colour.</p>}
            <div className="segments" role="group" aria-label="Quality">
              <button type="button" aria-pressed={sharp} onClick={() => pickQuality(true)}><b>Original</b><small>up to 4K</small></button>
              <button type="button" aria-pressed={!sharp} onClick={() => pickQuality(false)}><b>1080p</b><small>smaller, faster</small></button>
            </div>
            <button type="button" className="main glow" onClick={() => void start(new Set(filled))}>{verb} all{filled.length > 1 ? ` ${filled.length} slides` : ''}</button>
            <button type="button" className="quiet" disabled={count === 0} onClick={() => void start(chosen)}>{count === 0 ? `${verb} selected` : `${verb} selected (${count})`}</button>
            {count === 0 && <p className="hint">Tick slides above to {verb.toLowerCase()} only those.</p>}
          </section>
        )}
        {status.step === 'running' && (
          <section className="card">
            <TrottingSheep fraction={(status.done + status.fraction) / status.total} />
            <progress max={status.total} value={status.done + status.fraction} aria-label="Export progress" />
            <p role="status">Making slide {status.done + 1} of {status.total}. Keep POSTer open.</p>
            <button type="button" className="quiet" onClick={() => abort.current?.abort()}>Cancel</button>
          </section>
        )}
        {status.step === 'ready' && (
          <section className="card">
            <div className="done"><HappySheep /><p role="status">{status.message ?? 'Ready. Choose “Save” in the sheet that opens.'} {smaller}</p></div>
            <button type="button" className="main glow" onClick={() => save(status.files)}>Save {status.files.length === 1 ? 'slide' : `${status.files.length} slides`} to Photos</button>
            <button type="button" className="quiet" onClick={() => setStatus({ step: 'choose' })}>Choose other slides</button>
          </section>
        )}
        {!running && <TestReport runs={runs} onChecks={(checks) => log((run) => ({ ...run, checks }))} onClear={() => keep([])} />}
      </div>
    </div>
  );
}

/** Temporary, for the first real iPhone test. */
function TestReport({ runs, onChecks, onClear }: { runs: Run[]; onChecks: (checks: string[]) => void; onClear: () => void }) {
  const [device, setDevice] = useState<string[]>([]);
  const [copied, setCopied] = useState('Copy report');
  useEffect(() => { void describeDevice().then(setDevice); }, []);
  const latest = runs.at(-1);
  if (!latest) return null;
  const text = formatReport(device, runs);
  return (
    <details className="report">
      <summary>Test report</summary>
      <fieldset>
        <legend>Tick what is true for export {latest.number}</legend>
        {CHECKS.map((name) => (
          <label key={name}>
            <input type="checkbox" checked={latest.checks.includes(name)}
              onChange={(event) => onChecks(CHECKS.filter((c) => (c === name ? event.target.checked : latest.checks.includes(c))))} />
            {name}
          </label>
        ))}
      </fieldset>
      <div className="pair">
        <button type="button" className="quiet" onClick={() => {
          navigator.clipboard.writeText(text).then(() => setCopied('Copied'), () => setCopied('Select the text below'));
          setTimeout(() => setCopied('Copy report'), 2000);
        }}>{copied}</button>
        <button type="button" className="quiet" onClick={onClear}>Clear report</button>
      </div>
      <pre tabIndex={0}>{text}</pre>
    </details>
  );
}
