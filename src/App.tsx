import { DEFAULT_KEYMAP, getEventKeyString } from "./keymap";
import { AlertTriangle, Loader2, Play, SkipForward, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type InputHTMLAttributes } from "react";
import { attachAudio, resumeAudio, setEq, setPreamp } from "./audio";
import { ControlBar } from "./components/ControlBar";
import { AudioHero } from "./components/AudioHero";
import { HelpDialog, InfoDialog, UrlDialog } from "./components/Dialogs";
import { IdleScreen } from "./components/IdleScreen";
import { PopupMenu } from "./components/PopupMenu";
import { SidePanel } from "./components/SidePanel";
import { StatusBar } from "./components/StatusBar";
import { SubtitleOverlay } from "./components/SubtitleOverlay";
import { TitleBar } from "./components/TitleBar";
import { dictionaries, I18nContext, type Key } from "./i18n";
import { buildContextMenu, buildMenu, buildSpeedMenu, type Actions, type MenuState } from "./menu";
import {
  ACCENTS,
  DEFAULT_AFX,
  DEFAULT_SUB,
  DEFAULT_VFX,
  EQ_PRESETS,
  SPEEDS,
  type Accent,
  type Aspect,
  type AudioFx,
  type AudioTrack,
  type Lang,
  type MenuEntry,
  type PlayMode,
  type PlaylistItem,
  type SubCue,
  type SubStyle,
  type TabId,
  type VideoFx,
} from "./types";
import {
  ACCEPT_ALL,
  ACCEPT_SUB,
  clamp,
  collectDropped,
  extOf,
  fmtSize,
  fmtTime,
  isAudioName,
  isMediaFile,
  isSubFile,
  isValidPlaylist,
  naturalSort,
  parseSubtitles,
  pathToFileUrl,
  sameUrl,
  posKey,
  readTextFile,
  shouldStayOnTop,
  stripExt,
  uid,
  usePersistentState,
} from "./utils";
import { cn } from "./utils/cn";

const DEMO_URL = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
const ASPECT_VALUE: Partial<Record<Aspect, number>> = { "16:9": 16 / 9, "4:3": 4 / 3, "21:9": 21 / 9, "1:1": 1 };

type Full = Actions & {
  speedStep(d: number): void;
  jump(tenths: number): void;
  goTo(where: "start" | "end"): void;
  escape(): void;
  blocked(): boolean;
  ingest(files: File[], o?: { replace?: boolean; play?: boolean }): void;
};

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<unknown>;
}

interface PopupState {
  x: number;
  y: number;
  items: MenuEntry[];
  up?: boolean;
  alignEnd?: boolean;
}

export default function App() {
  /* ------------------------------ settings ------------------------------ */
  const [lang, setLang] = usePersistentState<Lang>("lang", "ar", (v) => v === "ar" || v === "en");
  const [accent, setAccent] = usePersistentState<Accent>("accent", "blue", (v) => typeof v === "string" && ACCENTS.some((a) => a.id === v));
  const [volume, setVolume] = usePersistentState<number>("volume", 0.8);
  const [muted, setMuted] = usePersistentState<boolean>("muted", false);
  const [playMode, setPlayMode] = usePersistentState<PlayMode>("mode", "sequential", (v) => v === "sequential" || v === "all" || v === "one" || v === "shuffle");
  const [panelOpen, setPanelOpen] = usePersistentState<boolean>("panel", false);
  const [showStatus, setShowStatus] = usePersistentState<boolean>("status", true);
  const [startMaximized, setStartMaximized] = usePersistentState<boolean>(
    "startMaximized",
    true,
    (v) => typeof v === "boolean",
  );
  const [vfx, setVfx] = usePersistentState<VideoFx>("vfx", DEFAULT_VFX);
  const [afx, setAfx] = usePersistentState<AudioFx>("afx", DEFAULT_AFX);
  const [sub, setSub] = usePersistentState<SubStyle>("sub", DEFAULT_SUB);
  const [tab, setTab] = useState<TabId>("playlist");
  const [keymap, setKeymap] = usePersistentState<Record<string, string>>("keymap", DEFAULT_KEYMAP);
  // Always-fresh keymap for the key handler (the effect below must not re-register on every remap)
  const keymapRef = useRef(keymap);
  keymapRef.current = keymap;

  const dir = lang === "ar" ? "rtl" : "ltr";
  const t = useCallback((k: Key) => dictionaries[lang][k], [lang]);
  const i18n = useMemo(() => ({ lang, dir: dir as "rtl" | "ltr", t }), [lang, dir, t]);

  /* ------------------------------- media ------------------------------- */
  // The side-panel playlist is the user's personal list: it persists across
  // restarts (metadata + desktop paths, no blob URLs) and stays lightweight.
  const [playlist, setPlaylist] = usePersistentState<PlaylistItem[]>("playlist", [], isValidPlaylist);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const vref = useRef<HTMLVideoElement | null>(null);
  const setVideo = useCallback((el: HTMLVideoElement | null) => {
    vref.current = el;
    setVideoEl(el);
  }, []);
  const [playing, setPlaying] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState(false);
  const [duration, setDuration] = useState(0);
  const [showRemainingTime, setShowRemainingTime] = useState(false);
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [speed, setSpeed] = useState(1);
  const [ab, setAb] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [cues, setCues] = useState<SubCue[]>([]);
  const [subName, setSubName] = useState("");
  const [fallbackIds, setFallbackIds] = useState<Set<string>>(() => new Set());
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [audioTrack, setAudioTrack] = useState<number | null>(null);
  const [audioSwitching, setAudioSwitching] = useState(false);

  /* -------------------------------- UI --------------------------------- */
  const [osd, setOsd] = useState<{ text: string; n: number } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  // Idle pointer: hidden after a short pause, back on the first movement.
  const [cursorHidden, setCursorHidden] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<PopupState | null>(null);
  const [dialog, setDialog] = useState<null | "url" | "info" | "help">(null);
  const [installEvt, setInstallEvt] = useState<InstallEvent | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const subRef = useRef<HTMLInputElement>(null);
  const replaceMode = useRef(true);
  const osdTimer = useRef<number>(undefined);
  const hideTimer = useRef<number>(undefined);
  const cursorTimer = useRef<number>(undefined);
  const clickTimer = useRef<number>(undefined);
  const barHover = useRef(false);
  const probed = useRef<Set<string>>(new Set());
  const probing = useRef(false);
  /** items already sent to the ffmpeg fallback, so we never loop on one file */
  const transcodeTried = useRef<Set<string>>(new Set());
  const audioProbeFor = useRef<string | null>(null);
  const audioRequest = useRef(0);
  const selectedAudioTrackRef = useRef<{ id: string; index: number } | null>(null);
  const pendingPlayback = useRef<{ id: string; time: number; play: boolean } | null>(null);
  const [isDesktop] = useState(() => !!(window as any).moPlayer);

  const current = useMemo(() => playlist.find((i) => i.id === currentId) ?? null, [playlist, currentId]);
  /** latest media item, for timers that fire after the render they came from */
  const currentRef = useRef(current);
  currentRef.current = current;
  const usesFallback = !!current && fallbackIds.has(current.id);
  const graphOk = !current || current.source === "file" || !usesFallback;

  const showOsd = (text: string) => {
    setOsd({ text, n: Date.now() });
    window.clearTimeout(osdTimer.current);
    osdTimer.current = window.setTimeout(() => setOsd(null), 1900);
  };

  /* ------------------------------ helpers ------------------------------ */
  const revokeLater = (items: PlaylistItem[]) => {
    const urls = items.filter((i) => i.source === "file").map((i) => i.url);
    window.setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 2500);
  };

  const resetMediaState = () => {
    setPlaying(false);
    setStopped(false);
    setError(false);
    setDuration(0);
    setDims({ w: 0, h: 0 });
    setAb({ a: null, b: null });
    setCues([]);
    setSubName("");
  };

  const closeMedia = () => {
    (window as any).moPlayer?.cleanup?.(current?.fallbackUrl);
    setCurrentId(null);
    setBuffering(false);
    resetMediaState();
  };

  const selectItem = (id: string) => {
    if (id === currentId) {
      const v = vref.current;
      if (v) {
        v.currentTime = 0;
        v.play().catch(() => {});
      }
      return;
    }
    resetMediaState();
    setBuffering(true);
    setCurrentId(id);
  };

  const loadSubtitle = async (file: File) => {
    try {
      const text = await readTextFile(file);
      const parsed = parseSubtitles(text, extOf(file.name));
      if (!parsed.length) {
        showOsd(t("osd_sub_bad"));
        return;
      }
      setCues(parsed);
      setSubName(file.name);
      setSub((s) => ({ ...s, enabled: true, delay: 0 }));
      showOsd(t("osd_sub_ok"));
    } catch {
      showOsd(t("osd_sub_bad"));
    }
  };

  const urlToItem = (url: string): PlaylistItem => {
    const name = decodeURIComponent(url.split("/").pop()?.split("?")[0] || "media");
    return { id: uid(), key: url, name, url, kind: isAudioName(name) ? "audio" : "video", source: "url" };
  };

  /** Index of the file the user actually picked, so playback starts there. */
  const indexOfUrl = (items: PlaylistItem[], target: string) =>
    items.findIndex((i) => sameUrl(i.url, target));

  /** Folder URLs in natural (name) order — "حسب الترتيب في الفولدر أو ترتيب أنت تحبه". */
  const folderItems = (urls: string[]) =>
    urls
      .slice()
      .sort((a, b) => naturalSort(a.split("/").pop() || a, b.split("/").pop() || b))
      .map(urlToItem);

  const ingest = async (files: File[], o: { replace?: boolean; play?: boolean } = {}) => {
    const media = files.filter(isMediaFile).sort((a, b) => naturalSort(a.name, b.name));
    const subs = files.filter(isSubFile);
    if (!media.length && !subs.length) return;

    let items: PlaylistItem[] = media.map((f) => {
      const p = (f as File & { path?: string }).path;
      return {
        id: uid(),
        key: `${f.name.split(/[\\/]/).pop() || f.name}:${f.size}`,
        name: f.name.split(/[\\/]/).pop() || f.name,
        // Blob URL keeps the audio graph (EQ) working during this session; the
        // desktop path is stored so the saved playlist can reopen the file.
        url: URL.createObjectURL(f),
        kind: isAudioName(f.name, f.type) ? "audio" : "video",
        source: "file",
        size: f.size,
        ...(p ? { path: p } : {}),
      };
    });

    // Desktop: opening one file queues the rest of its folder (natural order),
    // so the playlist runs through the folder like a series — but playback
    // starts on the file the user actually picked, not the first one.
    const mo = (window as any).moPlayer;
    let startId: string | null = null;
    if (items.length === 1 && items[0].path && mo?.listFolder) {
      const pickedPath = items[0].path;
      try {
        const urls: string[] = await mo.listFolder(pickedPath);
        const listed = folderItems(urls);
        const at = indexOfUrl(listed, pathToFileUrl(pickedPath));
        if (urls.length && at >= 0) {
          items = listed;
          startId = listed[at].id;
        }
      } catch {
        /* fall back to the single file */
      }
    }

    if (items.length) {
      if (o.replace) {
        revokeLater(playlist);
        setPlaylist(items);
      } else {
        setPlaylist((p) => [...p, ...items]);
      }
      const first = startId ?? items[0].id;
      if (o.play ?? (o.replace || currentId === null)) {
        if (o.replace) {
          resetMediaState();
          setBuffering(true);
          setCurrentId(first);
        } else selectItem(first);
      } else showOsd(t("osd_added"));
    }
    if (subs.length) await loadSubtitle(subs[0]);
  };

  const playUrl = async (url: string, nameOverride?: string) => {
    const clean = url.split("?")[0].split("#")[0];
    let name = nameOverride;
    if (!name) {
      try {
        name = decodeURIComponent(clean.split("/").pop() || url);
      } catch {
        name = url;
      }
    }

    // Desktop: a local file opens its whole folder, in natural order.
    const mo = (window as any).moPlayer;
    const localTarget = /^file:/.test(url) ? url : /^[A-Za-z]:[\\/]/.test(url) || url.startsWith("/") ? url : null;
    if (mo?.listFolder && localTarget) {
      try {
        const urls: string[] = await mo.listFolder(localTarget);
        const listed = folderItems(urls);
        const at = indexOfUrl(listed, url);
        if (urls.length && at >= 0) {
          revokeLater(playlist);
          setPlaylist(listed);
          resetMediaState();
          setBuffering(true);
          setCurrentId(listed[at].id);
          setDialog(null);
          return;
        }
      } catch {
        /* fall back to the single URL */
      }
    }

    const item: PlaylistItem = {
      id: uid(),
      key: url,
      name,
      url,
      kind: isAudioName(name) ? "audio" : "video",
      source: "url",
    };
    setPlaylist((p) => [...p, item]);
    selectItem(item.id);
    setDialog(null);
  };

  const removeItem = (id: string) => {
    const idx = playlist.findIndex((i) => i.id === id);
    if (idx < 0) return;
    if (id === currentId) {
      const nxt = playlist[idx + 1] ?? playlist[idx - 1];
      if (nxt) selectItem(nxt.id);
      else closeMedia();
    }
    revokeLater([playlist[idx]]);
    (window as any).moPlayer?.cleanup?.(playlist[idx].fallbackUrl);
    setPlaylist((p) => p.filter((i) => i.id !== id));
  };

  const clearPlaylist = () => {
    revokeLater(playlist);
    setPlaylist([]);
    closeMedia();
  };

  const nextIndex = (auto: boolean): number | null => {
    const n = playlist.length;
    if (!n) return null;
    const idx = playlist.findIndex((i) => i.id === currentId);
    if (playMode === "shuffle" && n > 1) {
      let r = idx;
      while (r === idx) r = Math.floor(Math.random() * n);
      return r;
    }
    if (idx < 0) return 0;
    if (idx < n - 1) return idx + 1;
    return playMode === "all" || !auto ? 0 : null;
  };

  const pick = (kind: "file" | "folder" | "sub", replace = true) => {
    replaceMode.current = replace;
    (kind === "file" ? fileRef : kind === "folder" ? folderRef : subRef).current?.click();
  };

  const onPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length) ingest(files, { replace: replaceMode.current });
  };

  const onPickedSub = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) loadSubtitle(f);
  };

  /** Switch a local multi-audio file by remuxing only the chosen stream. */
  const chooseAudioTrack = async (index: number) => {
    const mo = (window as any).moPlayer;
    const item = currentRef.current;
    const v = vref.current;
    if (!item || !mo?.selectAudio) return;
    const target = item.path || (/^file:/.test(item.url) ? item.url : null);
    if (!target) {
      showOsd(t("osd_audio_fail"));
      return;
    }
    if (audioTrack === index && item.fallbackUrl) return;

    const time = v && isFinite(v.currentTime) ? v.currentTime : 0;
    const shouldPlay = v ? !v.paused : playing;
    const request = ++audioRequest.current;
    let completed = false;
    setAudioSwitching(true);
    setBuffering(true);
    showOsd(t("osd_audio_switch"));
    try {
      const res = await mo.selectAudio(target, index);
      if (request !== audioRequest.current || currentRef.current?.id !== item.id) {
        if (res?.url) mo.cleanup(res.url);
        return;
      }
      const url = res?.url || (res?.path ? pathToFileUrl(res.path) : "");
      if (!res?.ok || !url) {
        if (url) mo.cleanup(url);
        showOsd(t("osd_audio_fail"));
        return;
      }
      const previousFallback = currentRef.current?.fallbackUrl;
      selectedAudioTrackRef.current = { id: item.id, index };
      pendingPlayback.current = { id: item.id, time, play: shouldPlay };
      setPlaylist((p) =>
        p.map((i) =>
          i.id === item.id
            ? { ...i, fallbackUrl: url, fallbackAudioTrack: index, kind: res.hasVideo === false ? "audio" : i.kind }
            : i,
        ),
      );
      setFallbackIds((s) => new Set(s).add(item.id));
      setAudioTrack(index);
      transcodeTried.current.delete(item.id);
      if (previousFallback && previousFallback !== url) mo.cleanup(previousFallback);
      completed = true;
      showOsd(`${t("audio_track")} ${index + 1}`);
    } catch {
      if (request === audioRequest.current) showOsd(t("osd_audio_fail"));
    } finally {
      if (request === audioRequest.current) {
        setAudioSwitching(false);
        if (!completed) setBuffering(false);
      }
    }
  };

  /* ------------------------------ actions ------------------------------ */
  const actions: Full = {
    openFiles: () => pick("file", true),
    openFolder: () => pick("folder", true),
    openUrl: () => setDialog("url"),
    addFiles: () => pick("file", false),
    closeFile: () => closeMedia(),
    showInfo: () => setDialog("info"),
    showHelp: () => setDialog("help"),

    togglePlay: () => {
      const v = vref.current;
      if (!v || !current) {
        if (playlist.length) selectItem(playlist[0].id);
        else pick("file", true);
        return;
      }
      if (v.paused) {
        setStopped(false);
        resumeAudio();
        v.play().catch(() => {});
      } else v.pause();
    },
    stop: () => {
      const v = vref.current;
      if (!v) return;
      v.pause();
      v.currentTime = 0;
      setStopped(true);
    },
    prev: () => {
      const v = vref.current;
      const idx = playlist.findIndex((i) => i.id === currentId);
      if (idx <= 0 || (v && v.currentTime > 3)) {
        if (v) v.currentTime = 0;
        return;
      }
      selectItem(playlist[idx - 1].id);
    },
    next: () => {
      const i = nextIndex(false);
      if (i != null) selectItem(playlist[i].id);
    },
    seekBy: (d) => {
      const v = vref.current;
      if (!v) return;
      const dur = isFinite(v.duration) ? v.duration : Infinity;
      const nt = clamp(v.currentTime + d, 0, dur);
      v.currentTime = nt;
      showOsd(`${fmtTime(nt, dur >= 3600)} / ${isFinite(dur) ? fmtTime(dur, dur >= 3600) : "--:--"}`);
    },
    frameStep: (d) => {
      const v = vref.current;
      if (!v) return;
      v.pause();
      v.currentTime = Math.max(0, v.currentTime + d / 30);
    },
    setSpeed: (s) => {
      setSpeed(s);
      showOsd(`${t("osd_speed")}: ${s}×`);
    },
    speedStep: (d) => {
      let idx = SPEEDS.indexOf(speed);
      if (idx < 0) idx = SPEEDS.findIndex((s) => s >= speed);
      actions.setSpeed(SPEEDS[clamp(idx + d, 0, SPEEDS.length - 1)]);
    },
    toggleAB: () => {
      const v = vref.current;
      if (!v) return;
      if (ab.a == null) {
        setAb({ a: v.currentTime, b: null });
        showOsd(`${t("osd_ab_a")} · ${fmtTime(v.currentTime)}`);
      } else if (ab.b == null) {
        if (v.currentTime - ab.a < 0.5) return;
        setAb({ a: ab.a, b: v.currentTime });
        showOsd(`${t("osd_ab_b")} · ${fmtTime(ab.a)} → ${fmtTime(v.currentTime)}`);
      } else {
        setAb({ a: null, b: null });
        showOsd(t("osd_ab_off"));
      }
    },
    setPlayMode: (m) => {
      setPlayMode(m);
      const k: Key = m === "shuffle" ? "mode_shuffle" : m === "one" ? "mode_one" : m === "all" ? "mode_all" : "mode_seq";
      showOsd(`${t("osd_mode")}: ${t(k)}`);
    },
    setAspect: (a) => setVfx((v) => ({ ...v, aspect: a })),
    toggleFlip: () => setVfx((v) => ({ ...v, flip: !v.flip })),
    resetVideo: () => setVfx(DEFAULT_VFX),
    screenshot: () => {
      const v = vref.current;
      if (!v || !v.videoWidth || !current) return;
      try {
        const c = document.createElement("canvas");
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext("2d")!.drawImage(v, 0, 0);
        c.toBlob((b) => {
          if (!b) {
            showOsd(t("osd_shot_fail"));
            return;
          }
          const a = document.createElement("a");
          a.href = URL.createObjectURL(b);
          a.download = `${stripExt(current.name)}_${fmtTime(v.currentTime, true).replace(/:/g, "-")}.png`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          showOsd(t("osd_shot_ok"));
        }, "image/png");
      } catch {
        showOsd(t("osd_shot_fail"));
      }
    },
    selectAudioTrack: (index) => {
      void chooseAudioTrack(index);
    },
    toggleMute: () => {
      const nm = !muted;
      setMuted(nm);
      showOsd(nm ? t("osd_muted") : `${t("osd_volume")}: ${Math.round(volume * 100)}%`);
    },
    changeVolume: (d) => {
      const nv = clamp(Math.round((volume + d) * 100) / 100, 0, 1);
      setVolume(nv);
      if (nv > 0) setMuted(false);
      showOsd(`${t("osd_volume")}: ${Math.round(nv * 100)}%`);
    },
    setEqPreset: (id) => setAfx((o) => ({ ...o, eq: EQ_PRESETS[id], preset: id })),
    loadSub: () => pick("sub", true),
    toggleSubs: () => {
      showOsd(sub.enabled ? t("osd_sub_off") : t("osd_sub_on"));
      setSub((s) => ({ ...s, enabled: !s.enabled }));
    },
    subDelay: (d) => {
      const nd = Math.round((sub.delay + d) * 10) / 10;
      setSub((s) => ({ ...s, delay: nd }));
      showOsd(`${t("osd_sub_delay")}: ${nd > 0 ? "+" : ""}${nd.toFixed(1)} s`);
    },
    removeSub: () => {
      setCues([]);
      setSubName("");
    },
    toggleFullscreen: () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else rootRef.current?.requestFullscreen().catch(() => {});
    },
    togglePanel: () => setPanelOpen((p) => !p),
    toggleStatus: () => setShowStatus((p) => !p),
    toggleStartMaximized: () => {
      const next = !startMaximized;
      setStartMaximized(next);
      showOsd(t(next ? "osd_start_maximized" : "osd_start_normal"));
    },
    togglePip: async () => {
      const mo = (window as any).moPlayer;
      const v = vref.current;
      if (!v || !document.pictureInPictureEnabled || current?.kind === "audio") {
        showOsd(t("osd_pip_na"));
        return;
      }
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
          // Leaving the floating window should reveal the player again.
          mo?.restore?.();
        } else {
          await v.requestPictureInPicture();
          if (mo?.minimize) mo.minimize();
        }
      } catch {
        showOsd(t("osd_pip_na"));
      }
    },
    setAccent: (a) => setAccent(a),
    setLang: (l) => setLang(l),
    install: () => {
      if (!installEvt) return;
      installEvt.prompt().catch(() => {});
      installEvt.userChoice.finally(() => setInstallEvt(null));
    },

    jump: (tenths) => {
      const v = vref.current;
      if (v && isFinite(v.duration)) v.currentTime = (v.duration * tenths) / 10;
    },
    goTo: (where) => {
      const v = vref.current;
      if (!v) return;
      v.currentTime = where === "start" ? 0 : Math.max(0, (isFinite(v.duration) ? v.duration : 0) - 0.5);
    },
    escape: () => {
      if (menu) setMenu(null);
      else if (dialog) setDialog(null);
    },
    blocked: () => !!menu || !!dialog,
    ingest: (files, o) => {
      ingest(files, o);
    },
  };

  // Always-fresh actions behind a stable proxy (no stale closures in menus / key handlers / media session)
  const latest = useRef<Full>(actions);
  latest.current = actions;
  const A = useMemo(
    () =>
      new Proxy({} as Full, {
        get:
          (_, k) =>
          (...args: unknown[]) =>
            (latest.current[k as keyof Full] as (...a: unknown[]) => unknown)(...args),
      }),
    [],
  );

  /* ------------------------------- menus -------------------------------- */
  const menuState = (): MenuState => ({
    playing,
    hasMedia: !!current,
    speed,
    playMode,
    aspect: vfx.aspect,
    flip: vfx.flip,
    muted,
    subsEnabled: sub.enabled,
    hasSub: cues.length > 0,
    panelOpen,
    showStatus,
    startMaximized,
    accent,
    lang,
    eqPreset: afx.preset,
    fullscreen,
    canInstall: !!installEvt,
    isDesktop,
    keymap,
    audioTracks,
    audioTrack,
    audioSwitching,
  });

  const openMainMenu = (rect: DOMRect) =>
    setMenu({ x: dir === "rtl" ? rect.right : rect.left, y: rect.bottom + 4, alignEnd: dir === "rtl", items: buildMenu(t, menuState(), A) });
  const openSpeedMenu = (rect: DOMRect) =>
    setMenu({ x: rect.left + rect.width / 2, y: rect.top - 8, up: true, items: buildSpeedMenu(menuState(), A) });

  /* ------------------------------- effects ------------------------------ */
  // Saved playlist: rebuild playable file:// URLs for local files after a
  // restart (blob URLs die with the session).
  useEffect(() => {
    setPlaylist((p) => {
      let changed = false;
      const next: PlaylistItem[] = [];
      for (const i of p) {
        if (i.source === "file" && i.path) {
          changed = true;
          // Drop the stale temp-file fallback: it dies with the session and the
          // item is re-decoded on demand if it really needs the ffmpeg path.
          next.push({ ...i, url: pathToFileUrl(i.path), source: "url", fallbackUrl: undefined, fallbackAudioTrack: undefined });
        } else if (i.source === "file" && !i.path && /^blob:/.test(i.url)) {
          changed = true; // dead session blob — cannot be reopened
        } else {
          next.push(i);
        }
      }
      return changed ? next : p;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset per-file audio-track state whenever the playlist item changes.
  useEffect(() => {
    audioRequest.current += 1;
    audioProbeFor.current = null;
    selectedAudioTrackRef.current = null;
    pendingPlayback.current = null;
    setAudioTracks([]);
    setAudioTrack(null);
    setAudioSwitching(false);
  }, [current?.id]);

  // Desktop only: ffprobe can see audio streams that Chromium does not expose
  // for MKV. Probe once per item; the Audio menu then offers every track.
  useEffect(() => {
    const mo = (window as any).moPlayer;
    const item = currentRef.current;
    if (!item || !mo?.probe) return;
    const target = item.path || (/^file:/.test(item.url) ? item.url : null);
    if (!target || audioProbeFor.current === item.id) return;
    const id = item.id;
    const request = ++audioRequest.current;
    audioProbeFor.current = id;
    let cancelled = false;
    mo.probe(target)
      .then((res: any) => {
        if (cancelled || request !== audioRequest.current || currentRef.current?.id !== id) return;
        const tracks: AudioTrack[] = Array.isArray(res?.audioTracks) ? res.audioTracks : [];
        setAudioTracks(tracks);
        const active = currentRef.current?.fallbackAudioTrack;
        const selected = tracks.find((track) => track.index === active)
          ?? tracks.find((track) => track.default)
          ?? tracks[0];
        setAudioTrack(selected?.index ?? null);
      })
      .catch(() => {
        // A missing ffprobe or an unreadable file simply leaves the normal
        // playback path untouched.
      });
    return () => {
      cancelled = true;
    };
  }, [current?.id, current?.path, current?.url]);

  // Keep the renderer preference and the Electron startup preference aligned.
  useEffect(() => {
    if (!isDesktop) return;
    const mo = (window as any).moPlayer;
    if (typeof mo?.setStartMaximized !== "function") return;
    mo.setStartMaximized(startMaximized).catch(() => {});
  }, [isDesktop, startMaximized]);

  // The static app/installer icon stays original; the window icon follows the
  // user's Palestine theme choice in the desktop app.
  useEffect(() => {
    const mo = (window as any).moPlayer;
    if (typeof mo?.setThemeIcon === "function") mo.setThemeIcon(accent === "palestine");
  }, [accent]);

  // audio graph
  useEffect(() => {
    if (!videoEl || !graphOk) {
      return;
    }
    attachAudio(videoEl);
  }, [videoEl, graphOk]);

  useEffect(() => {
    setEq(afx.eq);
    setPreamp(afx.preamp);
  }, [afx]);

  useEffect(() => {
    if (!videoEl) return;
    videoEl.volume = volume;
    videoEl.muted = muted;
  }, [videoEl, volume, muted]);

  useEffect(() => {
    if (!videoEl) return;
    videoEl.defaultPlaybackRate = speed;
    videoEl.playbackRate = speed;
  }, [videoEl, speed]);

  // A-B loop
  useEffect(() => {
    if (!videoEl || ab.a == null || ab.b == null) return;
    const { a, b } = ab;
    let raf = 0;
    const loop = () => {
      if (videoEl.currentTime >= b || videoEl.currentTime < a - 0.3) videoEl.currentTime = a;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [videoEl, ab]);

  // remember playback position
  useEffect(() => {
    if (!videoEl || !current) return;
    const key = posKey(current.key);
    const save = () => {
      const d = videoEl.duration;
      if (!isFinite(d) || d < 90) return;
      const pos = videoEl.currentTime;
      try {
        if (pos > 5 && pos < d - 10) localStorage.setItem(key, String(Math.floor(pos)));
        else localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    };
    const id = window.setInterval(save, 4000);
    videoEl.addEventListener("pause", save);
    window.addEventListener("beforeunload", save);
    return () => {
      save();
      window.clearInterval(id);
      videoEl.removeEventListener("pause", save);
      window.removeEventListener("beforeunload", save);
    };
  }, [videoEl, current]);

  // probe durations for the playlist (one file at a time)
  useEffect(() => {
    if (probing.current) return;
    const it = playlist.find((i) => i.source === "file" && i.duration === undefined && !probed.current.has(i.id));
    if (!it) return;
    probing.current = true;
    probed.current.add(it.id);
    const el = document.createElement(it.kind === "audio" ? "audio" : "video");
    el.preload = "metadata";
    el.muted = true;
    let done = false;
    const finish = (d: number, w: number, h: number) => {
      if (done) return;
      done = true;
      window.clearTimeout(guard);
      el.removeAttribute("src");
      el.load();
      probing.current = false;
      setPlaylist((p) => p.map((x) => (x.id === it.id ? { ...x, duration: d, width: w, height: h } : x)));
    };
    const guard = window.setTimeout(() => finish(0, 0, 0), 6000);
    el.onloadedmetadata = () => finish(isFinite(el.duration) ? el.duration : 0, (el as HTMLVideoElement).videoWidth || 0, (el as HTMLVideoElement).videoHeight || 0);
    el.onerror = () => finish(0, 0, 0);
    el.src = it.url;
  }, [playlist]);

  // fullscreen state
  useEffect(() => {
    const f = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);

  const bump = () => {
    if (!fullscreen) return;
    setUiVisible(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (!barHover.current) setUiVisible(false);
    }, 2500);
  };
  useEffect(() => {
    if (fullscreen) bump();
    else setUiVisible(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreen]);

  // Idle cursor auto-hide. Runs in windowed mode too (not just fullscreen), and
  // the timer restarts on every movement — so the pointer can never get stuck
  // on screen the way the old fullscreen-only rule sometimes did.
  const IDLE_CURSOR_MS = 2500;
  const bumpCursor = () => {
    setCursorHidden(false);
    window.clearTimeout(cursorTimer.current);
    cursorTimer.current = window.setTimeout(() => {
      if (currentRef.current) setCursorHidden(true);
    }, IDLE_CURSOR_MS);
  };
  useEffect(() => () => window.clearTimeout(cursorTimer.current), []);
  // Media on screen starts the idle countdown immediately.
  useEffect(() => {
    if (current) bumpCursor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  // title, language
  useEffect(() => {
    document.title = current ? `${stripExt(current.name)} — ${t("app_name")}` : t("app_name");
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [current, lang, t]);

  // install prompt
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as InstallEvent);
    };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // files opened with the installed app ("Open with…" or Electron command line)
  useEffect(() => {
    // 1. Web Launch Queue (PWA)
    const lq = (window as unknown as { launchQueue?: { setConsumer(cb: (p: { files?: { getFile(): Promise<File> }[] }) => void): void } }).launchQueue;
    if (lq) {
      lq.setConsumer(async (params) => {
        if (!params.files?.length) return;
        const files = await Promise.all(params.files.map((h) => h.getFile()));
        latest.current.ingest(files, { replace: true });
      });
    }

    // 2. Electron: open files passed via ?f=url&f=url query params
    const params = new URLSearchParams(window.location.search);
    const fileUrls = params.getAll("f");
    if (fileUrls.length) {
      window.setTimeout(() => {
        fileUrls.forEach((u) => {
          const name = decodeURIComponent(u.split("/").pop()?.split("?")[0] || "media");
          playUrl(u, name);
        });
      }, 300);
    }

    // 3. Electron: second instance sends files via IPC
    const mo = (window as unknown as { moPlayer?: { onOpenFiles: (cb: (urls: string[]) => void) => void } }).moPlayer;
    if (mo?.onOpenFiles) {
      mo.onOpenFiles((urls) => {
        urls.forEach((u) => {
          const name = decodeURIComponent(u.split("/").pop()?.split("?")[0] || "media");
          playUrl(u, name);
        });
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing the floating window (PiP "back to tab") must bring the player back:
  // entering PiP minimizes the window, so cancel that minimize automatically.
  useEffect(() => {
    const v = videoEl;
    if (!v) return;
    const onLeavePip = () => (window as any).moPlayer?.restore?.();
    v.addEventListener("leavepictureinpicture", onLeavePip);
    return () => v.removeEventListener("leavepictureinpicture", onLeavePip);
  }, [videoEl]);

  // media session (Windows media overlay / keyboard media keys)
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.metadata = current ? new MediaMetadata({ title: stripExt(current.name), artist: t("app_name") }) : null;
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(a, h);
      } catch {
        /* unsupported */
      }
    };
    set("play", () => {
      resumeAudio();
      vref.current?.play().catch(() => {});
    });
    set("pause", () => vref.current?.pause());
    set("previoustrack", () => A.prev());
    set("nexttrack", () => A.next());
    set("seekbackward", () => A.seekBy(-10));
    set("seekforward", () => A.seekBy(10));
  }, [current, t, A]);

  useEffect(() => {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = current ? (playing ? "playing" : "paused") : "none";
    const mo = (window as any).moPlayer;
    if (mo?.setAlwaysOnTop) {
      mo.setAlwaysOnTop(shouldStayOnTop(playing, fullscreen, !!current));
    }
  }, [playing, current, fullscreen]);

  // keyboard shortcuts
  useEffect(() => {
    const isTyping = (el: HTMLElement) => {
      const tag = el.tagName;
      // Any focused form control owns the keyboard (including range sliders, so
      // arrow keys adjust the slider instead of seeking the video).
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      return false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target as HTMLElement)) return;
      const L = latest.current;
      const k = e.key;
      if (L.blocked()) {
        if (k === "Escape") L.escape();
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey;
      const lower = k.toLowerCase();
      if ((ctrl || e.altKey) && k.length === 1 && !"ouw".includes(lower)) return;

      const handled = (fn: () => void) => {
        e.preventDefault();
        fn();
      };
      if (["control", "shift", "alt", "meta"].includes(lower)) return;
      const keyStr = getEventKeyString(e);
      
      const action = Object.entries(keymapRef.current).find(([_, v]) => v === keyStr)?.[0];
      
      if (action) {
        e.preventDefault();
        switch (action) {
          case "play": return A.togglePlay();
          case "stop": return A.stop();
          case "prev": return A.prev();
          case "next": return A.next();
          case "seekBack": return A.seekBy(-(ctrl ? 30 : e.shiftKey ? 1 : 5));
          case "seekFwd": return A.seekBy(ctrl ? 30 : e.shiftKey ? 1 : 5);
          case "volUp": return A.changeVolume(0.05);
          case "volDown": return A.changeVolume(-0.05);
          case "frameBack": return A.frameStep(-1);
          case "frameFwd": return A.frameStep(1);
          case "speedDown": return A.speedStep(-1);
          case "speedUp": return A.speedStep(1);
          case "speedReset": return A.setSpeed(1);
          case "ab": return A.toggleAB();
          case "full": return A.toggleFullscreen();
          case "panel": return A.togglePanel();
          case "pip": return A.togglePip();
          case "subs": return A.toggleSubs();
          case "subDelayDown": return A.subDelay(-0.1);
          case "subDelayUp": return A.subDelay(0.1);
          case "screenshot": return A.screenshot();
          case "open": return A.openFiles();
          case "openUrl": return A.openUrl();
          case "close": return A.closeFile();
          case "info": return A.showInfo();
          case "help": return A.showHelp();
        }
      }
      
      // Keep hardcoded basic overrides for standard keys
      if (/^[0-9]$/.test(k) && !ctrl && !e.shiftKey && !e.altKey) return handled(() => A.jump(Number(k)));
      if (k === "Home") return handled(() => A.goTo("start"));
      if (k === "End") return handled(() => A.goTo("end"));
      if (k === "Enter") return handled(() => A.toggleFullscreen());
      
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " " && !isTyping(e.target as HTMLElement)) e.preventDefault();
    };
    const blurButtons = (e: MouseEvent) => (e.target as HTMLElement | null)?.closest?.("button")?.blur();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("click", blurButtons);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("click", blurButtons);
    };
  }, [A]);

  /* --------------------------- video callbacks -------------------------- */
  const onEnded = () => {
    const v = vref.current;
    if (playMode === "one" && v) {
      v.currentTime = 0;
      v.play().catch(() => {});
      return;
    }
    const i = nextIndex(true);
    if (i != null) selectItem(playlist[i].id);
  };

  const onMeta = (v: HTMLVideoElement) => {
    if (!current) return;
    const d = isFinite(v.duration) ? v.duration : 0;
    setDuration(d);
    setDims({ w: v.videoWidth, h: v.videoHeight });
    v.playbackRate = speed;
    setPlaylist((p) => p.map((i) => (i.id === current.id ? { ...i, duration: d, width: v.videoWidth, height: v.videoHeight } : i)));
    const pending = pendingPlayback.current;
    if (pending && pending.id === current.id) {
      if (pending.time > 0 && (!isFinite(d) || d === 0 || pending.time < d)) v.currentTime = pending.time;
      pendingPlayback.current = null;
      if (pending.play) v.play().catch(() => {});
      else v.pause();
      return;
    }
    try {
      const saved = Number(localStorage.getItem(posKey(current.key)));
      if (saved > 5 && d && saved < d - 10) {
        v.currentTime = saved;
        showOsd(`✨ ${t("osd_resumed")} ${fmtTime(saved, d >= 3600)}`);
      }
    } catch {
      /* ignore */
    }
  };

  const onVideoError = async () => {
    if (!current) return;
    const id = current.id;
    const mo = (window as any).moPlayer;

    // Legacy/rare container Chromium cannot decode (rm/rmvb, DivX-era AVI, FLV,
    // WMV…): ask the desktop shell to decode it with the bundled ffmpeg into a
    // temporary MP4, then play that. Normal files never take this path, so
    // quality/smoothness/speed are unchanged for them.
    if (mo?.transcode && (current.path || current.source === "file") && !transcodeTried.current.has(id)) {
      transcodeTried.current.add(id);
      setBuffering(true);
      showOsd(t("osd_converting"));
      try {
        const res = await mo.transcode(current.path || current.url, { audioTrack: audioTrack ?? undefined });
        if (res && res.ok && res.url) {
          if (currentRef.current?.id !== id) {
            mo.cleanup(res.url);
            return;
          }
          const selected = selectedAudioTrackRef.current;
          if (selected?.id === id && res.hasAudio && selected.index !== res.audioTrack) {
            mo.cleanup(res.url);
            return;
          }
          setPlaylist((p) =>
            p.map((i) =>
              i.id === id
                ? {
                    ...i,
                    fallbackUrl: res.url,
                    fallbackAudioTrack: res.hasAudio ? (res.audioTrack ?? audioTrack ?? 0) : undefined,
                    kind: res.hasVideo === false ? "audio" : i.kind,
                  }
                : i,
            ),
          );
          setFallbackIds((s) => new Set(s).add(id));
          return;
        }
      } catch {
        /* fall through to the error state */
      }
      setBuffering(false);
    }

    if (current.source === "url" && !fallbackIds.has(id)) {
      setFallbackIds((s) => new Set(s).add(id));
      return;
    }
    setError(true);
    setBuffering(false);
  };

  /* ------------------------------ drag & drop --------------------------- */
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  /* -------------------------------- render ------------------------------ */
  const ratio = ASPECT_VALUE[vfx.aspect];
  const boxStyle: CSSProperties = {
    width: ratio ? `min(100cqw, calc(100cqh * ${ratio}))` : "100%",
    height: ratio ? `min(100cqh, calc(100cqw / ${ratio}))` : "100%",
    transform: vfx.zoom !== 100 || vfx.flip ? `scale(${vfx.zoom / 100}) ${vfx.flip ? "scaleX(-1)" : ""}` : undefined,
  };
  const filterOn = vfx.brightness !== 100 || vfx.contrast !== 100 || vfx.saturation !== 100 || vfx.hue !== 0;
  const videoStyle: CSSProperties = {
    objectFit: vfx.aspect === "crop" ? "cover" : vfx.aspect === "stretch" || ratio ? "fill" : "contain",
    filter: filterOn
      ? `brightness(${vfx.brightness / 100}) contrast(${vfx.contrast / 100}) saturate(${vfx.saturation / 100}) hue-rotate(${vfx.hue}deg)`
      : undefined,
  };

  const showUi = !fullscreen || uiVisible || !playing;
  const status: "idle" | "playing" | "paused" | "stopped" | "buffering" = !current
    ? "idle"
    : error || stopped
      ? "stopped"
      : buffering
        ? "buffering"
        : playing
          ? "playing"
          : "paused";
  const infoText = current
    ? [
        current.kind === "audio" ? t("type_audio") : dims.w ? `${dims.w}×${dims.h}` : "",
        current.size != null ? fmtSize(current.size) : "",
        current.name,
      ]
        .filter(Boolean)
        .join("  ·  ")
    : "";

  const controlBar = (extra?: string) => (
    <ControlBar
      video={videoEl}
      duration={duration}
      hasMedia={!!current}
      playing={playing}
      muted={muted}
      volume={volume}
      speed={speed}
      showRemainingTime={showRemainingTime}
      toggleTimeMode={() => setShowRemainingTime((value) => !value)}
      hasSub={cues.length > 0}
      subsEnabled={sub.enabled}
      panelOpen={panelOpen}
      fullscreen={fullscreen}
      previewSrc={current?.kind === "video" ? current.fallbackUrl || current.url : undefined}
      abA={ab.a}
      abB={ab.b}
      actions={A}
      setVolume={(v) => {
        setVolume(v);
        setMuted(v === 0);
      }}
      onSpeedMenu={openSpeedMenu}
      className={extra}
    />
  );

  const dirAttrs = { webkitdirectory: "", directory: "" } as unknown as InputHTMLAttributes<HTMLInputElement>;

  return (
    <I18nContext.Provider value={i18n}>
      <div
        ref={rootRef}
        dir="ltr"
        data-accent={accent}
        className={cn(
          "relative flex h-full w-full select-none flex-col overflow-hidden bg-[#0b0c0f] text-slate-200",
          cursorHidden && "cursor-none",
        )}
        onMouseMove={() => {
          bump();
          bumpCursor();
        }}
        onContextMenu={(e) => {
          if ((e.target as HTMLElement).tagName === "INPUT") return;
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY, items: buildContextMenu(t, menuState(), A) });
        }}
        onDragEnter={(e) => {
          if (hasFiles(e)) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragOver={(e) => {
          if (hasFiles(e)) e.preventDefault();
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          collectDropped(e.dataTransfer).then((files) => ingest(files, { replace: false, play: true }));
        }}
      >
        {!fullscreen && (
          <TitleBar
            title={current ? stripExt(current.name) : ""}
            lang={lang}
            hasMedia={!!current}
            panelOpen={panelOpen}
            palestineTheme={accent === "palestine"}
            actions={A}
            onMenu={openMainMenu}
          />
        )}

        <div className="relative flex min-h-0 flex-1">
          {/* ------------------------------ stage ------------------------------ */}
          <main
            className="relative min-w-0 flex-1 overflow-hidden bg-black"
            style={{ containerType: "size", cursor: fullscreen && !showUi ? "none" : undefined }}
            onClick={() => {
              if (!current) return;
              window.clearTimeout(clickTimer.current);
              clickTimer.current = window.setTimeout(() => A.togglePlay(), 200);
            }}
            onDoubleClick={() => {
              if (!current) return;
              window.clearTimeout(clickTimer.current);
              A.toggleFullscreen();
            }}
            onWheel={(e) => {
              if (current) A.changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
            }}
          >
            {current ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <div style={boxStyle}>
                  <video
                    key={`${current.id}:${current.fallbackUrl || current.url}`}
                    ref={setVideo}
                    src={current.fallbackUrl || current.url}
                    autoPlay
                    playsInline
                    crossOrigin={current.source === "url" && current.url.startsWith("http") && !usesFallback ? "anonymous" : undefined}
                    className={cn("h-full w-full bg-black", current.kind === "audio" && "hidden")}
                    style={videoStyle}
                    onPlay={() => {
                      setPlaying(true);
                      setStopped(false);
                      resumeAudio();
                    }}
                    onPause={() => setPlaying(false)}
                    onEnded={onEnded}
                    onWaiting={() => setBuffering(true)}
                    onPlaying={() => setBuffering(false)}
                    onCanPlay={() => setBuffering(false)}
                    onLoadedMetadata={(e) => onMeta(e.currentTarget)}
                    onDurationChange={(e) => setDuration(isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
                    onError={onVideoError}
                  />
                </div>
              </div>
            ) : (
              <IdleScreen
                onOpen={() => pick("file", true)}
                onFolder={() => pick("folder", true)}
                onUrl={() => setDialog("url")}
                onDemo={() => playUrl(DEMO_URL, "Big Buck Bunny (Blender Foundation).mp4")}
                canInstall={!isDesktop && !!installEvt}
                onInstall={A.install}
                palestineTheme={accent === "palestine"}
              />
            )}



            {/* audio has no picture — show a live "now playing" visual instead of a black screen */}
            {current && current.kind === "audio" && (
              <AudioHero name={current.name} playing={playing && !buffering} palestineTheme={accent === "palestine"} />
            )}

            <SubtitleOverlay video={videoEl} cues={cues} style={sub} />

            {/* on-screen display */}
            {osd && (
              <div
                key={osd.n}
                dir="auto"
                className="anim-osd pointer-events-none absolute left-4 top-4 z-20 max-w-[70%] truncate rounded-md bg-black/70 px-3 py-1.5 text-sm font-medium text-white backdrop-blur"
              >
                {osd.text}
              </div>
            )}

            {/* paused marker */}
            {current && !playing && !buffering && !error && duration > 0 && (
              <div className="anim-late pointer-events-none absolute inset-0 z-10 grid place-items-center">
                <div className="grid h-20 w-20 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm">
                  <Play size={34} fill="currentColor" className="translate-x-0.5" />
                </div>
              </div>
            )}

            {/* loading spinner */}
            {current && buffering && !error && (
              <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
                <Loader2 size={44} className="anim-spin text-accent" strokeWidth={2} />
              </div>
            )}

            {/* error */}
            {current && error && (
              <div
                dir={dir}
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/85 px-8 text-center"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <AlertTriangle size={40} className="text-amber-400" />
                <div className="text-base font-semibold text-white">{t("err_play")}</div>
                <p dir="auto" className="max-w-md text-xs leading-relaxed text-slate-400">
                  {current.name}
                  <br />
                  {t("err_hint")}
                </p>
                {playlist.length > 1 && (
                  <button
                    type="button"
                    onClick={A.next}
                    className="mt-1 flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs text-white transition hover:bg-white/20"
                  >
                    <SkipForward size={14} />
                    {t("err_skip")}
                  </button>
                )}
              </div>
            )}

            {/* fullscreen floating controls */}
            {fullscreen && (
              <div
                className={cn(
                  "absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-12 transition-opacity duration-300",
                  showUi ? "opacity-100" : "pointer-events-none opacity-0",
                )}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onMouseEnter={() => (barHover.current = true)}
                onMouseLeave={() => (barHover.current = false)}
              >
                {controlBar()}
              </div>
            )}
          </main>

          {panelOpen && !fullscreen && (
            <SidePanel
              tab={tab}
              setTab={setTab}
              playlist={playlist}
              currentId={currentId}
              playing={playing}
              playMode={playMode}
              cycleMode={() => {
                const order: PlayMode[] = ["sequential", "all", "one", "shuffle"];
                A.setPlayMode(order[(order.indexOf(playMode) + 1) % order.length]);
              }}
              onSelect={(id) => (id === currentId ? A.togglePlay() : selectItem(id))}
              onRemove={removeItem}
              onClear={clearPlaylist}
              onAdd={() => pick("file", false)}
              onAddFolder={() => pick("folder", false)}
              vfx={vfx}
              setVfx={setVfx}
              speed={speed}
              setSpeed={A.setSpeed}
              volume={muted ? 0 : volume}
              setVolume={(v) => {
                setVolume(v);
                setMuted(v === 0);
              }}
              afx={afx}
              setAfx={setAfx}
              graphOk={graphOk}
              sub={sub}
              setSub={setSub}
              subName={subName}
              onLoadSub={() => pick("sub", true)}
              onRemoveSub={A.removeSub}
            />
          )}
        </div>

        {/* narrow-window drawer backdrop */}
        {panelOpen && !fullscreen && (
          <div
            className="fixed inset-0 z-20 bg-black/50 min-[760px]:hidden"
            onClick={() => setPanelOpen(false)}
          />
        )}

        {!fullscreen && <div className="shrink-0 border-t border-white/[0.06] bg-[#12141a]">{controlBar()}</div>}

        {!fullscreen && showStatus && (
          <StatusBar
            video={videoEl}
            duration={duration}
            status={status}
            info={infoText}
            speed={speed}
            showRemainingTime={showRemainingTime}
            toggleTimeMode={() => setShowRemainingTime((value) => !value)}
            volume={volume}
            muted={muted}
            palestineTheme={accent === "palestine"}
          />
        )}

        {menu && <PopupMenu x={menu.x} y={menu.y} up={menu.up} alignEnd={menu.alignEnd} items={menu.items} onClose={() => setMenu(null)} />}

        {dialog === "url" && <UrlDialog onClose={() => setDialog(null)} onSubmit={(u) => playUrl(u)} />}
        {dialog === "info" && (
          <InfoDialog item={current} duration={duration} width={dims.w} height={dims.h} onClose={() => setDialog(null)} />
        )}
        {dialog === "help" && (
          <HelpDialog onClose={() => setDialog(null)} keymap={keymap} setKeymap={setKeymap} />
        )}

        {/* hidden pickers */}
        <input ref={fileRef} type="file" multiple accept={ACCEPT_ALL} className="hidden" onChange={onPicked} />
        <input ref={folderRef} type="file" multiple className="hidden" onChange={onPicked} {...dirAttrs} />
        <input ref={subRef} type="file" accept={ACCEPT_SUB} className="hidden" onChange={onPickedSub} />

        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-[120] grid place-items-center bg-black/75 backdrop-blur-sm">
            <div className="m-6 flex h-[calc(100%-3rem)] w-[calc(100%-3rem)] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-accent/80 bg-accent/5">
              <Upload size={48} className="text-accent" />
              <div className="text-lg font-semibold text-white">{t("drop_hint")}</div>
            </div>
          </div>
        )}
      </div>
    </I18nContext.Provider>
  );
}
