import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import type { MenuEntry } from "../types";
import { cn } from "../utils/cn";

interface PopupProps {
  x: number;
  y: number;
  items: MenuEntry[];
  onClose: () => void;
  /** open the menu upwards from y (used by buttons in the bottom bar) */
  up?: boolean;
  /** align the menu's right edge to x */
  alignEnd?: boolean;
}

export function PopupMenu({ x, y, items, onClose, up, alignEnd }: PopupProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({ left: x, top: y, ready: false });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let left = alignEnd ? x - r.width : x;
    let top = up ? y - r.height : y;
    left = Math.max(8, Math.min(left, window.innerWidth - r.width - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - r.height - 8));
    setPos({ left, top, ready: true });
  }, [x, y, up, alignEnd]);

  return (
    <div
      className="fixed inset-0 z-[100]"
      onMouseDown={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={ref}
        className="absolute"
        style={{ left: pos.left, top: pos.top, visibility: pos.ready ? "visible" : "hidden" }}
        onMouseDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <MenuList items={items} close={onClose} />
      </div>
    </div>
  );
}

function MenuList({ items, close }: { items: MenuEntry[]; close: () => void }) {
  const { dir } = useT();
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div
      dir={dir}
      className="anim-pop min-w-[220px] max-w-[calc(100vw-16px)] rounded-lg border border-white/10 bg-[#1a1d23]/[0.97] py-1.5 text-[13px] text-slate-200 shadow-2xl shadow-black/70 backdrop-blur-md"
    >
      {items.map((it, i) => {
        if (it.type === "sep") return <div key={i} className="mx-2.5 my-1 h-px bg-white/[0.08]" />;
        if (it.type === "sub")
          return <SubRow key={i} item={it} open={open === i} onOpen={() => setOpen(i)} close={close} />;
        const Icon = it.icon;
        return (
          <button
            key={i}
            type="button"
            disabled={it.disabled}
            onMouseEnter={() => setOpen(null)}
            onClick={() => {
              close();
              it.onClick();
            }}
            className="flex w-full items-center gap-2.5 px-3 py-1.5 text-start transition-colors hover:bg-accent/20 disabled:pointer-events-none disabled:opacity-35"
          >
            <span className="grid w-4 shrink-0 place-items-center text-accent">
              {it.checked ? <Check size={14} strokeWidth={2.6} /> : Icon ? <Icon size={14} className="text-slate-400" /> : null}
            </span>
            <span className="flex-1 whitespace-nowrap">{it.label}</span>
            {it.shortcut && (
              <span className="ps-6 text-[11px] text-slate-500" dir="ltr">
                {it.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SubRow({
  item,
  open,
  onOpen,
  close,
}: {
  item: Extract<MenuEntry, { type: "sub" }>;
  open: boolean;
  onOpen: () => void;
  close: () => void;
}) {
  const { dir } = useT();
  const rtl = dir === "rtl";
  const subRef = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<"left" | "right">(rtl ? "left" : "right");
  const [shift, setShift] = useState(0);
  const Icon = item.icon;
  const Chevron = rtl ? ChevronLeft : ChevronRight;

  useLayoutEffect(() => {
    if (!open || !subRef.current) return;
    const r = subRef.current.getBoundingClientRect();
    if (side === "right" && r.right > window.innerWidth - 4) setSide("left");
    else if (side === "left" && r.left < 4) setSide("right");
    const baseTop = r.top - shift;
    const over = baseTop + r.height - (window.innerHeight - 8);
    setShift(over > 0 ? -over : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <div className="relative" onMouseEnter={onOpen}>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "flex w-full items-center gap-2.5 px-3 py-1.5 text-start transition-colors hover:bg-accent/20",
          open && "bg-accent/20",
        )}
      >
        <span className="grid w-4 shrink-0 place-items-center">
          {Icon ? <Icon size={14} className="text-slate-400" /> : null}
        </span>
        <span className="flex-1 whitespace-nowrap">{item.label}</span>
        <Chevron size={14} className="text-slate-500" />
      </button>
      {open && (
        <div
          ref={subRef}
          className={cn("absolute z-10 -mt-1.5", side === "right" ? "left-full pl-0.5" : "right-full pr-0.5")}
          style={{ top: shift }}
        >
          <MenuList items={item.items} close={close} />
        </div>
      )}
    </div>
  );
}
