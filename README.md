# POSTer

A personal web app for laying out Instagram carousel posts with photos and videos. It runs entirely in the browser, so media never leaves the device.

**Status:** early. The editor, layouts, cropping and export work. Trimming clips, custom layouts and the cabin theme are still to come, and the export needs testing on a real iPhone.

## Run it

```bash
npm install
npm run dev
```

`npm run build` type-checks and writes the site to `dist`.

## How it works

- `src/core/model.ts`: the project as plain data, the layout presets and every change you can make to a carousel.
- `src/core/geometry.ts`: turns layouts and crops into pixels. The editor and the export both use it, so they match.
- `src/core/store.ts` and `db.ts`: undo, and autosave to this browser's IndexedDB.
- `src/media/library.ts`: opens photos and clips, and makes smaller copies for the editor.
- `src/media/export.ts`: draws each slide, encodes H.264 and AAC with WebCodecs, and packages the MP4 with Mediabunny. Shorter clips loop, and only the first clip with sound is heard.
- `src/media/audio.ts`: places sound by its original timestamps, so it stays in sync.
- `src/media/hdr.ts`: converts iPhone HDR (HLG) colours when the browser doesn't.
- `src/media/h264.ts`: reads the real brightness range from the encoded video.
- `src/ui`: the React interface.

Found on iOS 26.5 Safari in the Simulator, and handled here:

- Drawing a video frame with a source rectangle ignores the rectangle and squashes the whole picture in.
- HLG frames are drawn with their raw values and labelled as SDR, so they look washed out.
- The H.264 encoder reports full range brightness while writing limited range.

## Third-party code

- [React](https://react.dev) and [fflate](https://github.com/101arrowz/fflate), MIT.
- [Mediabunny](https://github.com/Vanilagy/mediabunny) and `@mediabunny/aac-encoder`, MPL-2.0.
- `@mediabunny/aac-encoder` contains [FFmpeg](https://ffmpeg.org/)'s AAC encoder, LGPL-2.1-or-later. It loads only if the browser has no AAC encoder.
