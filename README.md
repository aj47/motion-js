# motion-js

Motion graphics written as plain JavaScript on a canvas, rendered to MP4 by headless Chrome. Each frame goes straight from the canvas into Chrome's hardware H.264 encoder through WebCodecs, with no per-frame screenshots and no ffmpeg in the loop.

<img src="docs/example.png" width="240" alt="Last frame of examples/scene.js">

## Why

Three real 1080×1920 explainer scenes (668 frames) rendered on an M1 Pro, median of five runs:

| Engine | Total | Frames/s |
|---|---|---|
| **motion-js (canvas in headless Chrome + WebCodecs)** | **6.9 s** | **97** |
| fframes (Rust, Skia on Metal) | 8.3 s | 81 |
| Raw JS in Node + Skia (CPU) → ffmpeg | 12.9 s | 52 |
| Remotion, tuned (concurrency 8, VideoToolbox) | 15.5 s | 43 |
| Remotion, defaults (concurrency 2, x264) | 18.2 s | 37 |

The examples in this repo render at 130–170 frames/s on the same machine.

## Quick start

You need Node 20+ and Google Chrome.

```sh
git clone https://github.com/aj47/motion-js && cd motion-js
npm install
npm run example            # out/scene.mp4
npm run example:3d         # out/scene3d.mp4 (three.js)
npm run stills             # out/stills/*.png
```

Chrome is found at its default install path on macOS and Windows, and as `google-chrome` on Linux. Set `CHROME=/path/to/chrome` to use another build.

## A scene

A scene is one ES module whose default export describes the video and paints a frame:

```js
import * as K from "/kit/kit.js";

export default {
  width: 1080, height: 1920, fps: 30, frames: 150, background: "#0a0b0c",
  fonts: [["Geist", "fonts/Geist-Bold.ttf", "700"]],   // url relative to the project dir
  async setup(env) { /* env.image(url), env.json(url), env.canvas(w, h) */ },
  draw(ctx, f, env) {
    const s = K.spring(f, env.fps, { damping: 12 });
    K.pop(ctx, s, 540, 960, () =>
      K.text(ctx, "hello", 540, 900, K.font("Geist", 120, 700), "#fff", { align: "center" }));
  },
};
```

`draw` must be a pure function of the frame number `f`. Frames render in any order (stills, scrubbing), so don't use `Date`, `performance.now`, timers, CSS transitions or `Math.random`; use `K.hash(a, b, c)` for noise. Load fonts, images and models in `setup`, never in `draw`.

## Commands

```sh
node kit/render.js <project-dir> <scene.js> render out/video.mp4 [--from 120 --to 300] [--bitrate 16e6]
node kit/render.js <project-dir> <scene.js> stills out/stills 0,45,90,300
node kit/render.js <project-dir> <scene.js> preview 4777     # scrub/play page in your browser
```

The project dir is served at `/p/` and the kit at `/kit/`, so scene asset URLs are relative to the project dir. Each render uses a throwaway Chrome profile. To use it from another project, `npm install github:aj47/motion-js` and run `npx motion-js <project-dir> <scene.js> render out.mp4`.

The output is video only. Add audio afterwards:

```sh
ffmpeg -i out/video.mp4 -i mix.wav -c:v copy -c:a aac -b:a 192k -shortest out/final.mp4
```

## Transparent video

Set `background: "transparent"` in the scene and render to a `.mov`:

```sh
node kit/render.js <project-dir> <scene.js> render out/overlay.mov
```

That writes ProRes 4444 with an alpha channel, ready to drop over footage in an editor. It needs `ffmpeg` on your PATH (or `FFMPEG=/path/to/ffmpeg`) and is slower than MP4, because frames are read back from the canvas and encoded on the CPU. `stills` PNGs are transparent too, and `preview` shows a checkerboard. Leaving `background` out still means black.

## Kit

`kit/kit.js` is a small set of pure helpers:

- **Timing:** `lerp`, `interp(f, xs, ys, ease)`, `ease.inOut|out|in`, `spring(frame, fps, {mass, stiffness, damping})` (closed form; same curves and defaults as Remotion's `spring`), `sceneAt` (which scene of a timeline is live, with its local frame and duration).
- **Noise:** `hash`.
- **Text:** `font`, `metrics`, `textW`, `text(ctx, s, x, y, font, color, {align, lh, stroke, strokeW})`, `wrap`, `para`.
- **Shapes:** `box` (rounded rect, optional dash), `chip`, `circle`, `line`, `arc` (degrees clockwise from 12 o'clock), `image` (cover or contain).
- **Transforms:** `pop` (spring scale and fade around a point), `stage` (centred local space with scale), `alpha`, `clip`.
- **Layout:** `row`, `col`, `grid`. Measure text with `textW` instead of guessing widths.

## 3D

three.js 0.186.1 is bundled at `/kit/vendor/three/three.module.js`. Make a `WebGLRenderer` on `env.canvas()` in `setup`, render it in `draw`, and `ctx.drawImage` it into the frame; see [`examples/scene3d.js`](examples/scene3d.js). Drive animation from `f` only (`mixer.setTime(f / fps)`, never `THREE.Clock`).

## Coming from Remotion

`interpolate` → `K.interp` / `K.lerp`, `spring` → `K.spring` with the same config, `<Sequence from>` → `K.sceneAt`, flex rows → `K.row` with measured widths, `transform: scale` → `K.pop` / `K.stage`, group `opacity` → `K.alpha`.

## Limits

- No alpha in `.mp4`: H.264 has no transparency, so a transparent scene comes out on black. Use `.mov` (see [Transparent video](#transparent-video)).
- No audio in the scene: mix it with ffmpeg after rendering.
- Hardware encoding needs a GPU Chrome can use. Sandboxes that block it (macOS VideoToolbox error `-12908`) make `render` fail.

## License

MIT. three.js is MIT, © three.js authors (`kit/vendor/three/LICENSE`). mp4-muxer is MIT.
