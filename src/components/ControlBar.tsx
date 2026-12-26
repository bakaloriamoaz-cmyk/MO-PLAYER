import {
  Camera,
  Captions,
  Maximize,
  Minimize,
  PanelRight,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useT } from "../i18n";
import type { Actions } from "../menu";
import { cn } from "../utils/cn";
import { IconButton, Slider } from "./ui";
import { SeekBar } from "./SeekBar";
import { TimeDisplay } from "./TimeDisplay";

interface Props {
  video: HTMLVideoElement | null;
  duration: number;
  hasMedia: boolean;
  playing: boolean;
  muted: boolean;
  volume: number;
  speed: number;
  showRemainingTime: boolean;
  toggleTimeMode: () => void;
  hasSub: boolean;
  subsEnabled: boolean;
  panelOpen: boolean;
  fullscreen: boolean;
  previewSrc?: string;
  abA: number | null;
  abB: number | null;
  actions: Actions;
  setVolume: (v: number) => void;
  onSpeedMenu: (rect: DOMRect) => void;
  className?: string;
}

export function ControlBar(p: Props) {
  const { t } = useT();
  const a = p.actions;
  const VolIcon = p.muted || p.volume === 0 ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2;
  const abActive = p.abA != null;

  return (
    <div dir="ltr" className={cn("app-no-drag shrink-0 px-3 pb-2 pt-1", p.className)}>
      <SeekBar
        video={p.video}
        duration={p.duration}
        disabled={!p.hasMedia}
        previewSrc={p.previewSrc}
        abA={p.abA}
        abB={p.abB}
      />

      <div className="mt-0.5 flex flex-wrap items-center gap-1">
        {/* transport */}
        <IconButton icon={Square} label={t("stop")} onClick={a.stop} disabled={!p.hasMedia} size={16} className="hidden sm:grid" />
        <IconButton icon={SkipBack} label={t("prev")} onClick={a.prev} size={18} />
        <button
          type="button"
          onClick={a.togglePlay}
          title={p.playing ? t("pause") : t("play")}
          aria-label={p.playing ? t("pause") : t("play")}
          className="palestine-play mx-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-white shadow-lg shadow-accent/30 transition hover:brightness-110 active:scale-90"
        >
          {p.playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="translate-x-px" />}
        </button>
        <IconButton icon={SkipForward} label={t("next")} onClick={a.next} size={18} />

        {/* volume */}
        <div className="ms-2 flex items-center">
          <IconButton icon={VolIcon} label={p.muted ? t("unmute") : t("mute")} onClick={a.toggleMute} />
          <div className="hidden w-24 sm:block">
            <Slider
              value={p.muted ? 0 : Math.round(p.volume * 100)}
              min={0}
              max={100}
              onChange={(v) => p.setVolume(v / 100)}
              label={t("volume")}
            />
          </div>
          <span className="hidden w-9 text-end font-mono text-[11px] tabular-nums text-slate-500 md:block">
            {p.muted ? 0 : Math.round(p.volume * 100)}%
          </span>
        </div>

        <div className="ms-3 hidden min-[520px]:block">
          <TimeDisplay
            video={p.video}
            duration={p.duration}
            showRemaining={p.showRemainingTime}
            onToggle={p.toggleTimeMode}
          />
        </div>

        <div className="flex-1" />

        {/* tools */}
        <button
          type="button"
          title={t("speed")}
          onClick={(e) => p.onSpeedMenu(e.currentTarget.getBoundingClientRect())}
          className={cn(
            "app-no-drag mr-0.5 hidden h-7 min-w-[46px] items-center justify-center rounded-md px-2 font-mono text-[11px] tabular-nums transition hover:bg-white/10 sm:flex",
            p.speed !== 1 ? "bg-accent/15 text-accent" : "text-slate-300",
          )}
        >
          {p.speed}×
        </button>
        <IconButton icon={Repeat} label={t("ab_loop")} onClick={a.toggleAB} disabled={!p.hasMedia} active={abActive} size={16} className="hidden sm:grid" />
        <IconButton
          icon={Captions}
          label={p.hasSub ? t("toggle_subs") : t("load_sub")}
          onClick={p.hasSub ? a.toggleSubs : a.loadSub}
          active={p.hasSub && p.subsEnabled}
        />
        <IconButton icon={Camera} label={t("screenshot")} onClick={a.screenshot} disabled={!p.hasMedia} size={17} className="hidden md:grid" />
        <IconButton icon={PictureInPicture2} label={t("pip")} onClick={a.togglePip} disabled={!p.hasMedia} size={17} className="hidden md:grid" />
        <IconButton
          icon={p.fullscreen ? Minimize : Maximize}
          label={p.fullscreen ? t("exit_fullscreen") : t("fullscreen")}
          onClick={a.toggleFullscreen}
        />
        {!p.fullscreen && (
          <IconButton icon={PanelRight} label={t("toggle_panel")} onClick={a.togglePanel} active={p.panelOpen} />
        )}
      </div>
    </div>
  );
}
