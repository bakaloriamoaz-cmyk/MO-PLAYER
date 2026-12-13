import { useT } from "../i18n";
import { cn } from "../utils/cn";
import { TimeDisplay } from "./TimeDisplay";

interface Props {
  video: HTMLVideoElement | null;
  duration: number;
  status: "idle" | "playing" | "paused" | "stopped" | "buffering";
  info: string;
  speed: number;
  volume: number;
  muted: boolean;
}

export function StatusBar({ video, duration, status, info, speed, volume, muted }: Props) {
  const { t, dir } = useT();
  const label =
    status === "playing"
      ? t("st_playing")
      : status === "paused"
        ? t("st_paused")
        : status === "stopped"
          ? t("st_stopped")
          : status === "buffering"
            ? t("st_buffering")
            : t("st_ready");
  return (
    <footer
      dir={dir}
      className="flex h-6 shrink-0 items-center gap-4 border-t border-white/[0.05] bg-[#0d0f13] px-3 text-[11px] text-slate-500"
    >
      <span className="flex min-w-[96px] items-center gap-1.5 text-slate-300">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            status === "playing" && "bg-emerald-400",
            status === "paused" && "bg-amber-400",
            status === "buffering" && "anim-spin bg-accent",
            (status === "stopped" || status === "idle") && "bg-slate-600",
          )}
        />
        {label}
      </span>
      <span className="min-w-0 flex-1 truncate" dir="ltr">
        {info}
      </span>
      <TimeDisplay video={video} duration={duration} className="font-mono tabular-nums text-slate-300" />
      <span className="hidden font-mono tabular-nums min-[480px]:block" dir="ltr">
        {speed}×
      </span>
      <span className="hidden font-mono tabular-nums min-[640px]:flex min-[640px]:items-center" dir="ltr">
        {muted ? "🔇" : "🔊"} {muted ? 0 : Math.round(volume * 100)}%
      </span>
    </footer>
  );
}
