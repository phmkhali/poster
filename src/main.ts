import { ExportError, FPS, exportPhotoSlide, exportVideoSlide } from './export';
import {
  describeDevice, describeSharing, describeVideo, formatReport, loadRuns, saveRuns, type Run,
} from './report';

function get<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: ${id}`);
  return element as T;
}

const photoInput = get<HTMLInputElement>('photo');
const clipInput = get<HTMLInputElement>('clip');
const exportButton = get<HTMLButtonElement>('export');
const progress = get<HTMLProgressElement>('progress');
const status = get('status');
const saveStatus = get('save-status');
const report = get('report');
const checks = [...document.querySelectorAll<HTMLInputElement>('[data-check]')];

let photo: HTMLImageElement | null = null;
let clip: File | null = null;
let result: { video: File; photo: File } | null = null;
let device: string[] = [];
let runs = loadRuns();
/** The latest export, also after a reload, so its ticks can still be filled in. */
let current: Run | null = runs.at(-1) ?? null;
let busy = false;

function say(element: HTMLElement, message: string, isError = false): void {
  element.textContent = message;
  element.classList.toggle('error', isError);
}

function refreshReport(): void {
  saveRuns(runs);
  get('check-section').hidden = !current || busy;
  get('check-title').textContent = `Tick what is true for export ${current?.number ?? ''}`;
  for (const box of checks) box.checked = current?.checks.includes(box.dataset.check ?? '') ?? false;
  report.textContent = formatReport(device, runs);
}

function refreshExportButton(): void {
  exportButton.disabled = busy || !photo || !clip;
}

/** Points a preview at a new file and frees the previous one. */
function show(element: HTMLVideoElement | HTMLImageElement, file: Blob): void {
  if (element.src.startsWith('blob:')) URL.revokeObjectURL(element.src);
  element.src = URL.createObjectURL(file);
}

photoInput.addEventListener('change', async () => {
  const file = photoInput.files?.[0];
  if (!file) return;
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.src = url;
  try {
    // An <img> applies the orientation saved in the photo, and Safari can open HEIC this way.
    await image.decode();
    photo = image;
    get('photo-name').textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
    if (!busy) say(status, clip ? 'Ready to export.' : 'Now choose a video.');
  } catch {
    URL.revokeObjectURL(url);
    photo = null;
    get('photo-name').textContent = 'Choose a photo';
    say(status, 'This photo couldn’t be opened. Try another one, or save it as a JPEG.', true);
  }
  refreshExportButton();
});

clipInput.addEventListener('change', () => {
  const file = clipInput.files?.[0];
  if (!file) return;
  clip = file;
  get('clip-name').textContent = `${(file.size / 1_000_000).toFixed(1)} MB`;
  if (!busy) say(status, photo ? 'Ready to export.' : 'Now choose a photo.');
  refreshExportButton();
});

exportButton.addEventListener('click', async () => {
  if (!photo || !clip || busy) return;
  busy = true;
  refreshExportButton();
  const [chosenPhoto, chosenClip] = [photo, clip];
  const run: Run = { number: (runs.at(-1)?.number ?? 0) + 1, lines: [], shares: [], checks: [] };
  runs.push(run);
  current = run;
  result = null;
  get('save-section').hidden = true;
  get('compare-section').hidden = true;
  refreshReport();
  progress.hidden = false;
  progress.value = 0;
  say(status, 'Exporting. Keep this page open.');

  let wasHidden = false;
  const noteHidden = () => { wasHidden ||= document.hidden; };
  document.addEventListener('visibilitychange', noteHidden);

  try {
    run.lines.push(`Photo in: ${chosenPhoto.naturalWidth}×${chosenPhoto.naturalHeight}, ${photoInput.files?.[0]?.type || 'no type'}`);
    run.lines.push(`Video in: ${await describeVideo(chosenClip)}`);

    const jpeg = await exportPhotoSlide(chosenPhoto);
    const video = await exportVideoSlide(chosenPhoto, chosenClip, (fraction) => { progress.value = fraction; });

    const { seconds } = video;
    run.lines.push(
      `Video out: ${await describeVideo(video.file)}`,
      `Photo out: ${jpeg.type}, ${(jpeg.size / 1_000_000).toFixed(2)} MB`,
      `Took ${seconds.total.toFixed(1)} s for ${(video.frames / FPS).toFixed(1)} s of video ` +
        `(audio in ${seconds.audio.toFixed(1)}, encode ${seconds.video.toFixed(1)}, finish ${seconds.finish.toFixed(1)})`,
      `Colour: ${video.colour}`,
      `AAC: ${video.aac}. Missing frames: ${video.missingFrames}. Page hidden during export: ${wasHidden ? 'yes' : 'no'}`,
      describeSharing(video.file, jpeg),
    );

    result = { video: video.file, photo: jpeg };
    show(get<HTMLVideoElement>('source-view'), chosenClip);
    show(get<HTMLVideoElement>('result-view'), video.file);
    show(get<HTMLImageElement>('photo-view'), jpeg);
    get('save-section').hidden = false;
    get('compare-section').hidden = false;
    say(status, `Done in ${seconds.total.toFixed(1)} s.`);
  } catch (error) {
    const where = error instanceof ExportError ? error.stage : 'read video';
    const why = error instanceof Error ? error.message : String(error);
    run.lines.push(`FAILED at "${where}": ${why}. Page hidden during export: ${wasHidden ? 'yes' : 'no'}`);
    say(status, `Export stopped at “${where}”. Copy the report below, then try another clip.`, true);
  } finally {
    document.removeEventListener('visibilitychange', noteHidden);
    progress.hidden = true;
    busy = false;
    refreshExportButton();
    refreshReport();
  }
});

/** Must run directly inside a tap: iOS refuses to share after any earlier waiting. */
function share(label: string, files: File[]): void {
  const run = current;
  const finish = (outcome: string, message: string, isError = false) => {
    run?.shares.push(`Share ${label}: ${outcome}`);
    refreshReport();
    say(saveStatus, message, isError);
  };
  if (typeof navigator.canShare !== 'function' || !navigator.canShare({ files })) {
    finish('not supported', 'This browser can’t share these files together. Try the video and the photo separately.', true);
    return;
  }
  navigator.share({ files }).then(
    () => finish('completed', 'Shared. Check Photos, then tick the list below.'),
    (error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') {
        finish('closed without saving', 'Nothing saved. Tap again when you’re ready.');
      } else {
        const why = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        finish(`failed, ${why}`, 'Saving failed. Try the video and the photo separately.', true);
      }
    },
  );
}

get('save-both').addEventListener('click', () => { if (result) share('both', [result.video, result.photo]); });
get('save-video').addEventListener('click', () => { if (result) share('video', [result.video]); });
get('save-photo').addEventListener('click', () => { if (result) share('photo', [result.photo]); });

for (const box of checks) {
  box.addEventListener('change', () => {
    if (!current) return;
    current.checks = checks.filter((c) => c.checked).map((c) => c.dataset.check ?? '');
    refreshReport();
  });
}

get('copy').addEventListener('click', (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  navigator.clipboard.writeText(report.textContent ?? '').then(
    () => { button.textContent = 'Copied'; },
    () => { button.textContent = 'Select the text below'; },
  ).finally(() => setTimeout(() => { button.textContent = 'Copy report'; }, 2000));
});

get('clear').addEventListener('click', () => {
  if (runs.length > 0 && !confirm('Clear the report for all exports?')) return;
  runs = [];
  current = null;
  refreshReport();
});

refreshReport();
device = await describeDevice();
refreshReport();
