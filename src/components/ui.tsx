import { X, type LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useT } from "../i18n";
import { cn } from "../utils/cn";
import logoUrl from "../assets/logo.png";
import palestineLogoUrl from "../../desktop/resources/palestine-icon.png";

export function Logo({ size = 28, className, palestine = false }: { size?: number; className?: string; palestine?: boolean }) {
  return (
    <div
      className={cn("overflow-hidden rounded-full border border-accent/30 shadow-lg shadow-accent/20", className)}
      style={{ width: size, height: size }}
    >
      <img src={palestine ? palestineLogoUrl : logoUrl} alt="MO-PLAYER" className="h-full w-full object-cover" />
    </div>
  );
}

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: number;
  className?: string;
}

export function IconButton({ icon: Icon, label, onClick, active, disabled, size = 18, className }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "app-no-drag grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-300 transition",
        "hover:bg-white/10 hover:text-white active:scale-90 disabled:pointer-events-none disabled:opacity-35",
        active && "bg-accent/15 text-accent hover:bg-accent/25 hover:text-accent",
        className,
      )}
    >
      <Icon size={size} strokeWidth={1.9} />
    </button>
  );
}

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function Slider({ value, min, max, step = 1, onChange, label, disabled, className }: SliderProps) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      dir="ltr"
      className={cn("rng", className)}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      aria-label={label}
      style={{ "--p": `${p}%` } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={(e) => e.currentTarget.blur()}
    />
  );
}

export function Modal({
  title,
  onClose,
  children,
  width = "max-w-md",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  const { dir, t } = useT();
  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        dir={dir}
        onMouseDown={(e) => e.stopPropagation()}
        className={cn("anim-pop w-full rounded-xl border border-white/10 bg-[#171a20] shadow-2xl shadow-black/70", width)}
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <IconButton icon={X} label={t("close")} onClick={onClose} size={16} className="h-7 w-7" />
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-slate-300" dir="ltr">
      {children}
    </kbd>
  );
}
