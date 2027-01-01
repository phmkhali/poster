# POSTer

POSTer is a small web app I made for putting together Instagram carousels. You drop in your photos and videos, arrange them across the slides, see right away how the swipe will look, and export everything ready to post. It lives in a pixel-art cabin with a fireplace, a lot of plants and a white sheep, because editing should feel cozy.

## Inspired by SCRL

The idea and the way it works come from [SCRL](https://apps.apple.com/us/app/scrl/id1289057196), the carousel app by Appostrophe AB. All credit for the original concept goes to them. If you want a polished app with templates, text and stickers, go get theirs, it's great.

POSTer is my own build and not connected to SCRL, Appostrophe AB or Instagram in any way. No code, artwork or templates were taken from them.

## Personal use only

I built this for myself. It's a hobby project, it's not for sale and it's not meant to be used commercially. You're welcome to look around and see how it works, but please keep it to personal use.

## What it can do

**Laying things out**

- Carousels with up to 20 slides in 4:5, 16:9, 1:1, 3:4 or 9:16
- Pick several photos and videos at once, and they fill the slides in the order you chose them
- 16 layouts, from one full picture to a grid of nine, for one slide or all of them
- Zoom, move, rotate and flip anything inside its frame, and swap two pictures by holding and dragging
- Gap, margin, rounded corners and background colour, again per slide or for the whole carousel
- A live strip of all slides while you edit, plus a preview that swipes like the real post

**Exporting**

- Exports follow the resolution you put in, up to 4K (or 1080p if you want smaller files)
- Download everything at once, or tick only the slides you need
- Videos come out as MP4 at 30 frames per second with their sound and normal (not HDR) colours, photos as JPEG
- On an iPhone the slides go straight to Photos through the share sheet

**Music while you edit**

- Search for a song, or use a file of your own, and cut a snippet of up to 60 seconds
- It loops in the background, starts over in the preview and can be muted any time
- The song isn't part of the exported files, so you add it in Instagram when you post

**The cozy part**

- Day and night version of the cabin, by the clock or with the moon button
- Every carousel stands on your shelf as a framed picture, and you can rename it by clicking its name
- You can pet the sheep. It looks up from its hay, hops and goes back to eating

## Good to know

- There is no account and no server. Your photos, videos and carousels stay in your browser, so clearing the website data deletes them.
- The song search is the one thing that goes online. It sends your search words to [Audius](https://audius.co), and the songs stream from there. They're by independent artists, so you won't find most chart music. Audius has its own [privacy policy](https://audius.co/legal/privacy-policy) and [API terms](https://audius.co/legal/api-terms).
- Instagram compresses uploads on its side, so 4K mostly pays off for the copies you keep.
- It's made for Safari on a recent iPhone and for desktop browsers. 4K video takes a while on a phone, and long clips may need the 1080p setting.

## Run it yourself

```bash
npm install
npm run dev
```

`npm run build` checks the types and writes the finished site to `dist`.

## Under the hood

It's React and TypeScript, and everything happens in the browser.

- `src/core` holds a carousel as plain data, with layouts, crops, undo and autosave. The editor and the export use the same geometry, so what you see is what you get.
- `src/media` opens photos and clips, and encodes the videos with WebCodecs. It also takes care of sound sync, iPhone HDR colours and the music.
- `src/art` draws all the pixel art in code, including the sheep.
- `tools/font.py` builds the pixel font from letters drawn dot by dot on a 5×7 grid.
- `src/ui` is everything you click on.

## Third-party code

- [React](https://react.dev) and [fflate](https://github.com/101arrowz/fflate), MIT
- [Mediabunny](https://github.com/Vanilagy/mediabunny) and `@mediabunny/aac-encoder`, MPL-2.0
- `@mediabunny/aac-encoder` contains the AAC encoder from [FFmpeg](https://ffmpeg.org/), LGPL-2.1-or-later. It only loads if the browser can't encode AAC itself.
