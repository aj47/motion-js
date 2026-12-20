// Example motion-js scene: a card pops in, a counter climbs, bars grow, a caption sits low.
// Render: node kit/render.js examples scene.js render out/scene.mp4
import * as K from "/kit/kit.js";

const C = { bg: "#0a0b0c", green: "#3dff7a", text: "#e8eaed", muted: "#9aa0a6", rule: "#3a3f44", red: "#ff4d4d" };
let logo;

export default {
  width: 1080, height: 1920, fps: 30, frames: 150, background: C.bg,
  // [family, url relative to the project dir, weight]. Missing files fail the render loudly.
  fonts: [],
  async setup(env) { void env; logo = null; /* e.g. logo = await env.image("assets/logo.png"); */ },
  draw(ctx, f, env) {
    const s = K.spring(f - 4, env.fps, { damping: 12, mass: 0.6 });
    K.pop(ctx, s, 540, 640, () => {
      K.box(ctx, 140, 440, 800, 400, { r: 28, fill: "rgba(14,16,18,0.92)", stroke: C.rule, lw: 2 });
      K.text(ctx, "TESTS PASSED", 540, 500, K.font("Helvetica Neue", 44, 700), C.muted, { align: "center" });
      const n = Math.round(K.lerp(f, 10, 70, 0, 75));
      K.text(ctx, `${n}%`, 540, 570, K.font("Helvetica Neue", 180, 700), n >= 75 ? C.red : C.green, { align: "center" });
    });
    const xs = K.row(Array(7).fill(80), 30, 540);
    xs.forEach((x, i) => {
      const h = K.lerp(f, 40 + i * 6, 70 + i * 6, 0, 120 + 60 * K.hash(i, 3));
      K.box(ctx, x, 1180 - h, 80, h, { r: 8, fill: i === 6 ? C.red : C.green });
    });
    K.alpha(ctx, K.lerp(f, 90, 100, 0, 1), () =>
      K.text(ctx, "three out of four", 540, 1300, K.font("Helvetica Neue", 82, 800), "#fff", { align: "center", stroke: "#000", strokeW: 14 }));
    if (logo) K.image(ctx, logo, 460, 1500, 160, 160, "contain");
  },
};
