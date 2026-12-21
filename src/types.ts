import type { LucideIcon } from "lucide-react";

export type Lang = "ar" | "en";
export type Accent = "blue" | "teal" | "orange" | "pink" | "purple" | "palestine";
export type Aspect = "auto" | "16:9" | "4:3" | "21:9" | "1:1" | "stretch" | "crop";
export type PlayMode = "sequential" | "all" | "one" | "shuffle";
export type TabId = "playlist" | "video" | "audio" | "sub";

/** One audio stream reported by ffprobe (the index is zero-based per audio stream). */
export interface AudioTrack {
  index: number;
  streamIndex: number | null;
  codec: string;
  language: string;
  title: string;
  channels: number;
  layout: string;
  default: boolean;
}

export interface PlaylistItem {
  id: string;
  /** stable key used to remember the playback position */
  key: string;
  name: string;
  url: string;
  kind: "video" | "audio";
  source: "file" | "url";
  size?: number;
  duration?: number;
  width?: number;
  height?: number;
  /** absolute path (desktop only) so a saved playlist can reopen local files */
  path?: string;
  /**
   * Desktop fallback URL for legacy containers (rm/rmvb, DivX AVI, FLV…) that
   * Chromium cannot decode: the shell decodes them with the bundled ffmpeg to a
   * temporary MP4. Never persisted — it dies with the temp file.
   */
  fallbackUrl?: string;
  /** audio-stream ordinal used to create the active desktop fallback */
  fallbackAudioTrack?: number;
}

export interface SubCue {
  start: number;
  end: number;
  text: string;
}

export interface VideoFx {
  brightness: number; // 50 - 150
  contrast: number; // 50 - 150
  saturation: number; // 0 - 200
  hue: number; // -180 - 180
  zoom: number; // 100 - 200
  flip: boolean;
  aspect: Aspect;
}

export interface AudioFx {
  preamp: number; // 100 - 300 (%)
  eq: number[]; // dB per band
  preset: string;
}

export interface SubStyle {
  enabled: boolean;
  delay: number; // seconds
  size: number; // 60 - 200 (%)
  color: string;
  bg: boolean;
}

export const DEFAULT_VFX: VideoFx = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  zoom: 100,
  flip: false,
  aspect: "auto",
};

export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  treble: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6],
  vocal: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1],
  rock: [5, 4, 2, -1, -2, -1, 2, 3, 4, 5],
  pop: [-1, 1, 3, 4, 2, 0, -1, -1, 1, 2],
  classical: [0, 0, 0, 0, 0, 0, -2, -2, -2, -4],
};

export const DEFAULT_AFX: AudioFx = {
  preamp: 100,
  eq: EQ_PRESETS.flat,
  preset: "flat",
};

export const DEFAULT_SUB: SubStyle = {
  enabled: true,
  delay: 0,
  size: 100,
  color: "#ffffff",
  bg: false,
};

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3, 4];
export const ASPECTS: Aspect[] = ["auto", "16:9", "4:3", "21:9", "1:1", "stretch", "crop"];
export const ACCENTS: { id: Accent; color: string }[] = [
  { id: "blue", color: "#2ea0ff" },
  { id: "teal", color: "#14c8a8" },
  { id: "orange", color: "#ff8a3d" },
  { id: "pink", color: "#ff5c93" },
  { id: "purple", color: "#a384ff" },
  { id: "palestine", color: "#e8362f" },
];

export type MenuEntry =
  | {
      type: "item";
      label: string;
      shortcut?: string;
      checked?: boolean;
      disabled?: boolean;
      icon?: LucideIcon;
      onClick: () => void;
    }
  | { type: "sep" }
  | { type: "sub"; label: string; icon?: LucideIcon; items: MenuEntry[] };
