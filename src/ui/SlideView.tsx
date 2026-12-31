import { memo, useEffect, useRef } from 'react';
import { cornerRadius, fitMedia, layoutFrames, type FrameRect } from '../core/geometry';
import type { Placement, Size, Slide } from '../core/model';
import { library } from '../core/store';
import { THUMB_SIDE, type Media } from '../media/library';
import { Icons } from './icons';

interface Props {
  slide: Slide;
  size: Size;
  /** Screen pixels per export pixel. */
  scale: number;
  /** Small, still pictures for thumbnails. */
  small?: boolean;
  playing?: boolean;
  /** The frame whose sound is heard, if any. */
  soundFrame?: string | undefined;
  /** Called when the browser only allows this clip to play silently. */
  onSilenced?: () => void;
  /** Makes frames selectable. The names are frame ids on this slide, so other slides need no redraw. */
  editable?: boolean;
  selectedFrame?: string | undefined;
  liftedFrame?: string | undefined;
  overFrame?: string | undefined;
}

/**
 * A slide drawn at export size and scaled down as a whole. Its frames and crops come from the
 * same functions as the export.
 */
export const SlideView = memo(function SlideView({ slide, size, scale, small, playing, soundFrame, onSilenced, editable, selectedFrame, liftedFrame, overFrame }: Props) {
  const frames = layoutFrames(slide.layout, size, slide.style);
  const radius = cornerRadius(slide.style, size);
  return (
    <div className="slide" style={{ width: size.width * scale, height: size.height * scale }}>
      <div className="slide-page" style={{ width: size.width, height: size.height, transform: `scale(${scale})`, background: slide.style.background }}>
        {frames.map((frame) => {
          const placement = slide.frames[frame.id];
          const media = placement && library.get(placement.mediaId);
          const selected = selectedFrame === frame.id;
          const box = { left: frame.x, top: frame.y, width: frame.width, height: frame.height };
          const content = placement && media
            ? <Picture media={media} placement={placement} frame={frame} scale={scale} small={small} playing={playing} audible={soundFrame === frame.id} onSilenced={onSilenced} />
            : null;
          if (!editable) {
            return <div key={frame.id} className={`frame${content ? '' : ' frame-empty'}`} style={{ ...box, borderRadius: radius }}>{content}</div>;
          }
          return (
            <div key={frame.id} style={box} className={['frame-slot', selected && 'selected', liftedFrame === frame.id && 'lifted', overFrame === frame.id && 'over'].filter(Boolean).join(' ')}>
              <button type="button" className={`frame${content ? '' : ' frame-empty'}`} style={{ borderRadius: radius }}
                data-slide={slide.id} data-frame={frame.id} aria-pressed={content ? selected : undefined}
                aria-label={content ? `${media!.type === 'video' ? 'Video' : 'Photo'} in frame ${frames.indexOf(frame) + 1}` : `Add to frame ${frames.indexOf(frame) + 1}`}>
                {content ?? <span className="plus" style={{ transform: `scale(${1 / scale})` }}><Icons.add /></span>}
              </button>
              <span className="frame-ring" style={{ borderRadius: radius, borderWidth: 3 / scale }} />
              {selected && content && (
                <span className="grip" data-grip data-slide={slide.id} data-frame={frame.id} title="Drag to swap" style={{ transform: `scale(${1 / scale})` }}><Icons.grip /></span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});

interface PictureProps {
  media: Media; placement: Placement; frame: FrameRect; scale: number;
  small?: boolean | undefined; playing?: boolean | undefined; audible: boolean; onSilenced?: (() => void) | undefined;
}

function Picture({ media, placement, frame, scale, small, playing, audible, onSilenced }: PictureProps) {
  const fit = fitMedia(placement, media, frame);
  const style = { width: fit.width, height: fit.height, transform: `matrix(${fit.matrix.join(',')})` };
  // Small frames look the same with the thumbnail, and a grid of large pictures could fill a phone's memory.
  const sharpEnough = Math.max(fit.width, fit.height) * scale * devicePixelRatio <= THUMB_SIDE * 1.2;
  const video = useRef<HTMLVideoElement>(null);
  const live = media.type === 'video' && playing;

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.muted = !audible;
    // Low Power Mode can refuse to play. The still picture underneath stays visible.
    element.play().catch((error: unknown) => {
      // iOS allows sound only right after a tap, so a clip reached by swiping may have to play silently.
      if (!audible || !(error instanceof DOMException) || error.name !== 'NotAllowedError') return;
      element.muted = true;
      element.play().catch(() => {});
      onSilenced?.();
    });
  }, [live, audible, onSilenced]);

  return (
    <>
      <img src={small || sharpEnough ? media.thumbUrl : media.previewUrl} style={style} alt="" draggable={false} />
      {live && <video ref={video} src={media.videoUrl} style={style} muted playsInline loop autoPlay preload="auto" disablePictureInPicture />}
      {media.type === 'video' && small && <span className="video-mark" style={{ transform: `scale(${1 / scale})` }}><Icons.film /></span>}
    </>
  );
}
