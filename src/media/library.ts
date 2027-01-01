import { VideoSampleSink } from 'mediabunny';
import { fitMedia } from '../core/geometry';
import { newId, place, type Size } from '../core/model';
import { loadImage } from './export';
import { createPainter } from './hdr';
import { openMedia, openVideo } from './open';

/** The editor shows a smaller copy. The untouched original is used only for export. */
const PREVIEW_SIDE = 1600;
export const THUMB_SIDE = 320;

export interface StoredMedia extends Size {
  id: string;
  type: 'image' | 'video' | 'audio';
  file: File;
  preview: Blob;
  thumb: Blob;
  duration: number;
  hasSound: boolean;
}

export interface Media extends StoredMedia {
  previewUrl: string;
  thumbUrl: string;
  /** Plays the original clip or song. Empty for photos. */
  videoUrl: string;
}

export const withUrls = (media: StoredMedia): Media => ({
  ...media,
  previewUrl: URL.createObjectURL(media.preview),
  thumbUrl: URL.createObjectURL(media.thumb),
  videoUrl: media.type !== 'image' ? URL.createObjectURL(media.file) : '',
});

function shrink(source: CanvasImageSource, size: Size, side: number, type: string): Promise<Blob> {
  const scale = Math.min(1, side / Math.max(size.width, size.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(size.width * scale));
  canvas.height = Math.max(1, Math.round(size.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not create a canvas.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new Error('The preview could not be made.'));
    }, type, 0.88);
  });
}

async function importImage(file: File): Promise<StoredMedia> {
  const image = await loadImage(file);
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  // Keep transparency for the file types that can have it.
  const type = /png|webp|gif|avif|svg/.test(file.type) ? 'image/png' : 'image/jpeg';
  const preview = await shrink(image, size, PREVIEW_SIDE, type);
  const thumb = await shrink(image, size, THUMB_SIDE, type);
  return { id: newId(), type: 'image', file, preview, thumb, ...size, duration: 0, hasSound: false };
}

async function importVideo(file: File): Promise<StoredMedia> {
  const input = openMedia(file);
  try {
    const { video, audio, start, duration } = await openVideo(input);
    const size = { width: await video.getDisplayWidth(), height: await video.getDisplayHeight() };
    const sample = await new VideoSampleSink(video).getSample(start + 0.001);
    if (!sample) throw new Error('No picture could be read from this clip.');
    const { painter } = await createPainter(video, size);
    try {
      painter.paint(sample, fitMedia(place(''), size, size));
      const preview = await shrink(painter.canvas, size, PREVIEW_SIDE, 'image/jpeg');
      const thumb = await shrink(painter.canvas, size, THUMB_SIDE, 'image/jpeg');
      return { id: newId(), type: 'video', file, preview, thumb, ...size, duration, hasSound: audio !== null };
    } finally {
      sample.close();
      painter.dispose();
    }
  } finally {
    input.dispose();
  }
}

/** A song of your own. It has no picture, so the picture fields stay empty. */
export const importSong = (file: File, duration: number): StoredMedia =>
  ({ id: newId(), type: 'audio', file, preview: new Blob(), thumb: new Blob(), width: 0, height: 0, duration, hasSound: true });

const looksLikeVideo = (file: File) => file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(file.name);

export const importFile = (file: File): Promise<StoredMedia> => (looksLikeVideo(file) ? importVideo(file) : importImage(file));
