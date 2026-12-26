import {
  Camera, Captions, CircleX, Download, FastForward, FilePlus2, FlipHorizontal2, FolderOpen, Gauge, Info, Keyboard, Languages, Link2, Maximize, Minimize, PanelRight, Palette, Pause, PictureInPicture2, Play, Repeat, Rewind, RotateCcw, Shuffle, SkipBack, SkipForward, SlidersVertical, Square, StepBack, StepForward, Volume2, VolumeX,
} from "lucide-react";
import type { Key } from "./i18n";
import { formatKey } from "./keymap";
import { ACCENTS, ASPECTS, EQ_PRESETS, SPEEDS, type Accent, type Aspect, type AudioTrack, type Lang, type MenuEntry, type PlayMode } from "./types";

export interface MenuState {
  playing: boolean; hasMedia: boolean; speed: number; playMode: PlayMode; aspect: Aspect; flip: boolean; muted: boolean; subsEnabled: boolean; hasSub: boolean; panelOpen: boolean; showStatus: boolean; startMaximized: boolean; accent: Accent; lang: Lang; eqPreset: string; fullscreen: boolean; canInstall: boolean; isDesktop: boolean; keymap: Record<string, string>; audioTracks: AudioTrack[]; audioTrack: number | null; audioSwitching: boolean;
}

export interface Actions {
  openFiles(): void; openFolder(): void; openUrl(): void; addFiles(): void; closeFile(): void; showInfo(): void; togglePlay(): void; stop(): void; prev(): void; next(): void; seekBy(d: number): void; frameStep(d: 1 | -1): void; setSpeed(s: number): void; toggleAB(): void; setPlayMode(m: PlayMode): void; setAspect(a: Aspect): void; toggleFlip(): void; resetVideo(): void; screenshot(): void; toggleMute(): void; changeVolume(d: number): void; setEqPreset(id: string): void; loadSub(): void; toggleSubs(): void; subDelay(d: number): void; removeSub(): void; toggleFullscreen(): void; togglePanel(): void; toggleStatus(): void; toggleStartMaximized(): void; togglePip(): void; selectAudioTrack(index: number): void; setAccent(a: Accent): void; setLang(l: Lang): void; showHelp(): void; install(): void;
}

type T = (k: Key) => string;
export const aspectLabel = (t: T, a: Aspect) => a === "auto" ? t("asp_auto") : a === "stretch" ? t("asp_stretch") : a === "crop" ? t("asp_crop") : a;

export function audioTrackLabel(t: T, track: AudioTrack, position: number) {
  return [
    t("audio_track_n").replace("{n}", String(position + 1)),
    track.language ? track.language.toUpperCase() : "",
    track.title || "",
    track.codec ? track.codec.toUpperCase() : "",
    track.layout || (track.channels ? `${track.channels}ch` : ""),
  ].filter(Boolean).join(" · ");
}

export function buildSpeedMenu(s: MenuState, a: Actions): MenuEntry[] {
  return SPEEDS.map((v) => ({ type: "item", label: `${v.toFixed(2).replace(/0$/, "")}×`, checked: s.speed === v, onClick: () => a.setSpeed(v) }));
}

export function buildMenu(t: T, s: MenuState, a: Actions): MenuEntry[] {
  const sep: MenuEntry = { type: "sep" };
  const off = !s.hasMedia;
  const k = (id: string) => s.keymap[id] ? formatKey(s.keymap[id]) : undefined;
  return [
    { type: "sub", label: t("m_file"), icon: FolderOpen, items: [
        { type: "item", label: t("open_file"), shortcut: k("open"), icon: FolderOpen, onClick: a.openFiles },
        { type: "item", label: t("open_folder"), icon: FolderOpen, onClick: a.openFolder },
        { type: "item", label: t("open_url"), shortcut: k("openUrl"), icon: Link2, onClick: a.openUrl },
        { type: "item", label: t("add_files"), icon: FilePlus2, onClick: a.addFiles },
        sep,
        { type: "item", label: t("properties"), shortcut: k("info"), icon: Info, disabled: off, onClick: a.showInfo },
        { type: "item", label: t("close_file"), shortcut: k("close"), icon: CircleX, disabled: off, onClick: a.closeFile },
      ]
    },
    { type: "sub", label: t("m_play"), icon: Play, items: [
        { type: "item", label: s.playing ? t("pause") : t("play"), shortcut: k("play"), icon: s.playing ? Pause : Play, onClick: a.togglePlay },
        { type: "item", label: t("stop"), shortcut: k("stop"), icon: Square, disabled: off, onClick: a.stop },
        { type: "item", label: t("prev"), shortcut: k("prev"), icon: SkipBack, onClick: a.prev },
        { type: "item", label: t("next"), shortcut: k("next"), icon: SkipForward, onClick: a.next },
        sep,
        { type: "item", label: t("back10"), shortcut: k("seekBack"), icon: Rewind, disabled: off, onClick: () => a.seekBy(-10) },
        { type: "item", label: t("fwd10"), shortcut: k("seekFwd"), icon: FastForward, disabled: off, onClick: () => a.seekBy(10) },
        { type: "item", label: t("frame_back"), shortcut: k("frameBack"), icon: StepBack, disabled: off, onClick: () => a.frameStep(-1) },
        { type: "item", label: t("frame_step"), shortcut: k("frameFwd"), icon: StepForward, disabled: off, onClick: () => a.frameStep(1) },
        sep,
        { type: "sub", label: t("speed"), icon: Gauge, items: [ ...buildSpeedMenu(s, a), sep, { type: "item", label: t("speed_reset"), shortcut: k("speedReset"), onClick: () => a.setSpeed(1) } ] },
        { type: "item", label: t("ab_loop"), shortcut: k("ab"), icon: Repeat, disabled: off, onClick: a.toggleAB },
        { type: "sub", label: t("play_mode"), icon: Shuffle, items: ( [ ["sequential", "mode_seq"], ["all", "mode_all"], ["one", "mode_one"], ["shuffle", "mode_shuffle"] ] as [PlayMode, Key][] ).map(([m, k]) => ({ type: "item" as const, label: t(k), checked: s.playMode === m, onClick: () => a.setPlayMode(m) })) },
      ]
    },
    { type: "sub", label: t("m_video"), icon: Maximize, items: [
        { type: "sub", label: t("aspect"), items: ASPECTS.map((asp) => ({ type: "item" as const, label: aspectLabel(t, asp), checked: s.aspect === asp, onClick: () => a.setAspect(asp) })) },
        { type: "item", label: t("flip"), icon: FlipHorizontal2, checked: s.flip, onClick: a.toggleFlip },
        { type: "item", label: t("reset_video"), icon: RotateCcw, onClick: a.resetVideo },
        sep,
        { type: "item", label: t("screenshot"), shortcut: k("screenshot"), icon: Camera, disabled: off, onClick: a.screenshot },
      ]
    },
    { type: "sub", label: t("m_audio"), icon: Volume2, items: [
        { type: "item", label: s.muted ? t("unmute") : t("mute"), shortcut: k("mute"), icon: s.muted ? VolumeX : Volume2, onClick: a.toggleMute },
        { type: "item", label: t("vol_up"), shortcut: k("volUp"), onClick: () => a.changeVolume(0.05) },
        { type: "item", label: t("vol_down"), shortcut: k("volDown"), onClick: () => a.changeVolume(-0.05) },
        sep,
        ...(s.audioTracks.length > 1 ? [
          {
            type: "sub" as const,
            label: t("audio_track"),
            icon: Volume2,
            items: s.audioTracks.map((track, position) => ({
              type: "item" as const,
              label: audioTrackLabel(t, track, position),
              checked: s.audioTrack === track.index,
              disabled: s.audioSwitching,
              onClick: () => a.selectAudioTrack(track.index),
            })),
          },
        ] : []),
        { type: "sub", label: t("equalizer"), icon: SlidersVertical, items: Object.keys(EQ_PRESETS).map((id) => ({ type: "item" as const, label: t(("eq_" + id) as Key), checked: s.eqPreset === id, onClick: () => a.setEqPreset(id) })) },
      ]
    },
    { type: "sub", label: t("m_sub"), icon: Captions, items: [
        { type: "item", label: t("load_sub"), icon: FolderOpen, onClick: a.loadSub },
        { type: "item", label: t("toggle_subs"), shortcut: k("subs"), checked: s.subsEnabled, disabled: !s.hasSub, onClick: a.toggleSubs },
        sep,
        { type: "item", label: t("sub_earlier"), shortcut: k("subDelayDown"), disabled: !s.hasSub, onClick: () => a.subDelay(-0.1) },
        { type: "item", label: t("sub_later"), shortcut: k("subDelayUp"), disabled: !s.hasSub, onClick: () => a.subDelay(0.1) },
        sep,
        { type: "item", label: t("remove_sub"), disabled: !s.hasSub, onClick: a.removeSub },
      ]
    },
    { type: "sub", label: t("m_view"), icon: PanelRight, items: [
        { type: "item", label: s.fullscreen ? t("exit_fullscreen") : t("fullscreen"), shortcut: k("full"), icon: s.fullscreen ? Minimize : Maximize, onClick: a.toggleFullscreen },
        { type: "item", label: t("pip"), shortcut: k("pip"), icon: PictureInPicture2, disabled: off, onClick: a.togglePip },
        ...(s.isDesktop ? [
          { type: "item" as const, label: t("start_maximized"), checked: s.startMaximized, onClick: a.toggleStartMaximized },
        ] : []),
        sep,
        { type: "item", label: t("toggle_panel"), shortcut: k("panel"), icon: PanelRight, checked: s.panelOpen, onClick: a.togglePanel },
        { type: "item", label: t("status_bar"), checked: s.showStatus, onClick: a.toggleStatus },
        sep,
        { type: "sub", label: t("theme"), icon: Palette, items: ACCENTS.map((ac) => ({ type: "item" as const, label: t(("acc_" + ac.id) as Key), checked: s.accent === ac.id, onClick: () => a.setAccent(ac.id) })) },
        { type: "sub", label: t("language"), icon: Languages, items: [ { type: "item", label: "العربية", checked: s.lang === "ar", onClick: () => a.setLang("ar") }, { type: "item", label: "English", checked: s.lang === "en", onClick: () => a.setLang("en") } ] },
      ]
    },
    { type: "sub", label: t("m_help"), icon: Keyboard, items: [
        { type: "item", label: t("shortcuts"), shortcut: k("help"), icon: Keyboard, onClick: a.showHelp },
        ...(!s.isDesktop && s.canInstall ? [sep, { type: "item", label: t("install_app"), icon: Download, onClick: a.install } as MenuEntry] : []),
      ]
    },
  ];
}
export function buildContextMenu(t: T, s: MenuState, a: Actions): MenuEntry[] {
  return [
    { type: "item", label: s.playing ? t("pause") : t("play"), shortcut: s.keymap.play ? formatKey(s.keymap.play) : "", icon: s.playing ? Pause : Play, onClick: a.togglePlay },
    { type: "item", label: t("stop"), icon: Square, disabled: !s.hasMedia, onClick: a.stop },
    { type: "sep" },
    ...buildMenu(t, s, a),
  ];
}
