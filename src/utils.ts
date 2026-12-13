import { useEffect, useState } from "react";
import type { SubCue } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Directory part of an absolute path (works with / and \). */
export const dirOfPath = (p: string) => p.replace(/[\\/][^\\/]*$/, "");

/** Build a file:// URL in the renderer (Node's pathToFileURL lives in main). */
export const pathToFileUrl = (p: string) => {
  const parts = p.replace(/\\/g, "/").split("/").filter(Boolean);
  // Keep a Windows drive letter (C:) unescaped; encode everything else.
  const enc = parts.map((part) => (/^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)));
  return "file:///" + enc.join("/");
};

/** Same location, tolerant of slashes/case (file:// URLs from main). */
export const sameUrl = (a: string, b: string) =>
  a.replace(/\\/g, "/").toLowerCase() === b.replace(/\\/g, "/").toLowerCase();

/** Guard for the saved playlist in localStorage. */
export const isValidPlaylist = (v: unknown): boolean =>
  Array.isArray(v) &&
  v.every(
    (i) =>
      i &&
      typeof i === "object" &&
      typeof (i as { name?: unknown }).name === "string" &&
      typeof (i as { url?: unknown }).url === "string" &&
      typeof (i as { id?: unknown }).id === "string",
  );

/**
 * "منع الإشعارات" (desktop): hold the player above popup windows such as IDM
 * while media is loaded/playing or the window is fullscreen. The app itself
 * never raises a notification; this is the always-on-top decision used by App.
 */
export const shouldStayOnTop = (playing: boolean, fullscreen: boolean, hasMedia = false) => playing || fullscreen || hasMedia;

export function fmtTime(s: number, forceHours = false) {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 || forceHours ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function fmtSize(bytes?: number) {
  if (!bytes && bytes !== 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

// Containers the browser can usually open (mp4/webm/mkv/mov/ogv/…). Legacy
// containers (avi/flv/wmv/rm/…) are listed too — Chromium often demuxes them —
// and anything it can't decode falls back to the desktop remuxer (ffmpeg).
const VIDEO_EXT = [
  "mp4", "m4v", "mkv", "webm", "mov", "avi", "ogv", "wmv", "flv", "ts", "mpg", "mpeg", "3gp",
  "m2ts", "mts", "vob", "mxf", "divx", "asf", "f4v", "mpe", "mpv", "m2v", "3g2", "qt",
];
const AUDIO_EXT = [
  "mp3", "flac", "wav", "ogg", "oga", "m4a", "aac", "opus", "wma", "weba",
  "aiff", "aif", "ape", "mka", "ac3", "dts", "amr", "au", "ra", "ram", "mid", "midi",
];
// RealMedia (.rm/.rmvb/.ra/.ram) — only playable after the desktop remuxer
// decodes them; Chromium has no RealMedia decoder.
const RARE_EXT = ["rm", "rmvb"];
const SUB_EXT = ["srt", "vtt", "ass", "ssa", "sub", "idx"];

export const extOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");
export const stripExt = (name: string) => name.replace(/\.[^./\\]+$/, "");

export const isSubFile = (f: File) => SUB_EXT.includes(extOf(f.name));
export const isAudioName = (name: string, type = "") => type.startsWith("audio/") || AUDIO_EXT.includes(extOf(name));
/** RealMedia and similar containers Chromium cannot decode on its own. */
export const isRareName = (name: string) => RARE_EXT.includes(extOf(name));
export const isMediaFile = (f: File) =>
  (f.type && (f.type.startsWith("video/") || f.type.startsWith("audio/"))) ||
  VIDEO_EXT.includes(extOf(f.name)) ||
  AUDIO_EXT.includes(extOf(f.name)) ||
  isRareName(f.name);

export const ACCEPT_ALL = [
  "video/*",
  "audio/*",
  ...VIDEO_EXT.map((e) => "." + e),
  ...AUDIO_EXT.map((e) => "." + e),
  ...RARE_EXT.map((e) => "." + e),
  ...SUB_EXT.map((e) => "." + e),
].join(",");
export const ACCEPT_SUB = SUB_EXT.map((e) => "." + e).join(",");

export const naturalSort = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/* ------------------------------------------------------------------ */
/*  Subtitles                                                         */
/* ------------------------------------------------------------------ */

function parseTimestamp(ts: string): number {
  const parts = ts
    .trim()
    .replace(",", ".")
    .split(":")
    .map((p) => parseFloat(p));
  if (parts.some((p) => isNaN(p))) return NaN;
  return parts.reduce((acc, v) => acc * 60 + v, 0);
}

const cleanText = (s: string) =>
  s
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\\N/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\h/g, " ")
    .trim();

function parseSrtVtt(text: string): SubCue[] {
  const cues: SubCue[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n");
    const idx = lines.findIndex((l) => l.includes("-->"));
    if (idx < 0) continue;
    const sep = lines[idx].indexOf("-->");
    const a = lines[idx].slice(0, sep);
    // Guard the end timestamp: one malformed line must not throw away the whole file.
    const b = (lines[idx].slice(sep + 3).trim().split(/\s+/)[0]) ?? "";
    const start = parseTimestamp(a);
    const end = parseTimestamp(b);
    const body = cleanText(lines.slice(idx + 1).join("\n"));
    if (!isNaN(start) && !isNaN(end) && body) cues.push({ start, end, text: body });
  }
  return cues;
}

function parseAss(text: string): SubCue[] {
  const cues: SubCue[] = [];
  let startIdx = 1;
  let endIdx = 2;
  let textIdx = 9;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("Format:") && line.includes("Start")) {
      const cols = line.slice(7).split(",").map((c) => c.trim());
      startIdx = cols.indexOf("Start");
      endIdx = cols.indexOf("End");
      textIdx = cols.indexOf("Text");
    } else if (line.startsWith("Dialogue:")) {
      const parts = line.slice(9).split(",");
      const start = parseTimestamp(parts[startIdx] ?? "");
      const end = parseTimestamp(parts[endIdx] ?? "");
      const body = cleanText(parts.slice(textIdx).join(","));
      if (!isNaN(start) && !isNaN(end) && body) cues.push({ start, end, text: body });
    }
  }
  return cues;
}

export function parseSubtitles(text: string, ext: string): SubCue[] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r/g, "");
  const cues = ext === "ass" || ext === "ssa" ? parseAss(clean) : parseSrtVtt(clean);
  return cues.sort((a, b) => a.start - b.start);
}

export async function readTextFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    // Most Arabic subtitle files are saved as Windows-1256
    return new TextDecoder("windows-1256").decode(buf);
  }
}

/** Returns the cue text active at time t (binary search by start). */
export function activeCueText(cues: SubCue[], t: number): string {
  if (!cues.length) return "";
  let lo = 0;
  let hi = cues.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) {
      idx = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const out: string[] = [];
  for (let i = idx; i >= 0 && i > idx - 6; i--) {
    if (cues[i].end > t) out.unshift(cues[i].text);
  }
  return out.join("\n");
}

/* ------------------------------------------------------------------ */
/*  Persistent state                                                  */
/* ------------------------------------------------------------------ */

export function usePersistentState<T>(key: string, initial: T, isValid?: (v: unknown) => boolean) {
  const full = "naseem." + key;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(full);
      if (raw === null) return initial;
      const parsed = JSON.parse(raw);
      // A corrupt/unsupported stored value must never crash rendering.
      if (isValid && !isValid(parsed)) return initial;
      const typeOk =
        typeof initial === "string" ? typeof parsed === "string" :
        typeof initial === "number" ? typeof parsed === "number" :
        typeof initial === "boolean" ? typeof parsed === "boolean" : true;
      if (!typeOk) return initial;
      if (initial !== null && typeof initial === "object" && !Array.isArray(initial)) {
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return initial;
        return { ...(initial as object), ...(parsed as object) } as T;
      }
      return parsed as T;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(full, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }, [full, value]);
  return [value, setValue] as const;
}

export const posKey = (key: string) => "naseem.pos." + key;

/* ------------------------------------------------------------------ */
/*  Media time hook (rAF only while playing)                          */
/* ------------------------------------------------------------------ */

export function useMediaTime(el: HTMLMediaElement | null, step = 0) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!el) {
      setT(0);
      return;
    }
    const q = (v: number) => (step ? Math.floor(v / step) * step : v);
    let raf = 0;
    const sync = () => setT(q(el.currentTime));
    const loop = () => {
      sync();
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      sync();
    };
    const syncEvents = ["timeupdate", "seeking", "seeked", "loadedmetadata", "emptied"];
    syncEvents.forEach((e) => el.addEventListener(e, sync));
    el.addEventListener("playing", start);
    el.addEventListener("pause", stop);
    el.addEventListener("ended", stop);
    sync();
    if (!el.paused) start();
    return () => {
      cancelAnimationFrame(raf);
      syncEvents.forEach((e) => el.removeEventListener(e, sync));
      el.removeEventListener("playing", start);
      el.removeEventListener("pause", stop);
      el.removeEventListener("ended", stop);
    };
  }, [el, step]);
  return t;
}

/* ------------------------------------------------------------------ */
/*  Dropped folders                                                   */
/* ------------------------------------------------------------------ */

function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve) => {
    const all: FileSystemEntry[] = [];
    const next = () =>
      reader.readEntries(
        (batch) => {
          if (!batch.length) resolve(all);
          else {
            all.push(...batch);
            next();
          }
        },
        () => resolve(all),
      );
    next();
  });
}

async function walk(entry: FileSystemEntry, out: File[]) {
  if (entry.isFile) {
    const file = await new Promise<File | null>((res) => (entry as FileSystemFileEntry).file(res, () => res(null)));
    if (file) out.push(file);
  } else if (entry.isDirectory) {
    const children = await readAllEntries((entry as FileSystemDirectoryEntry).createReader());
    for (const c of children) await walk(c, out);
  }
}

export async function collectDropped(dt: DataTransfer): Promise<File[]> {
  const entries = Array.from(dt.items ?? [])
    .map((i) => (typeof i.webkitGetAsEntry === "function" ? i.webkitGetAsEntry() : null))
    .filter((e): e is FileSystemEntry => !!e);
  const fallback = Array.from(dt.files ?? []);
  if (!entries.length) return fallback;
  const out: File[] = [];
  for (const e of entries) await walk(e, out);
  return out.length ? out : fallback;
}
