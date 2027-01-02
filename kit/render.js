#!/usr/bin/env node
// motion-js renderer: draws a raw JS canvas scene in headless Chrome and encodes it with WebCodecs
// (hardware H.264, no screenshots, no ffmpeg in the loop). Video only; mux audio with ffmpeg afterwards.
// A .mov output is ProRes 4444 instead, piped through ffmpeg; it keeps alpha when the scene's background is "transparent".
//
//   node render.js <project-dir> <scene.js> render <out.mp4|out.mov> [--from N] [--to M] [--bitrate 16e6]
//   node render.js <project-dir> <scene.js> stills <out-dir> <f1,f2,...>
//   node render.js <project-dir> <scene.js> preview            (serves a scrub/play page; open the printed URL)
//
// The project dir is served at /p/, this kit at /kit/. Scene paths and asset URLs are relative to the project dir.
import http from "node:http";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const [proj, scene, mode = "render", outArg, ...rest] = process.argv.slice(2);
if (!proj || !scene) { console.error("usage: render.js <project-dir> <scene.js> render|stills|preview <out> [...]"); process.exit(2); }
const opt = (k, d) => { const i = rest.indexOf("--" + k); return i >= 0 ? rest[i + 1] : d; };
const KIT = path.dirname(fileURLToPath(import.meta.url)), PROJ = path.resolve(proj);
// mp4-muxer's ESM build, wherever npm put the package (this repo, or hoisted in a project that depends on it)
let MUX = path.dirname(createRequire(import.meta.url).resolve("mp4-muxer"));
while (path.basename(MUX) !== "mp4-muxer") MUX = path.dirname(MUX);
MUX = path.join(MUX, "build", "mp4-muxer.mjs");
const CHROME = process.env.CHROME || {
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
}[process.platform] || "google-chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };

const t0 = performance.now();
let chrome, prof, mov;
// ProRes 4444 encoder: raw RGBA frames on ffmpeg's stdin. `closed` resolves to an error message, or null on success.
function startMov({ width, height, fps }) {
  const ff = spawn(process.env.FFMPEG || "ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", String(fps), "-i", "-",
    "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuva444p10le", "-c:v", "prores_ks", "-profile:v", "4444", "-alpha_bits", "16", "-vendor", "apl0",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", path.resolve(outArg)], { stdio: ["pipe", "ignore", "pipe"] });
  let log = "";
  ff.stderr.on("data", (d) => (log += d));
  ff.stdin.on("error", () => {}); // a dead ffmpeg is reported through `closed`
  const closed = new Promise((ok) => {
    ff.on("error", (e) => ok(e.code === "ENOENT" ? ".mov output needs ffmpeg on your PATH (or set FFMPEG=/path/to/ffmpeg)" : String(e)));
    ff.on("close", (code) => ok(code === 0 ? null : `ffmpeg failed (${code}): ${log.trim()}`));
  });
  return { ff, closed };
}
async function movStep(step, body) {
  if (step === "start") { await mkdir(path.dirname(path.resolve(outArg)), { recursive: true }); mov = startMov(JSON.parse(body)); return null; }
  if (step === "end") { mov.ff.stdin.end(); return mov.closed; }
  return Promise.race([mov.closed, new Promise((ok) => mov.ff.stdin.write(body, (e) => { if (!e) ok(null); }))]);
}
const finished = new Promise((resolve) => {
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    if (req.method === "POST") {
      const bufs = []; for await (const c of req) bufs.push(c); const body = Buffer.concat(bufs);
      if (u.pathname.startsWith("/mov/")) { const err = await movStep(u.pathname.slice(5), body); res.writeHead(err ? 500 : 200); res.end(err || "ok"); return; }
      res.end("ok");
      if (u.pathname === "/video") { await mkdir(path.dirname(path.resolve(outArg)), { recursive: true }); await writeFile(outArg, body); }
      else if (u.pathname === "/still") { await mkdir(outArg, { recursive: true }); await writeFile(path.join(outArg, `frame-${String(u.searchParams.get("f")).padStart(5, "0")}.png`), body); }
      else if (u.pathname === "/progress") process.stderr.write(`  ${body}\n`);
      else if (u.pathname === "/done") { srv.close(); resolve(JSON.parse(body)); }
      return;
    }
    const p = u.pathname === "/" ? path.join(KIT, "page.html") : u.pathname === "/kit/mp4-muxer.mjs" ? MUX : u.pathname.startsWith("/kit/") ? path.join(KIT, u.pathname.slice(5)) : u.pathname.startsWith("/p/") ? path.join(PROJ, decodeURIComponent(u.pathname.slice(3))) : null;
    try { if (!p) throw 0; const b = await readFile(p); res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream", "cache-control": "no-store" }); res.end(b); }
    catch { res.writeHead(404); res.end(); }
  }).listen(mode === "preview" ? +(opt("port", outArg || 4777)) : 0, "127.0.0.1", async () => {
    const q = new URLSearchParams({ mode, scene });
    if (mode === "render") { if (opt("from")) q.set("from", opt("from")); if (opt("to")) q.set("to", opt("to")); if (opt("bitrate")) q.set("bitrate", opt("bitrate")); if (/\.mov$/i.test(outArg || "")) q.set("format", "mov"); }
    if (mode === "stills") q.set("frames", rest[0]);
    const url = `http://127.0.0.1:${srv.address().port}/?${q}`;
    if (mode === "preview") { console.log(`preview: ${url}\n(Ctrl-C to stop; reload the page after editing the scene)`); return; }
    prof = await mkdtemp(path.join(tmpdir(), "motion-js-chrome-"));
    chrome = spawn(CHROME, ["--headless=new", `--user-data-dir=${prof}`, "--no-first-run", "--no-default-browser-check", "--disable-background-timer-throttling", url], { stdio: "ignore" });
  });
});
const r = await finished;
if (r.error && mov) mov.ff.kill();
if (chrome) { chrome.kill(); await new Promise((ok) => setTimeout(ok, 300)); }
if (prof) await rm(prof, { recursive: true, force: true });
if (r.error) { console.error(r.error); process.exit(1); }
console.log(JSON.stringify({ ...r, out: outArg, wall_s: +((performance.now() - t0) / 1000).toFixed(2) }));
