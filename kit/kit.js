// Motion kit for raw JS canvas scenes. Every helper is pure: the frame number is the only clock.
// Import from a scene: import * as K from "/kit/kit.js";

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** Linear map of f from [a, b] to [x, y], clamped (Remotion's interpolate with clamp). */
export const lerp = (f, a, b, x, y) => (b === a ? (f < a ? x : y) : x + (y - x) * clamp((f - a) / (b - a), 0, 1));
/** Piecewise linear through (xs[i], ys[i]), clamped at both ends. */
export function interp(f, xs, ys, ease = (t) => t) {
  if (f <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (f <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * ease((f - xs[i - 1]) / (xs[i] - xs[i - 1]));
  return ys[ys.length - 1];
}
export const ease = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t * t,
};
/** Damped spring 0 → 1 starting at frame 0 (closed form; Remotion's defaults are mass 1, stiffness 100, damping 10). */
export function spring(frame, fps, { mass = 1, stiffness = 100, damping = 10 } = {}) {
  if (frame <= 0) return 0;
  const t = frame / fps, w0 = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass));
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t)); }
  if (z === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const r1 = -w0 * (z - Math.sqrt(z * z - 1)), r2 = -w0 * (z + Math.sqrt(z * z - 1));
  return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
}
/** Deterministic hash in [0, 1) for noise, rain, jitter. Never use Math.random. */
export function hash(a, b = 0, c = 0) {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ---------- text ----------
/** CSS-style font string with fallbacks for symbols (✓ ✗ →) and CJK. */
export const font = (family, size, weight = 400) => `${weight} ${size}px "${family}", "Apple Symbols", "Hiragino Sans", sans-serif`;
const mcache = new Map();
/** Ascent/descent of a font (CSS line-height: normal ≈ asc + desc). */
export function metrics(ctx, f) {
  let m = mcache.get(f);
  if (!m) { ctx.font = f; const t = ctx.measureText("Hg"); m = { asc: t.fontBoundingBoxAscent, desc: t.fontBoundingBoxDescent }; m.h = m.asc + m.desc; mcache.set(f, m); }
  return m;
}
export function textW(ctx, s, f) { ctx.font = f; return ctx.measureText(s).width; }
/** Draw s with its CSS box top-left at (x, y). align: left|center|right moves x to that edge. Returns {w, h}. */
export function text(ctx, s, x, y, f, color, { lh = null, align = "left", stroke = null, strokeW = 0 } = {}) {
  const m = metrics(ctx, f), h = lh ?? m.h, w = textW(ctx, s, f);
  const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const by = y + (h - m.h) / 2 + m.asc;
  ctx.font = f; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  if (stroke) { ctx.lineJoin = "round"; ctx.lineWidth = strokeW; ctx.strokeStyle = stroke; ctx.strokeText(s, x0, by); } // stroke first = CSS paint-order: stroke fill
  ctx.fillStyle = color; ctx.fillText(s, x0, by);
  return { w, h };
}
/** Word-wrap s to maxW. Returns lines of {s, w}. */
export function wrap(ctx, s, f, maxW) {
  const words = s.split(/\s+/), lines = []; let cur = "";
  for (const wd of words) { const t = cur ? cur + " " + wd : wd; if (cur && textW(ctx, t, f) > maxW) { lines.push(cur); cur = wd; } else cur = t; }
  if (cur) lines.push(cur);
  return lines.map((l) => ({ s: l, w: textW(ctx, l, f) }));
}
/** Paragraph: wrapped lines, each aligned inside [x, x + maxW]. Returns total height. */
export function para(ctx, s, x, y, maxW, f, color, { lh = 1.2, align = "left" } = {}) {
  const size = parseFloat(f.match(/(\d+(?:\.\d+)?)px/)[1]), step = size * lh, lines = wrap(ctx, s, f, maxW);
  lines.forEach((l, i) => text(ctx, l.s, align === "center" ? x + maxW / 2 : align === "right" ? x + maxW : x, y + i * step, f, color, { lh: step, align }));
  return lines.length * step;
}

// ---------- shapes ----------
export function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
/** CSS-like box: border drawn inside the box like border-box. */
export function box(ctx, x, y, w, h, { r = 0, fill = null, stroke = null, lw = 0, dash = null } = {}) {
  if (fill) { rrect(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); }
  if (stroke && lw) {
    ctx.save(); if (dash) ctx.setLineDash(dash);
    rrect(ctx, x + lw / 2, y + lw / 2, w - lw, h - lw, Math.max(0, r - lw / 2)); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); ctx.restore();
  }
}
/** A pill or chip: text with padding and border; (x, y) is the top-left. Returns {w, h}. */
export function chip(ctx, s, x, y, f, { color = "#fff", fill = null, border = null, lw = 2, padX = 18, padY = 8, r = 10, align = "left" } = {}) {
  const m = metrics(ctx, f), w = textW(ctx, s, f) + 2 * padX + 2 * lw, h = m.h + 2 * padY + 2 * lw;
  const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  box(ctx, x0, y, w, h, { r, fill, stroke: border, lw });
  text(ctx, s, x0 + lw + padX, y + lw + padY, f, color);
  return { w, h };
}
export function circle(ctx, cx, cy, r, fill) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
export function line(ctx, x1, y1, x2, y2, color, lw = 2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
/** Arc in degrees clockwise from 12 o'clock. */
export function arc(ctx, cx, cy, r, fromDeg, toDeg, color, lw) { ctx.beginPath(); ctx.arc(cx, cy, r, (fromDeg - 90) * Math.PI / 180, (toDeg - 90) * Math.PI / 180); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "butt"; ctx.stroke(); }

// ---------- transforms and layout ----------
/** Run fn with alpha multiplied and a scale around (cx, cy) — a pop-in when s comes from spring(). */
export function pop(ctx, s, cx, cy, fn, { fadeFaster = 1.5 } = {}) {
  if (s <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, s * fadeFaster); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); fn(); ctx.restore();
}
/** Run fn in a w×h local space centred on (cx, cy), scaled by `scale` (like a centred flex stage). */
export function stage(ctx, cx, cy, w, h, scale, fn) { ctx.save(); ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-w / 2, -h / 2); fn(); ctx.restore(); }
/** Run fn with alpha multiplied (group fade). */
export function alpha(ctx, a, fn) { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; fn(); ctx.restore(); }
/** Clip to a rect, then run fn. */
export function clip(ctx, x, y, w, h, fn) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); fn(); ctx.restore(); }
/** Lay items of known widths in a row with gap, centred on cx. Returns the x of each item. */
export function row(widths, gap, cx) {
  const tot = widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1); let x = cx - tot / 2;
  return widths.map((w) => { const x0 = x; x += w + gap; return x0; });
}
/** Stack items of known heights vertically with gap, centred on cy. Returns the y of each item. */
export function col(heights, gap, cy) { return row(heights, gap, cy); }
/** Grid cell centres: n items, `cols` columns of size cell with gap, top-left at (x, y). */
export function grid(n, cols, cell, gap, x, y) {
  return Array.from({ length: n }, (_, i) => ({ x: x + (i % cols) * (cell + gap) + cell / 2, y: y + Math.floor(i / cols) * (cell + gap) + cell / 2 }));
}
/** Draw an image covering (object-fit: cover) or containing the box. */
export function image(ctx, img, x, y, w, h, fit = "cover") {
  const s = fit === "cover" ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height);
  const iw = img.width * s, ih = img.height * s;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); ctx.restore();
}
/** Which scene of a sorted list [{from, ...}] is live at frame f, with local frame and duration. */
export function sceneAt(scenes, f, total) {
  let i = -1; for (let k = 0; k < scenes.length; k++) if (scenes[k].from <= f) i = k;
  if (i < 0) return null;
  const to = scenes[i + 1]?.from ?? total;
  return { ...scenes[i], index: i, f: f - scenes[i].from, dur: Math.max(1, to - scenes[i].from) };
}
