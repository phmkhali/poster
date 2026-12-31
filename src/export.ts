import {
  ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, CanvasSource, Input, Mp4OutputFormat,
  Output, Quality, VideoSampleSink, canEncodeAudio, canEncodeVideo,
  type InputAudioTrack, type InputVideoTrack,
} from 'mediabunny';
import { decodeSlideAudio } from './audio';
import { isFullRange } from './h264';
import { checkHlg, createHlgPainter, plainPainter, type FramePainter } from './hdr';
import { PHOTO_FRAME, SLIDE, VIDEO_FRAME, coverCrop, type Rect } from './geometry';

export const FPS = 30;
const VIDEO_BITRATE = 10_000_000;
const AUDIO_BITRATE = 192_000;
const JPEG_QUALITY = 0.95;

/** Remembers which step failed, so the report can say so. */
export class ExportError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause), { cause });
    this.name = 'ExportError';
  }
}

async function stage<T>(name: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw error instanceof ExportError ? error : new ExportError(name, error);
  }
}

export function openMedia(file: Blob): Input {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

export interface OpenedVideo {
  video: InputVideoTrack;
  audio: InputAudioTrack | null;
  start: number;
  duration: number;
}

export async function openVideo(input: Input): Promise<OpenedVideo> {
  const video = await input.getPrimaryVideoTrack();
  if (!video) throw new Error('No video track in this file.');
  if (!(await video.canDecode())) {
    throw new Error(`This browser cannot decode ${await video.getCodecParameterString()}.`);
  }
  // Newer iPhones add a spatial audio track that browsers cannot read, so take the first readable one.
  let audio: InputAudioTrack | null = null;
  for (const track of await input.getAudioTracks()) {
    if (await track.canDecode()) { audio = track; break; }
  }
  const start = await video.getFirstTimestamp();
  return { video, audio, start, duration: (await video.computeDuration()) - start };
}

function toBytes(source: AllowSharedBufferSource): Uint8Array {
  return ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source);
}

function makeSlide(): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = SLIDE.width;
  canvas.height = SLIDE.height;
  const context = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
  if (!context) throw new Error('This browser could not create a canvas.');
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}

function drawPhoto(context: CanvasRenderingContext2D, photo: HTMLImageElement, frame: Rect): void {
  const crop = coverCrop({ width: photo.naturalWidth, height: photo.naturalHeight }, frame);
  context.drawImage(photo, crop.x, crop.y, crop.width, crop.height, frame.x, frame.y, frame.width, frame.height);
}

export async function exportPhotoSlide(photo: HTMLImageElement): Promise<File> {
  return stage('photo slide', async () => {
    const { canvas, context } = makeSlide();
    drawPhoto(context, photo, { x: 0, y: 0, ...SLIDE });
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', JPEG_QUALITY));
    if (!blob) throw new Error('The browser returned an empty JPEG.');
    return new File([blob], '02.jpg', { type: 'image/jpeg' });
  });
}

export type AacPath = 'none (silent clip)' | 'browser' | 'bundled encoder';

export type ColourPath = 'SDR, no conversion needed' | 'HLG, converted by the browser' | 'HLG, converted by the app' | 'HDR of another type, not converted';

export interface VideoExport {
  file: File;
  aac: AacPath;
  colour: ColourPath;
  frames: number;
  /** Frames for which the decoder returned nothing, so the previous picture was repeated. */
  missingFrames: number;
  seconds: { audio: number; video: number; finish: number; total: number };
}

export async function exportVideoSlide(
  photo: HTMLImageElement,
  clip: File,
  onProgress: (fraction: number) => void,
): Promise<VideoExport> {
  const input = openMedia(clip);
  try {
    return await renderVideoSlide(photo, input, onProgress);
  } finally {
    input.dispose();
  }
}

async function choosePainter(video: InputVideoTrack): Promise<{ painter: FramePainter; colour: ColourPath }> {
  // 'hlg' is missing from TypeScript's list of transfer names.
  const transfer: string | null | undefined = (await video.getColorSpace()).transfer;
  if (transfer === 'hlg') {
    const { browserConverts, tint } = await checkHlg();
    return browserConverts
      ? { painter: plainPainter, colour: 'HLG, converted by the browser' }
      : { painter: createHlgPainter(VIDEO_FRAME, tint), colour: 'HLG, converted by the app' };
  }
  const hdr = await video.hasHighDynamicRange();
  return { painter: plainPainter, colour: hdr ? 'HDR of another type, not converted' : 'SDR, no conversion needed' };
}

async function renderVideoSlide(
  photo: HTMLImageElement,
  input: Input,
  onProgress: (fraction: number) => void,
): Promise<VideoExport> {
  const began = performance.now();
  const since = (from: number) => (performance.now() - from) / 1000;
  const { video, audio, start, duration } = await stage('open video', () => openVideo(input));
  const frames = Math.max(1, Math.round(duration * FPS));
  const slideSeconds = frames / FPS;

  await stage('check H.264 encoder', async () => {
    const ok = await canEncodeVideo('avc', {
      ...SLIDE, frameRate: FPS, quality: new Quality({ bitrate: VIDEO_BITRATE }),
    });
    if (!ok) throw new Error('This browser cannot encode H.264 at 1080 × 1350.');
  });

  let aac: AacPath = 'none (silent clip)';
  let sound: AudioBuffer | null = null;
  if (audio) {
    sound = await stage('decode audio', () => decodeSlideAudio(audio, start, slideSeconds));
    const { numberOfChannels, sampleRate } = sound;
    aac = 'browser';
    if (!(await canEncodeAudio('aac', { numberOfChannels, sampleRate }))) {
      aac = 'bundled encoder';
      await stage('load AAC encoder', async () => {
        (await import('@mediabunny/aac-encoder')).registerAacEncoder();
      });
    }
  }
  const audioSeconds = since(began);

  const { canvas, context } = makeSlide();
  drawPhoto(context, photo, PHOTO_FRAME);

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const picture = new CanvasSource(canvas, {
    codec: 'avc', quality: new Quality({ bitrate: VIDEO_BITRATE }), keyFrameInterval: 1,
    // Runs just before the packet is written, so the MP4 gets the corrected range.
    onEncodedPacket: (_packet, meta) => {
      const config = meta?.decoderConfig;
      if (!config?.colorSpace || !config.description) return;
      config.colorSpace = { ...config.colorSpace, fullRange: isFullRange(toBytes(config.description)) };
    },
  });
  output.addVideoTrack(picture, { frameRate: FPS });
  const voice = sound && new AudioBufferSource({ codec: 'aac', quality: new Quality({ bitrate: AUDIO_BITRATE }) });
  if (voice) output.addAudioTrack(voice);

  const { painter, colour } = await stage('prepare colours', () => choosePainter(video));
  let missingFrames = 0;
  const videoBegan = performance.now();
  try {
    await stage('start MP4', () => output.start());
    if (voice && sound) {
      await stage('encode audio', async () => { await voice.add(sound); voice.close(); });
    }
    await stage('render video', async () => {
      const crop = coverCrop(
        { width: await video.getDisplayWidth(), height: await video.getDisplayHeight() }, VIDEO_FRAME,
      );
      // Look a quarter frame past each boundary. Real clips have slightly uneven timing, and asking
      // for the exact boundary would repeat some frames and skip others.
      const times = Array.from({ length: frames }, (_, i) => start + (i + 0.25) / FPS);
      let index = 0;
      for await (const sample of new VideoSampleSink(video).samplesAtTimestamps(times)) {
        if (sample) {
          try {
            painter.paint(context, sample, crop, VIDEO_FRAME);
          } finally {
            sample.close();
          }
        } else {
          missingFrames++;
        }
        await picture.add(index / FPS, 1 / FPS);
        index++;
        onProgress(index / frames);
      }
      picture.close();
    });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    painter.dispose();
  }
  const videoSeconds = since(videoBegan);

  const finishBegan = performance.now();
  await stage('finish MP4', () => output.finalize());
  if (!target.buffer) throw new ExportError('finish MP4', new Error('The MP4 was empty.'));
  return {
    file: new File([target.buffer], '01.mp4', { type: 'video/mp4' }),
    aac, colour, frames, missingFrames,
    seconds: { audio: audioSeconds, video: videoSeconds, finish: since(finishBegan), total: since(began) },
  };
}
