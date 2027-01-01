import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, VideoSampleSink,
  canEncodeAudio, canEncodeVideo, type Input, type InputVideoTrack, type VideoSample,
} from 'mediabunny';
import { cornerRadius, fitMedia, layoutFrames, type Fit, type FrameRect } from '../core/geometry';
import { formatOf, type FormatId, type Size, type Slide } from '../core/model';
import { decodeClipAudio, loopAudio } from './audio';
import { isFullRange } from './h264';
import { createPainter, type FramePainter } from './hdr';
import type { Media } from './library';
import { openMedia, openVideo, type OpenedVideo } from './open';

export const FPS = 30;
/**
 * Output sizes, as multiples of 1080. Every format stays at whole, even numbers of pixels:
 * 1080, 1440 and 2160 wide, or 1920, 2560 and 3840 for 16:9.
 */
const STEPS = [{ scale: 1, bitrate: 10_000_000 }, { scale: 4 / 3, bitrate: 18_000_000 }, { scale: 2, bitrate: 35_000_000 }];
const AUDIO_BITRATE = 192_000;
const JPEG_QUALITY = 0.95;

/** Remembers which step failed, so the message can say so. */
export class ExportError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = 'ExportError';
  }
}

async function stage<T>(name: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ExportError || (error instanceof DOMException && error.name === 'AbortError')) throw error;
    throw new ExportError(name, error);
  }
}

export interface SlideExport {
  file: File;
  seconds: number;
  /** Length of the video, or 0 for a photo slide. */
  duration: number;
  notes: string[];
  /** Set when the device couldn't manage the full size: the width that was made instead. */
  reducedTo?: number;
}

export interface ExportOptions {
  /** Position in the carousel, counted from 1. */
  number: number;
  signal: AbortSignal;
  /** Follow the originals up to 4K. Otherwise always 1080. */
  sharp: boolean;
  onProgress: (fraction: number) => void;
}

type Items = { frame: FrameRect; media: Media; fit: Fit }[];

function newCanvas(size: Size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
  if (!context) throw new Error('This browser could not create a canvas.');
  context.imageSmoothingQuality = 'high';
  return [canvas, context];
}

function clipToFrame(context: CanvasRenderingContext2D, frame: FrameRect, radius: number): void {
  context.beginPath();
  context.roundRect(frame.x, frame.y, frame.width, frame.height, radius);
  context.clip();
}

export async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    // An <img> applies the orientation saved in the photo, and Safari can open HEIC this way.
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function itemsAt(slide: Slide, size: Size, library: ReadonlyMap<string, Media>): Items {
  return layoutFrames(slide.layout, size, slide.style).flatMap((frame) => {
    const placement = slide.frames[frame.id];
    const media = placement && library.get(placement.mediaId);
    return media ? [{ frame, media, fit: fitMedia(placement, media, frame) }] : [];
  });
}

/**
 * The smallest step that keeps the detail of the sharpest original, give or take a tenth. On a slide with video only
 * the clips count, because a large photo would otherwise make the whole video slow to encode.
 */
export function stepFor(slide: Slide, formatId: FormatId, library: ReadonlyMap<string, Media>): number {
  const items = itemsAt(slide, formatOf(formatId), library);
  const clips = items.filter((item) => item.media.type === 'video');
  const wanted = Math.max(0, ...(clips.length > 0 ? clips : items).map((item) => 0.9 / item.fit.scale));
  const step = STEPS.findIndex(({ scale }) => scale >= wanted);
  return step < 0 ? STEPS.length - 1 : step;
}

export async function exportSlide(
  slide: Slide, formatId: FormatId, library: ReadonlyMap<string, Media>, options: ExportOptions,
): Promise<SlideExport> {
  const notes: string[] = [];
  for (let step = options.sharp ? stepFor(slide, formatId, library) : 0; ; step--) {
    try {
      const result = await exportAt(STEPS[step]!, slide, formatId, library, options);
      const width = Math.round(formatOf(formatId).width * STEPS[step]!.scale);
      return { ...result, notes: [...notes, ...result.notes], ...(notes.length > 0 && { reducedTo: width }) };
    } catch (error) {
      // A phone can run out of room for the largest sizes, so try the next one down.
      if (step === 0 || options.signal.aborted) throw error;
      notes.push(`${Math.round(STEPS[step]!.scale * 1080)} didn’t work (${error instanceof Error ? error.message : String(error)})`);
    }
  }
}

async function exportAt(
  { scale, bitrate }: (typeof STEPS)[number], slide: Slide, formatId: FormatId, library: ReadonlyMap<string, Media>, options: ExportOptions,
): Promise<SlideExport> {
  const began = performance.now();
  const format = formatOf(formatId);
  const size = { width: Math.round(format.width * scale), height: Math.round(format.height * scale) };
  const radius = cornerRadius(slide.style, size);
  const items = itemsAt(slide, size, library);
  const name = String(options.number).padStart(2, '0');
  const [base, context] = newCanvas(size);
  try {
    await stage('draw photos', async () => {
      context.fillStyle = slide.style.background;
      context.fillRect(0, 0, size.width, size.height);
      for (const { frame, media, fit } of items) {
        if (media.type !== 'image') continue;
        options.signal.throwIfAborted();
        const image = await loadImage(media.file);
        context.save();
        clipToFrame(context, frame, radius);
        context.translate(frame.x, frame.y);
        context.transform(...fit.matrix);
        context.drawImage(image, 0, 0, fit.width, fit.height);
        context.restore();
      }
    });

    const clips = items.filter((item) => item.media.type === 'video');
    if (clips.length > 0) {
      const { blob, duration, notes } = await exportVideo(clips, base, size, bitrate, radius, options);
      return { file: new File([blob], `${name}.mp4`, { type: 'video/mp4' }), duration, notes, seconds: (performance.now() - began) / 1000 };
    }
    const blob = await stage('save JPEG', () => new Promise<Blob>((resolve, reject) => {
      base.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser returned an empty JPEG.'))), 'image/jpeg', JPEG_QUALITY);
    }));
    options.onProgress(1);
    return { file: new File([blob], `${name}.jpg`, { type: 'image/jpeg' }), duration: 0, notes: [`${size.width} × ${size.height}`], seconds: (performance.now() - began) / 1000 };
  } finally {
    base.width = base.height = 0;
  }
}

/**
 * Yields the picture for every output frame, starting the clip again whenever it ends.
 *
 * It looks a quarter frame past each boundary. Real clips have slightly uneven timing, and asking
 * for the exact boundary would repeat some frames and skip others.
 */
async function* loopedSamples(video: InputVideoTrack, start: number, period: number, frames: number): AsyncGenerator<VideoSample | null> {
  const sink = new VideoSampleSink(video);
  let index = 0;
  while (index < frames) {
    const turn = Math.floor(index / FPS / period + 1e-9);
    const times: number[] = [];
    while (index < frames && Math.floor(index / FPS / period + 1e-9) === turn) {
      times.push(start + Math.max(0, index / FPS - turn * period) + 0.25 / FPS);
      index++;
    }
    yield* sink.samplesAtTimestamps(times);
  }
}

function toBytes(source: AllowSharedBufferSource): Uint8Array {
  return ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source);
}

async function exportVideo(
  items: Items, base: HTMLCanvasElement, size: Size, bitrate: number, radius: number, { signal, onProgress }: ExportOptions,
): Promise<{ blob: Blob; duration: number; notes: string[] }> {
  const inputs: Input[] = [];
  const painters: FramePainter[] = [];
  const notes: string[] = [];
  const [canvas, context] = newCanvas(size);
  let output: Output | null = null;
  let done = false;
  try {
    const clips: (Items[number] & OpenedVideo & { painter: FramePainter })[] = [];
    for (const item of items) {
      const opened = await stage('open video', () => {
        const input = openMedia(item.media.file);
        inputs.push(input);
        return openVideo(input);
      });
      const { painter, colour } = await stage('prepare colours', () => createPainter(opened.video, item.frame));
      painters.push(painter);
      notes.push(`Colour: ${colour}`);
      clips.push({ ...item, ...opened, painter });
    }

    // The slide lasts as long as its longest clip. Shorter clips loop.
    const frames = Math.max(1, Math.round(Math.max(...clips.map((clip) => clip.duration)) * FPS));
    const duration = frames / FPS;

    await stage('check H.264 encoder', async () => {
      const quality = new Quality({ bitrate });
      if (!(await canEncodeVideo('avc', { width: size.width, height: size.height, frameRate: FPS, quality }))) {
        throw new Error(`This browser cannot encode video at ${size.width} × ${size.height}.`);
      }
    });

    // Only the first clip with sound is heard.
    const speaker = clips.find((clip) => clip.audio);
    let sound: AudioBuffer | null = null;
    if (speaker?.audio) {
      const { audio, start, duration: period } = speaker;
      sound = await stage('decode audio', async () => loopAudio(await decodeClipAudio(audio, start, period), period, duration));
      const { numberOfChannels, sampleRate } = sound;
      if (await canEncodeAudio('aac', { numberOfChannels, sampleRate })) {
        notes.push('AAC: browser');
      } else {
        notes.push('AAC: bundled encoder');
        await stage('load AAC encoder', async () => (await import('@mediabunny/aac-encoder')).registerAacEncoder());
      }
    }

    const target = new BufferTarget();
    output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const picture = new CanvasSource(canvas, {
      codec: 'avc', quality: new Quality({ bitrate }), keyFrameInterval: 1,
      // Runs just before the packet is written, so the MP4 gets the range the stream really uses.
      onEncodedPacket: (_packet, meta) => {
        const config = meta?.decoderConfig;
        if (!config?.colorSpace || !config.description) return;
        config.colorSpace = { ...config.colorSpace, fullRange: isFullRange(toBytes(config.description)) };
      },
    });
    output.addVideoTrack(picture, { frameRate: FPS });
    const voice = sound && new AudioBufferSource({ codec: 'aac', quality: new Quality({ bitrate: AUDIO_BITRATE }) });
    if (voice) output.addAudioTrack(voice);

    await stage('start MP4', () => output!.start());
    if (voice && sound) await stage('encode audio', async () => { await voice.add(sound); voice.close(); });

    await stage('render video', async () => {
      const streams = clips.map((clip) => loopedSamples(clip.video, clip.start, clip.duration, frames));
      try {
        for (let index = 0; index < frames; index++) {
          signal.throwIfAborted();
          const samples = await Promise.all(streams.map((stream) => stream.next()));
          context.drawImage(base, 0, 0);
          clips.forEach(({ frame, fit, painter }, i) => {
            const sample = samples[i]?.value;
            if (sample) {
              try { painter.paint(sample, fit); } finally { sample.close(); }
            }
            context.save();
            clipToFrame(context, frame, radius);
            context.drawImage(painter.canvas, frame.x, frame.y);
            context.restore();
          });
          await picture.add(index / FPS, 1 / FPS);
          onProgress((index + 1) / frames);
        }
      } finally {
        await Promise.all(streams.map((stream) => stream.return(undefined)));
      }
      picture.close();
    });
    await stage('finish MP4', () => output!.finalize());
    if (!target.buffer) throw new ExportError('finish MP4', new Error('The MP4 was empty.'));
    done = true;
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), duration, notes };
  } finally {
    if (!done && output) await output.cancel().catch(() => {});
    painters.forEach((painter) => painter.dispose());
    inputs.forEach((input) => input.dispose());
    canvas.width = canvas.height = 0;
  }
}
