# POSTer

A personal web app for laying out Instagram carousel posts with photos and videos. It runs entirely in the browser, so media never leaves the device.

**Status:** milestone 1, a bare page that tests video export on a real iPhone.

## Run it

```bash
npm install
npm run dev
```

`npm run build` type-checks and writes the site to `dist`.

## How export works

- `src/geometry.ts`: slide size, frames and crop calculations.
- `src/export.ts`: draws each frame to a canvas, encodes H.264 and AAC with WebCodecs, and packages the MP4 with Mediabunny.
- `src/audio.ts`: places sound by its original timestamps, so it stays in sync.
- `src/hdr.ts`: converts iPhone HDR (HLG) colours when the browser doesn't.
- `src/h264.ts`: reads the real brightness range from the encoded video.
- `src/report.ts`: the test report.

Found on iOS 26.5 Safari in the Simulator, and handled here:

- Drawing a video frame with a source rectangle ignores the rectangle and squashes the whole picture in.
- HLG frames are drawn with their raw values and labelled as SDR, so they look washed out.
- The H.264 encoder reports full range brightness while writing limited range.

## Third-party code

- [Mediabunny](https://github.com/Vanilagy/mediabunny) and `@mediabunny/aac-encoder`, MPL-2.0.
- `@mediabunny/aac-encoder` contains [FFmpeg](https://ffmpeg.org/)'s AAC encoder, LGPL-2.1-or-later. It loads only if the browser has no AAC encoder.
