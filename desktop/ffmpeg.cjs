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
const { fileURLToPath, pathToFileURL } = require("url");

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

/** Parse ffprobe's stream list into the renderer's audio-track model. */
function parseStreams(streams) {
  let audioIndex = 0;
  const audioTracks = streams
    .filter((s) => s && s.codec_type === "audio")
    .map((s) => {
      const track = {
        index: audioIndex++,
        streamIndex: Number.isFinite(Number(s.index)) ? Number(s.index) : null,
        codec: s.codec_name || "unknown",
        language: (s.tags && s.tags.language) || "",
        title: (s.tags && s.tags.title) || "",
        channels: Number(s.channels) || 0,
        layout: s.channel_layout || "",
        default: !!(s.disposition && s.disposition.default),
      };
      return track;
    });
  return {
    video: streams.some((s) => s && s.codec_type === "video"),
    audio: audioTracks.length > 0,
    codecs: streams.map((s) => `${s.codec_type}:${s.codec_name}`),
    audioTracks,
  };
}

/** Probe a file, including every audio stream (MKV multi-audio support). */
async function probe(target) {
  if (!haveFfmpeg()) return { ok: false, reason: "no-ffmpeg" };
  const file = toPath(target);
  if (!file || !fs.existsSync(file)) return { ok: false, reason: "missing" };
  const r = await run(
    ffprobePath,
    [
      "-v", "error",
      "-show_entries",
      "stream=index,codec_type,codec_name,channels,channel_layout:stream_tags=language,title:stream_disposition=default",
      "-of", "json", file,
    ],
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
  return { ok: true, ...parseStreams(streams) };
}

/** Build ffmpeg's optional video map and selected audio-stream map. */
function buildMapArgs(hasAudio, audioTrack) {
  return ["-map", "0:v:0?", "-map", hasAudio ? `0:a:${audioTrack}` : "0:a:0?"];
}

/**
 * Decode/remux to a browser-playable MP4. When `audioTrack` is supplied, only
 * that zero-based audio stream is mapped; this is what makes MKV multi-audio
 * selection work even though Chromium does not expose MKV audio tracks.
 */
async function transcode(target, options = {}) {
  if (!haveFfmpeg()) return { ok: false, reason: "no-ffmpeg" };
  const file = toPath(target);
  if (!file || !fs.existsSync(file)) return { ok: false, reason: "missing" };

  const info = await probe(file);
  if (!info.ok) return { ok: false, reason: info.reason || "probe-failed", detail: info.detail };
  const hasVideo = !!info.video;
  const hasAudio = !!info.audio;
  const requested = options && Number.isInteger(options.audioTrack) ? options.audioTrack : null;
  const audioTrack = requested == null ? 0 : requested;
  if (hasAudio && (audioTrack < 0 || audioTrack >= info.audioTracks.length)) {
    return { ok: false, reason: "audio-track-not-found" };
  }

  const dir = path.join(os.tmpdir(), "mo-player-media");
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    /* ignore */
  }
  const out = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`);
  const result = (extra) => ({
    ok: true,
    path: out,
    url: pathToFileURL(out).href,
    hasVideo,
    hasAudio,
    audioTrack,
    ...extra,
  });

  // Map the video and exactly one audio stream. The optional video map also
  // handles audio-only files without creating a black picture.
  const base = [
    "-hide_banner", "-loglevel", "error", "-y", "-i", file,
    ...buildMapArgs(hasAudio, audioTrack),
  ];

  // 1) Fast path: remux only, no re-encode — perfect quality and near-instant
  //    for H.264/AAC already sitting in a foreign container (AVI/MKV/…).
  const remux = await run(ffmpegPath, [...base, "-c", "copy", "-movflags", "+faststart", out], 10 * 60 * 1000);
  if (remux.ok && fs.existsSync(out) && fs.statSync(out).size > 0) {
    return result({ remuxed: true });
  }
  try {
    fs.unlinkSync(out);
  } catch {
    /* ignore */
  }

  // 2) Slow path: decode + re-encode (DivX, RealVideo, VP6, AC3…). Keep the
  // selected audio mapping in this path too, so a later codec fallback cannot
  // silently switch back to the first track.
  const videoArgs = hasVideo
    ? ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-profile:v", "high", "-level", "4.1"]
    : [];
  const args = [
    ...base,
    ...videoArgs,
    "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    out,
  ];
  const r = await run(ffmpegPath, args, 10 * 60 * 1000);
  if (!r.ok || !fs.existsSync(out) || fs.statSync(out).size === 0) {
    return { ok: false, reason: "transcode-failed", detail: r.stderr.slice(0, 600) };
  }
  return result({ remuxed: false });
}

/** Remux one selected audio track for playback. */
async function selectAudio(target, audioTrack) {
  return transcode(target, { audioTrack });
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
  selectAudio,
  cleanup,
  _paths: () => ({ ffmpeg: ffmpegPath, ffprobe: ffprobePath }),
  _toPath: toPath,
  _parseStreams: parseStreams,
  _buildMapArgs: buildMapArgs,
};
