import { zip } from 'fflate';
import { useEffect, useRef, useState } from 'react';
import { formatOf, frameIds, type Project } from '../core/model';
import { library } from '../core/store';
import { ExportError, exportSlide } from '../media/export';
import { canShare, describeDevice, describeVideo, formatReport, loadRuns, megabytes, saveRuns, type Run } from '../media/report';
import { Icons } from './icons';
import { SlideView } from './SlideView';

type Status =
  | { step: 'choose'; error?: string }
  | { step: 'running'; done: number; total: number; fraction: number }
  | { step: 'ready'; files: File[]; message?: string };

const CHECKS = ['Plays in Photos', 'Sound in sync', 'Right way up', 'Colours normal', 'Instagram takes all files'];
const isPhone = matchMedia('(pointer: coarse)').matches;

function download(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function ExportSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const size = formatOf(project.format);
  const filled = project.slides.filter((s) => Object.keys(s.frames).length > 0).map((s) => s.id);
  const [chosen, setChosen] = useState(() => new Set(filled));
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

  const keep = (next: Run[]) => { setRuns(next); saveRuns(next); };
  const log = (change: (run: Run) => Run) => setRuns((now) => {
    const next = now.map((run, i) => (i === now.length - 1 ? change(run) : run));
    saveRuns(next);
    return next;
  });

  const start = async () => {
    const slides = project.slides.map((slide, i) => ({ slide, number: i + 1 })).filter(({ slide }) => chosen.has(slide.id));
    const controller = new AbortController();
    abort.current = controller;
    const run: Run = { number: (runs.at(-1)?.number ?? 0) + 1, lines: [`${project.format}, ${slides.length} of ${project.slides.length} slides`], shares: [], checks: [] };
    const files: File[] = [];
    let wasHidden = false;
    const onHide = () => { wasHidden ||= document.hidden; };
    document.addEventListener('visibilitychange', onHide);
    const wake = await navigator.wakeLock?.request('screen').catch(() => null);
    let at = 0;
    try {
      for (const { slide, number } of slides) {
        at = number;
        setStatus({ step: 'running', done: files.length, total: slides.length, fraction: 0 });
        const result = await exportSlide(slide, project.format, library, {
          number, signal: controller.signal,
          onProgress: (fraction) => setStatus({ step: 'running', done: files.length, total: slides.length, fraction }),
        });
        files.push(result.file);
        if (result.duration > 0) {
          for (const { mediaId } of Object.values(slide.frames)) {
            const media = library.get(mediaId);
            if (media?.type === 'video') run.lines.push(`Slide ${number} clip in: ${await describeVideo(media.file)}`);
          }
          run.lines.push(`Slide ${number} out: ${await describeVideo(result.file)}`, `Slide ${number} took ${result.seconds.toFixed(1)} s for ${result.duration.toFixed(1)} s. ${result.notes.join('. ')}`);
        } else {
          run.lines.push(`Slide ${number} out: JPEG, ${megabytes(result.file.size)}, took ${result.seconds.toFixed(1)} s`);
        }
      }
      run.lines.push(`Can share all: ${canShare(files) ? 'yes' : 'no'}. Page hidden during export: ${wasHidden ? 'yes' : 'no'}`);
      keep([...runs, run]);
      setStatus({ step: 'ready', files });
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
    const finish = (outcome: string, message: string) => {
      log((run) => ({ ...run, shares: [...run.shares, `Share ${files.length}: ${outcome}`] }));
      setStatus((now) => (now.step === 'ready' ? { ...now, message } : now));
    };
    navigator.share({ files }).then(
      () => finish('completed', 'Done. In Instagram, pick the slides in order.'),
      (error: unknown) => (error instanceof DOMException && error.name === 'AbortError'
        ? finish('closed', 'Nothing saved yet. Tap again when you’re ready.')
        : finish(`failed, ${String(error)}`, 'Saving them together didn’t work. Tap a slide above to save it on its own.')),
    );
  };

  const save = (files: File[]) => {
    if (isPhone && canShare(files)) { share(files); return; }
    if (files.length === 1) { download(files[0]!, files[0]!.name); return; }
    void Promise.all(files.map(async (file) => [file.name, new Uint8Array(await file.arrayBuffer())] as const)).then((entries) => {
      // The files are already compressed, so just pack them.
      zip(Object.fromEntries(entries), { level: 0 }, (error, data) => {
        if (error) setStatus((now) => (now.step === 'ready' ? { ...now, message: 'The zip couldn’t be made. Click a slide above to download it on its own.' } : now));
        else download(new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${project.name}.zip`);
      });
    });
  };

  const height = 150;
  const count = chosen.size;
  const gaps = project.slides.flatMap((s, i) =>
    (chosen.has(s.id) && frameIds(s.layout).some((id) => !s.frames[id]) ? [i + 1] : []));
  return (
    <div className="overlay export" role="dialog" aria-modal="true" aria-label="Export" ref={dialog} tabIndex={-1}>
      <header className="bar">
        <button type="button" className="icon" aria-label="Close export" disabled={running} onClick={onClose}><Icons.close /></button>
        <h2>{status.step === 'ready' ? 'Your slides are ready' : 'Export'}</h2>
      </header>
      <div className="export-body">
        {status.step === 'ready' ? (
          <div className="export-slides">{status.files.map((file) => <Result key={file.name} file={file} height={height} ratio={size.width / size.height} onSave={() => save([file])} />)}</div>
        ) : (
          <div className="export-slides">
            {project.slides.map((slide, i) => (
              <button key={slide.id} type="button" className="export-slide" aria-pressed={chosen.has(slide.id)} disabled={running || !filled.includes(slide.id)}
                aria-label={`Slide ${i + 1}`} onClick={() => setChosen((now) => { const next = new Set(now); if (!next.delete(slide.id)) next.add(slide.id); return next; })}>
                <SlideView slide={slide} size={size} scale={height / size.height} small />
                <span className="tick"><Icons.check /></span>
              </button>
            ))}
          </div>
        )}

        {status.step === 'choose' && (
          <>
            {gaps.length > 0 && <p>{gaps.length === 1 ? `Slide ${gaps[0]} has` : `Slides ${gaps.join(', ')} have`} empty frames. They’ll show the background colour.</p>}
            {status.error && <p className="error" role="alert">{status.error}</p>}
            <button type="button" className="main" disabled={count === 0} onClick={() => void start()}>Export {count} {count === 1 ? 'slide' : 'slides'}</button>
          </>
        )}
        {status.step === 'running' && (
          <>
            <progress max={status.total} value={status.done + status.fraction} aria-label="Export progress" />
            <p role="status">Slide {status.done + 1} of {status.total}. Keep POSTer open.</p>
            <button type="button" className="quiet" onClick={() => abort.current?.abort()}>Cancel</button>
          </>
        )}
        {status.step === 'ready' && (
          <>
            <button type="button" className="main" onClick={() => save(status.files)}>{isPhone ? 'Save to Photos' : 'Download'}</button>
            <p role="status">{status.message ?? (isPhone ? 'Choose “Save” in the sheet that opens. Tap a slide to save only that one.' : 'Click a slide to download only that one.')}</p>
          </>
        )}
        {!running && <TestReport runs={runs} onChecks={(checks) => log((run) => ({ ...run, checks }))} onClear={() => keep([])} />}
      </div>
    </div>
  );
}

function Result({ file, height, ratio, onSave }: { file: File; height: number; ratio: number; onSave: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  const style = { height, width: height * ratio };
  return (
    <button type="button" className="export-slide" aria-label={`Save ${file.name}`} onClick={onSave}>
      {url && (file.type === 'video/mp4'
        ? <video src={url} style={style} muted playsInline loop autoPlay />
        : <img src={url} style={style} alt="" />)}
    </button>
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
