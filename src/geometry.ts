export interface Size { width: number; height: number }
export interface Rect extends Size { x: number; y: number }

/** 4:5, the default Instagram carousel format. */
export const SLIDE: Size = { width: 1080, height: 1350 };

/** The centred part of `source` that fills `frame` completely, with nothing stretched. */
export function coverCrop(source: Size, frame: Size): Rect {
  const scale = Math.max(frame.width / source.width, frame.height / source.height);
  const width = frame.width / scale;
  const height = frame.height / scale;
  return { x: (source.width - width) / 2, y: (source.height - height) / 2, width, height };
}

/** Two horizontal: photo above, video below. */
export const PHOTO_FRAME: Rect = { x: 0, y: 0, width: SLIDE.width, height: SLIDE.height / 2 };
export const VIDEO_FRAME: Rect = { x: 0, y: SLIDE.height / 2, width: SLIDE.width, height: SLIDE.height / 2 };
