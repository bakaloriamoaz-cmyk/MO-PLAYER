import { useT } from "../i18n";
import { cn } from "../utils/cn";
import { TimeDisplay } from "./TimeDisplay";

interface Props {
  video: HTMLVideoElement | null;
  duration: number;
  status: "idle" | "playing" | "paused" | "stopped" | "buffering";
  info: string;
  speed: number;
  showRemainingTime: boolean;
  toggleTimeMode: () => void;
  volume: number;
  muted: boolean;
  palestineTheme?: boolean;
}

export function StatusBar({
  video,
  duration,
  status,
  info,
  speed,
  showRemainingTime,
  toggleTimeMode,
  volume,
  muted,
  palestineTheme = false,
}: Props) {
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
      dir={palestineTheme ? "ltr" : dir}
      className={cn(
        "flex h-6 shrink-0 items-center gap-4 border-t border-white/[0.05] bg-[#0d0f13] px-3 text-[11px] text-slate-500",
        palestineTheme && "h-8 gap-3 px-2 sm:px-3",
      )}
    >
      <span className="flex min-w-[84px] shrink-0 items-center gap-1.5 text-slate-300" dir={dir}>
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
      <span
        className={cn("min-w-0 flex-1 truncate", palestineTheme && "hidden min-[760px]:block")}
        dir="ltr"
      >
        {info}
      </span>
      <TimeDisplay
        video={video}
        duration={duration}
        showRemaining={showRemainingTime}
        onToggle={toggleTimeMode}
        className={cn("font-mono tabular-nums text-slate-300", palestineTheme && "hidden min-[760px]:block")}
      />
      <span
        className={cn(
          "hidden font-mono tabular-nums",
          palestineTheme ? "min-[760px]:block" : "min-[480px]:block",
        )}
        dir="ltr"
      >
        {speed}×
      </span>
      <span
        className={cn(
          "hidden font-mono tabular-nums",
          palestineTheme ? "min-[760px]:flex min-[760px]:items-center" : "min-[640px]:flex min-[640px]:items-center",
        )}
        dir="ltr"
      >
        {muted ? "🔇" : "🔊"} {muted ? 0 : Math.round(volume * 100)}%
      </span>
      {palestineTheme && (
        <div
          role="img"
          aria-label="الحرية لفلسطين — Free Palestine"
          className="ml-auto flex shrink-0 items-center gap-2 text-slate-200"
        >
          <svg viewBox="0 0 64 32" aria-hidden="true" className="h-[18px] w-9 drop-shadow-sm">
            <path d="M3 4C22 7 41 1 61 5v7c-20-4-39 3-58 0z" fill="#151515" />
            <path d="M3 12c19 3 38-4 58 0v7c-20-4-39 4-58 1z" fill="#f5f5f5" />
            <path d="M3 20c19 3 38-5 58-1v7c-20-4-39 4-58 1z" fill="#00843d" />
            <path d="M3 4c7 5 15 10 25 12-10 3-18 8-25 12z" fill="#e31b23" />
            <path d="M7 7c3 2 7 4 11 6" fill="none" stroke="#ff8c91" strokeOpacity=".65" strokeWidth="1.2" />
          </svg>
          <span dir="rtl" className="whitespace-nowrap text-[10px] font-semibold text-white">الحرية لفلسطين</span>
          <span dir="ltr" className="hidden whitespace-nowrap border-l border-white/15 pl-2 font-mono text-[9px] tracking-[0.15em] text-slate-400 min-[960px]:inline-block">
            FREE PALESTINE
          </span>
        </div>
      )}
    </footer>
  );
}
