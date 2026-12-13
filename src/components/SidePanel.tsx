import {
  Captions,
  FilePlus2,
  Film,
  FolderPlus,
  ListEnd,
  ListMusic,
  Music,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
  FlipHorizontal2,
  Minus,
  Plus,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useT, type Key } from "../i18n";
import {
  ASPECTS,
  DEFAULT_AFX,
  DEFAULT_VFX,
  EQ_FREQS,
  EQ_PRESETS,
  SPEEDS,
  type AudioFx,
  type PlayMode,
  type PlaylistItem,
  type SubStyle,
  type TabId,
  type VideoFx,
} from "../types";
import { fmtTime } from "../utils";
import { cn } from "../utils/cn";
import { aspectLabel } from "../menu";
import { Slider } from "./ui";

interface Props {
  tab: TabId;
  setTab: (t: TabId) => void;
  // playlist
  playlist: PlaylistItem[];
  currentId: string | null;
  playing: boolean;
  playMode: PlayMode;
  cycleMode: () => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onAdd: () => void;
  onAddFolder: () => void;
  // video
  vfx: VideoFx;
  setVfx: (fn: (v: VideoFx) => VideoFx) => void;
  speed: number;
  setSpeed: (s: number) => void;
  // audio
  volume: number;
  setVolume: (v: number) => void;
  afx: AudioFx;
  setAfx: (fn: (v: AudioFx) => AudioFx) => void;
  graphOk: boolean;
  // subtitles
  sub: SubStyle;
  setSub: (fn: (s: SubStyle) => SubStyle) => void;
  subName: string;
  onLoadSub: () => void;
  onRemoveSub: () => void;
}

const TABS: { id: TabId; icon: LucideIcon; key: Key }[] = [
  { id: "playlist", icon: ListMusic, key: "tab_playlist" },
  { id: "video", icon: SlidersHorizontal, key: "tab_video" },
  { id: "audio", icon: Volume2, key: "tab_audio" },
  { id: "sub", icon: Captions, key: "tab_sub" },
];

export function SidePanel(props: Props) {
  const { t, dir } = useT();
  const { tab, setTab } = props;
  return (
    <aside
      dir={dir}
      className={cn(
        "flex w-[320px] shrink-0 flex-col border-l border-white/[0.06] bg-[#12141a]",
        // Narrow windows: the panel becomes an overlay drawer instead of
        // disappearing (the toggle button stays useful at every size).
        "max-[760px]:absolute max-[760px]:inset-y-0 max-[760px]:end-0 max-[760px]:z-30",
        "max-[760px]:w-[min(86vw,340px)] max-[760px]:border-l-0 max-[760px]:shadow-2xl max-[760px]:shadow-black/60",
      )}
    >
      <nav className="flex shrink-0 border-b border-white/[0.06]">
        {TABS.map(({ id, icon: Icon, key }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] transition-colors",
              tab === id ? "text-accent" : "text-slate-500 hover:text-slate-200",
            )}
          >
            <Icon size={17} strokeWidth={1.9} />
            {t(key)}
            {tab === id && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "playlist" && <PlaylistTab {...props} />}
        {tab === "video" && <VideoTab {...props} />}
        {tab === "audio" && <AudioTab {...props} />}
        {tab === "sub" && <SubTab {...props} />}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */

function Row({ label, value, children }: { label: string; value?: string; children: ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-0.5 flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        {value && (
          <span dir="ltr" className="font-mono text-[11px] tabular-nums text-slate-300">
            {value}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

function Chip({ active, onClick, children, className }: { active?: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md border px-2 py-1 text-[11px] transition",
        active
          ? "border-accent/60 bg-accent/15 text-accent"
          : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07]",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-white/15")}
    >
      <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

function SmallButton({ icon: Icon, label, onClick, danger }: { icon: LucideIcon; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-200 transition hover:bg-white/10 active:scale-95",
        danger && "hover:border-red-400/40 hover:text-red-300",
      )}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Playlist                                                          */
/* ------------------------------------------------------------------ */

function PlaylistTab(p: Props) {
  const { t } = useT();
  const ModeIcon = p.playMode === "shuffle" ? Shuffle : p.playMode === "one" ? Repeat1 : p.playMode === "all" ? Repeat : ListEnd;
  const modeKey: Key = p.playMode === "shuffle" ? "mode_shuffle" : p.playMode === "one" ? "mode_one" : p.playMode === "all" ? "mode_all" : "mode_seq";
  const total = p.playlist.reduce((s, i) => s + (i.duration || 0), 0);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap shrink-0 items-center gap-1.5 border-b border-white/[0.05] p-2.5">
        <SmallButton icon={FilePlus2} label={t("pl_add")} onClick={p.onAdd} />
        <SmallButton icon={FolderPlus} label={t("pl_folder")} onClick={p.onAddFolder} />
        <div className="flex-1" />
        <button
          type="button"
          onClick={p.cycleMode}
          title={`${t("play_mode")}: ${t(modeKey)}`}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-md transition hover:bg-white/10",
            p.playMode !== "sequential" ? "text-accent" : "text-slate-400",
          )}
        >
          <ModeIcon size={16} />
        </button>
        <button
          type="button"
          onClick={p.onClear}
          disabled={!p.playlist.length}
          title={t("pl_clear")}
          className="grid h-8 w-8 place-items-center rounded-md text-slate-400 transition hover:bg-white/10 hover:text-red-300 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {p.playlist.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.04] text-slate-500">
            <ListMusic size={26} />
          </div>
          <div className="text-sm text-slate-300">{t("pl_empty")}</div>
          <div className="text-xs leading-relaxed text-slate-500">{t("pl_empty_hint")}</div>
        </div>
      ) : (
        <>
          <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {p.playlist.map((it, i) => {
              const current = it.id === p.currentId;
              const KindIcon = it.kind === "audio" ? Music : Film;
              return (
                <li key={it.id}>
                  <div
                    onClick={() => p.onSelect(it.id)}
                    className={cn(
                      "group flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 transition-colors",
                      current ? "bg-accent/15" : "hover:bg-white/[0.05]",
                    )}
                  >
                    <span className="grid w-5 shrink-0 place-items-center text-[11px] tabular-nums text-slate-500">
                      {current ? <Bars active={p.playing} /> : i + 1}
                    </span>
                    <KindIcon size={14} className={cn("shrink-0", current ? "text-accent" : "text-slate-500")} />
                    <span dir="auto" className={cn("min-w-0 flex-1 truncate text-[13px]", current ? "font-medium text-white" : "text-slate-300")}>
                      {it.name}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 group-hover:hidden" dir="ltr">
                      {it.duration ? fmtTime(it.duration) : ""}
                    </span>
                    <button
                      type="button"
                      title={t("pl_remove")}
                      onClick={(e) => {
                        e.stopPropagation();
                        p.onRemove(it.id);
                      }}
                      className="hidden h-5 w-5 place-items-center rounded text-slate-400 hover:bg-white/10 hover:text-red-300 group-hover:grid"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex shrink-0 items-center justify-between border-t border-white/[0.05] px-3 py-2 text-[11px] text-slate-500">
            <span>
              {t("pl_count")}: <span className="text-slate-300">{p.playlist.length}</span>
            </span>
            <span dir="ltr">
              {t("pl_total")}: <span className="text-slate-300">{fmtTime(total, total >= 3600)}</span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function Bars({ active }: { active: boolean }) {
  return (
    <span className="flex h-3 items-end gap-[2px]">
      {[0, 0.2, 0.4].map((d) => (
        <span
          key={d}
          className="h-full w-[2.5px] origin-bottom rounded-sm bg-accent"
          style={{ animation: "eqbar 0.9s ease-in-out infinite", animationDelay: `${d}s`, animationPlayState: active ? "running" : "paused" }}
        />
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Video                                                             */
/* ------------------------------------------------------------------ */

function VideoTab(p: Props) {
  const { t } = useT();
  const v = p.vfx;
  const set = (patch: Partial<VideoFx>) => p.setVfx((o) => ({ ...o, ...patch }));
  return (
    <div className="p-4">
      <div className="mb-1.5 text-xs text-slate-400">{t("aspect")}</div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {ASPECTS.map((a) => (
          <Chip key={a} active={v.aspect === a} onClick={() => set({ aspect: a })}>
            {aspectLabel(t, a)}
          </Chip>
        ))}
      </div>

      <div className="mb-1.5 text-xs text-slate-400">{t("speed_label")}</div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {SPEEDS.map((s) => (
          <Chip key={s} active={p.speed === s} onClick={() => p.setSpeed(s)} className="min-w-[44px] font-mono">
            {s}×
          </Chip>
        ))}
      </div>

      <Row label={t("brightness")} value={`${v.brightness}%`}>
        <Slider value={v.brightness} min={50} max={150} onChange={(x) => set({ brightness: x })} />
      </Row>
      <Row label={t("contrast")} value={`${v.contrast}%`}>
        <Slider value={v.contrast} min={50} max={150} onChange={(x) => set({ contrast: x })} />
      </Row>
      <Row label={t("saturation")} value={`${v.saturation}%`}>
        <Slider value={v.saturation} min={0} max={200} onChange={(x) => set({ saturation: x })} />
      </Row>
      <Row label={t("hue")} value={`${v.hue}°`}>
        <Slider value={v.hue} min={-180} max={180} onChange={(x) => set({ hue: x })} />
      </Row>
      <Row label={t("zoom")} value={`${v.zoom}%`}>
        <Slider value={v.zoom} min={100} max={200} onChange={(x) => set({ zoom: x })} />
      </Row>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => set({ flip: !v.flip })}
          className={cn(
            "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition",
            v.flip ? "border-accent/60 bg-accent/15 text-accent" : "border-white/[0.08] bg-white/[0.04] text-slate-200 hover:bg-white/10",
          )}
        >
          <FlipHorizontal2 size={14} />
          {t("flip")}
        </button>
        <SmallButton icon={RotateCcw} label={t("reset")} onClick={() => p.setVfx(() => DEFAULT_VFX)} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Audio                                                             */
/* ------------------------------------------------------------------ */

function AudioTab(p: Props) {
  const { t } = useT();
  const { afx } = p;
  const setBand = (i: number, val: number) =>
    p.setAfx((o) => {
      const eq = o.eq.slice();
      eq[i] = val;
      return { ...o, eq, preset: "custom" };
    });
  const fmtHz = (f: number) => (f >= 1000 ? `${f / 1000}k` : String(f));

  return (
    <div className="p-4">
      <Row label={t("volume")} value={`${Math.round(p.volume * 100)}%`}>
        <Slider value={Math.round(p.volume * 100)} min={0} max={100} onChange={(x) => p.setVolume(x / 100)} />
      </Row>
      <Row label={t("preamp")} value={`${afx.preamp}%`}>
        <Slider value={afx.preamp} min={100} max={300} step={5} disabled={!p.graphOk} onChange={(x) => p.setAfx((o) => ({ ...o, preamp: x }))} />
      </Row>

      <div className="mb-1.5 mt-5 text-xs text-slate-400">{t("eq_presets")}</div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {Object.keys(EQ_PRESETS).map((id) => (
          <Chip
            key={id}
            active={afx.preset === id}
            onClick={() => p.graphOk && p.setAfx((o) => ({ ...o, eq: EQ_PRESETS[id], preset: id }))}
          >
            {t(("eq_" + id) as Key)}
          </Chip>
        ))}
      </div>

      <div className={cn("overflow-x-auto rounded-lg border border-white/[0.06] bg-black/20 px-2 pb-2 pt-3", !p.graphOk && "pointer-events-none opacity-40")}>
        <div dir="ltr" className="flex justify-between">
          {EQ_FREQS.map((f, i) => (
            <div key={f} className="flex w-6 flex-col items-center">
              <span className="mb-1 font-mono text-[9px] tabular-nums text-slate-500">{afx.eq[i] > 0 ? `+${afx.eq[i]}` : afx.eq[i]}</span>
              <div className="relative h-28 w-6">
                <Slider
                  value={afx.eq[i]}
                  min={-12}
                  max={12}
                  step={1}
                  onChange={(x) => setBand(i, x)}
                  className="absolute left-1/2 top-1/2 !w-28 -translate-x-1/2 -translate-y-1/2 -rotate-90"
                />
              </div>
              <span className="mt-1 font-mono text-[9px] text-slate-500">{fmtHz(f)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3">
        <SmallButton icon={RotateCcw} label={t("reset")} onClick={() => p.setAfx(() => DEFAULT_AFX)} />
      </div>
      {!p.graphOk && <p className="mt-3 text-[11px] leading-relaxed text-amber-300/80">{t("eq_note")}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Subtitles                                                         */
/* ------------------------------------------------------------------ */

const SUB_COLORS = ["#ffffff", "#ffe14d", "#7df9ff", "#9dff6b", "#ff9ec4"];

function SubTab(p: Props) {
  const { t } = useT();
  const { sub } = p;
  const has = !!p.subName;
  const set = (patch: Partial<SubStyle>) => p.setSub((o) => ({ ...o, ...patch }));

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] p-2.5">
        <Captions size={18} className={has ? "text-accent" : "text-slate-600"} />
        <span dir="auto" className="min-w-0 flex-1 truncate text-xs text-slate-300">
          {has ? p.subName : t("sub_none")}
        </span>
        {has && (
          <button type="button" onClick={p.onRemoveSub} title={t("remove_sub")} className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-white/10 hover:text-red-300">
            <X size={14} />
          </button>
        )}
        <SmallButton icon={FilePlus2} label={t("load")} onClick={p.onLoadSub} />
      </div>

      <div className="mb-4 flex items-center justify-between text-xs">
        <span className="text-slate-300">{t("sub_show")}</span>
        <Switch checked={sub.enabled} onChange={(v) => set({ enabled: v })} />
      </div>

      <div className="mb-1 text-xs text-slate-400">{t("sub_delay")}</div>
      <div dir="ltr" className="mb-4 flex items-center gap-2">
        <button type="button" onClick={() => set({ delay: Math.round((sub.delay - 0.1) * 10) / 10 })} className="grid h-8 w-8 place-items-center rounded-md border border-white/[0.08] bg-white/[0.04] hover:bg-white/10">
          <Minus size={14} />
        </button>
        <div className="flex-1 rounded-md bg-black/25 py-1.5 text-center font-mono text-xs tabular-nums text-slate-200">
          {sub.delay > 0 ? "+" : ""}
          {sub.delay.toFixed(1)} s
        </div>
        <button type="button" onClick={() => set({ delay: Math.round((sub.delay + 0.1) * 10) / 10 })} className="grid h-8 w-8 place-items-center rounded-md border border-white/[0.08] bg-white/[0.04] hover:bg-white/10">
          <Plus size={14} />
        </button>
        <button type="button" onClick={() => set({ delay: 0 })} title={t("reset")} className="grid h-8 w-8 place-items-center rounded-md text-slate-400 hover:bg-white/10">
          <RotateCcw size={14} />
        </button>
      </div>

      <Row label={t("sub_size")} value={`${sub.size}%`}>
        <Slider value={sub.size} min={60} max={220} step={5} onChange={(x) => set({ size: x })} />
      </Row>

      <div className="mb-1.5 text-xs text-slate-400">{t("sub_color")}</div>
      <div className="mb-4 flex gap-2">
        {SUB_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => set({ color: c })}
            style={{ background: c }}
            className={cn("h-6 w-6 rounded-full border-2 transition", sub.color === c ? "scale-110 border-accent" : "border-transparent hover:scale-110")}
            aria-label={c}
          />
        ))}
      </div>

      <div className="mb-4 flex items-center justify-between text-xs">
        <span className="text-slate-300">{t("sub_bg")}</span>
        <Switch checked={sub.bg} onChange={(v) => set({ bg: v })} />
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">{t("sub_hint")}</p>
    </div>
  );
}
