import { useEffect, useRef, useState } from "react";
import { clamp, fmtTime, useMediaTime } from "../utils";
import { cn } from "../utils/cn";

interface Props {
  video: HTMLVideoElement | null;
  duration: number;
  disabled?: boolean;
  previewSrc?: string;
  abA: number | null;
  abB: number | null;
}

function Preview({ src, time }: { src: string; time: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.readyState >= 1) {
      try {
        v.currentTime = time;
      } catch {
        /* ignore */
      }
    }
  }, [time]);
  return (
    <video
      ref={ref}
      src={src}
      muted
      preload="auto"
      playsInline
      onLoadedMetadata={(e) => {
        e.currentTarget.currentTime = time;
      }}
      className="h-[90px] w-40 bg-black object-cover"
    />
  );
}

export function SeekBar({ video, duration, disabled, previewSrc, abA, abB }: Props) {
  const time = useMediaTime(video);
  const barRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [dragFrac, setDragFrac] = useState<number | null>(null);
  const [hover, setHover] = useState<{ x: number; frac: number; w: number } | null>(null);
  const [buffered, setBuffered] = useState(0);

  useEffect(() => {
    if (!video) {
      setBuffered(0);
      return;
    }
    const upd = () => {
      const b = video.buffered;
      const t = video.currentTime;
      let end = 0;
      for (let i = 0; i < b.length; i++) {
        if (b.start(i) <= t + 0.5 && b.end(i) >= end) end = b.end(i);
      }
      setBuffered(end);
    };
    video.addEventListener("progress", upd);
    video.addEventListener("loadedmetadata", upd);
    video.addEventListener("seeked", upd);
    upd();
    return () => {
      video.removeEventListener("progress", upd);
      video.removeEventListener("loadedmetadata", upd);
      video.removeEventListener("seeked", upd);
    };
  }, [video]);

  const fracAt = (clientX: number) => {
    const r = barRef.current!.getBoundingClientRect();
    return { frac: clamp((clientX - r.left) / r.width, 0, 1), w: r.width };
  };

  const seekTo = (frac: number) => {
    if (video && duration) video.currentTime = frac * duration;
  };

  const frac = dragFrac ?? (duration ? clamp(time / duration, 0, 1) : 0);
  const bufFrac = duration ? clamp(buffered / duration, 0, 1) : 0;
  const tipW = previewSrc ? 160 : 56;

  return (
    <div
      ref={barRef}
      dir="ltr"
      className={cn("group relative h-5 w-full cursor-pointer touch-none select-none", disabled && "pointer-events-none opacity-50")}
      onPointerDown={(e) => {
        if (!duration) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        const { frac: f } = fracAt(e.clientX);
        setDragFrac(f);
        seekTo(f);
      }}
      onPointerMove={(e) => {
        const { frac: f, w } = fracAt(e.clientX);
        setHover({ x: f * w, frac: f, w });
        if (dragging.current) {
          setDragFrac(f);
          seekTo(f);
        }
      }}
      onPointerUp={() => {
        dragging.current = false;
        setDragFrac(null);
      }}
      onPointerCancel={() => {
        dragging.current = false;
        setDragFrac(null);
      }}
      onPointerLeave={() => {
        if (!dragging.current) setHover(null);
      }}
    >
      {/* track */}
      <div className="seekbar-track absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-visible rounded-full bg-white/[0.14] transition-all group-hover:h-1.5">
        <div className="seekbar-buffer absolute inset-y-0 left-0 rounded-full bg-white/20" style={{ width: `${bufFrac * 100}%` }} />
        {abA != null && duration > 0 && (
          <div
            className="absolute inset-y-0 bg-amber-400/35"
            style={{
              left: `${(abA / duration) * 100}%`,
              width: `${(Math.max(0, (abB ?? time) - abA) / duration) * 100}%`,
            }}
          />
        )}
        <div className="seekbar-fill absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${frac * 100}%` }} />
        {[abA, abB].map(
          (m, i) =>
            m != null &&
            duration > 0 && (
              <div
                key={i}
                className="absolute -top-1 h-3.5 w-0.5 rounded bg-amber-300"
                style={{ left: `${(m / duration) * 100}%` }}
              />
            ),
        )}
        {/* thumb */}
        <div
          className={cn(
            "absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white shadow-md shadow-black/50 transition-transform group-hover:scale-100",
            dragFrac != null && "scale-100",
          )}
          style={{ left: `${frac * 100}%` }}
        />
      </div>

      {/* hover tooltip */}
      {hover && duration > 0 && (
        <div
          className="pointer-events-none absolute bottom-full z-30 mb-2 flex flex-col items-center"
          style={{ left: clamp(hover.x, tipW / 2, Math.max(tipW / 2, hover.w - tipW / 2)), transform: "translateX(-50%)" }}
        >
          <div className="overflow-hidden rounded-md border border-white/15 bg-[#14161b] shadow-xl shadow-black/60">
            {previewSrc && <Preview src={previewSrc} time={hover.frac * duration} />}
            <div className="px-2 py-0.5 text-center font-mono text-[11px] text-white">{fmtTime(hover.frac * duration)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
