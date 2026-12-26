import { fmtTime, useMediaTime } from "../utils";
import { cn } from "../utils/cn";
import { useT } from "../i18n";

export function formatPlaybackTime(currentTime: number, duration: number, showRemaining: boolean) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeCurrent = Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0;
  const elapsed = safeDuration ? Math.min(safeCurrent, safeDuration) : safeCurrent;
  const hours = safeDuration >= 3600;
  const remainingMode = showRemaining && safeDuration > 0;
  const currentLabel = remainingMode
    ? `−${fmtTime(Math.max(0, safeDuration - elapsed), hours)}`
    : fmtTime(elapsed, hours);

  return {
    current: currentLabel,
    total: safeDuration ? fmtTime(safeDuration, hours) : "--:--",
  };
}

export function TimeDisplay({
  video,
  duration,
  className,
  showRemaining = false,
  onToggle,
}: {
  video: HTMLVideoElement | null;
  duration: number;
  className?: string;
  showRemaining: boolean;
  onToggle: () => void;
}) {
  const t = useMediaTime(video, 1);
  const { t: translate } = useT();
  const display = formatPlaybackTime(t, duration, showRemaining);
  const toggleLabel = translate(showRemaining ? "time_show_elapsed" : "time_show_remaining");

  return (
    <button
      type="button"
      dir="ltr"
      title={toggleLabel}
      aria-label={toggleLabel}
      aria-pressed={showRemaining}
      disabled={!duration}
      onClick={onToggle}
      className={cn(
        "inline-flex shrink-0 items-center bg-transparent p-0 font-mono text-xs tabular-nums text-slate-300 transition-colors hover:text-white focus-visible:rounded-sm focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/70 disabled:cursor-default disabled:hover:text-slate-300",
        className,
      )}
    >
      {display.current}
      <span className="mx-1 text-slate-600">/</span>
      {display.total}
    </button>
  );
}
