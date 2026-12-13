// Bundled ffmpeg/ffprobe bridge.
//
// Chromium (Electron) cannot decode legacy containers such as RealMedia
// (.rm/.rmvb), DivX-era AVI, FLV, WMV…; a real decoder is required. We ship
// the ffmpeg + ffprobe binaries inside the app package and use them only as a
// *fallback*: files that the browser can play natively keep the fast native
// path, and anything else is decoded/remuxed to an MP4/WebM the <video> element
// can play. This is what makes "most old and new formats" work without hurting
// quality, smoothness or speed for normal files.
//
// Binaries live in desktop/resources/ffmpeg/ and are copied into the packaged
// app by electron-builder's extraResources (package.json -> build.extraResources),
// landing in <app>/resources/ffmpeg. If they are missing (e.g. a dev run without
// a full build) every call fails gracefully and the UI shows the normal
// "cannot play" state.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { fileURLToPath } = require("url");

const IS_WIN = process.platform === "win32";
const EXE = IS_WIN ? ".exe" : "";
const BIN_DIR = path.join(__dirname, "resources", "ffmpeg");

let ffmpegPath = "";
let ffprobePath = "";

function pick(dir) {
  const f = path.join(dir, "ffmpeg" + EXE);
  const p = path.join(dir, "ffprobe" + EXE);
  return [fs.existsSync(f) ? f : "", fs.existsSync(p) ? p : ""];
}

try {
  [ffmpegPath, ffprobePath] = pick(BIN_DIR);
  // Portable build: resources may sit next to the executable instead.
  if (!ffmpegPath && process.resourcesPath) {
    [ffmpegPath, ffprobePath] = pick(path.join(process.resourcesPath, "ffmpeg"));
  }
} catch {
  /* no ffmpeg */
}

const haveFfmpeg = () => !!ffmpegPath && !!ffprobePath;

/** Convert a file:// URL or bare path to a filesystem path. */
function toPath(target) {
  if (typeof target !== "string" || !target) return "";
  if (target.startsWith("file:")) {
    try {
      return fileURLToPath(target);
    } catch {
      return decodeURIComponent(target.replace(/^file:\/\//, ""));
    }
  }
  return target;
}

function run(cmd, args, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => {
      if (!settled) {
        settled = true;
        resolve(v);
      }
    };
    let child;
    try {
      child = execFile(
        cmd,
        args,
        { timeout: timeoutMs || 15000, maxBuffer: 1024 * 1024 * 32 },
        (err, stdout, stderr) => {
          done({ ok: !err, stdout: String(stdout || ""), stderr: String(stderr || "") });
        }
      );
    } catch (e) {
      done({ ok: false, stdout: "", stderr: String((e && e.message) || e) });
      return;
    }
    child.on("error", (e) => done({ ok: false, stdout: "", stderr: String(e.message || e) }));
  });
}

/** Probe a file: does it have a video and/or audio stream Chromium can handle? */
async function probe(target) {
  if (!haveFfmpeg()) return { ok: false, reason: "no-ffmpeg" };
  const file = toPath(target);
  if (!file || !fs.existsSync(file)) return { ok: false, reason: "missing" };
  const r = await run(
    ffprobePath,
    ["-v", "error", "-show_entries", "stream=codec_type,codec_name", "-of", "json", file],
    20000
  );
  if (!r.ok) return { ok: false, reason: "probe-failed", detail: r.stderr.slice(0, 400) };
  let streams = [];
  try {
    const j = JSON.parse(r.stdout);
    streams = Array.isArray(j.streams) ? j.streams : [];
  } catch {
    return { ok: false, reason: "probe-parse" };
  }
  return {
    ok: true,
    video: streams.some((s) => s.codec_type === "video"),
    audio: streams.some((s) => s.codec_type === "audio"),
    codecs: streams.map((s) => `${s.codec_type}:${s.codec_name}`),
  };
}

/**
 * Decode to a browser-playable MP4 (H.264 + AAC, CRF 18 ≈ visually lossless).
 * `faststart` moves the moov atom to the front so playback starts immediately.
 * This runs only for files Chromium could not play natively.
 */
async function transcode(target) {
  if (!haveFfmpeg()) return { ok: false, reason: "no-ffmpeg" };
  const file = toPath(target);
  if (!file || !fs.existsSync(file)) return { ok: false, reason: "missing" };

  // Know whether the source really has a picture — an audio-only .rm must be
  // treated as audio, not as a black video.
  const info = await probe(file);
  const hasVideo = !!(info.ok && info.video);
  const hasAudio = !!(info.ok && info.audio);

  const dir = path.join(os.tmpdir(), "mo-player-media");
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    /* ignore */
  }
  const out = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`);

  const base = ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-map", "0:v:0?", "-map", "0:a:0?"];

  // 1) Fast path: remux only, no re-encode — perfect quality and near-instant
  //    for H.264/AAC already sitting in a foreign container (AVI/MKV/…).
  const remux = await run(ffmpegPath, [...base, "-c", "copy", "-movflags", "+faststart", out], 10 * 60 * 1000);
  if (remux.ok && fs.existsSync(out) && fs.statSync(out).size > 0) {
    return { ok: true, path: out, hasVideo, hasAudio, remuxed: true };
  }
  try {
    fs.unlinkSync(out);
  } catch {
    /* ignore */
  }

  // 2) Slow path: decode + re-encode (DivX, RealVideo, VP6, AC3…).
  const args = [
    ...base,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
    "-profile:v", "high", "-level", "4.1",
    "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    out,
  ];
  const r = await run(ffmpegPath, args, 10 * 60 * 1000);
  if (!r.ok || !fs.existsSync(out) || fs.statSync(out).size === 0) {
    return { ok: false, reason: "transcode-failed", detail: r.stderr.slice(0, 600) };
  }
  return { ok: true, path: out, hasVideo, hasAudio, remuxed: false };
}

/** Remove a temporary transcoded file (fire and forget). */
function cleanup(target) {
  if (!target) return;
  try {
    fs.unlink(toPath(target), () => {});
  } catch {
    /* ignore */
  }
}

module.exports = {
  haveFfmpeg,
  probe,
  transcode,
  cleanup,
  _paths: () => ({ ffmpeg: ffmpegPath, ffprobe: ffprobePath }),
  _toPath: toPath,
};
