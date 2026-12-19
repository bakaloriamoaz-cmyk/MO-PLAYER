import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT, type Key } from "../i18n";
import type { PlaylistItem } from "../types";
import { fmtSize, fmtTime } from "../utils";
import { formatKey, ACTION_LABELS, DEFAULT_KEYMAP, getEventKeyString } from "../keymap";
import { Modal } from "./ui";
import { cn } from "../utils/cn";

export function UrlDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (url: string) => void }) {
  const { t, dir } = useT();
  const [url, setUrl] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const submit = () => {
    const v = url.trim();
    if (v) onSubmit(v);
  };
  return (
    <Modal title={t("url_title")} onClose={onClose}>
      <p className="mb-3 text-xs text-slate-400">{t("url_hint")}</p>
      <input
        ref={ref}
        dir="ltr"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onClose();
        }}
        placeholder="https://example.com/video.mp4"
        className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-accent/70"
      />
      <div dir={dir} className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-xs text-slate-300 hover:bg-white/10">
          {t("cancel")}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={!url.trim()}
          className="rounded-lg bg-accent px-5 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
        >
          {t("play")}
        </button>
      </div>
    </Modal>
  );
}

interface InfoProps {
  item: PlaylistItem | null;
  duration: number;
  width: number;
  height: number;
  onClose: () => void;
}

export function InfoDialog({ item, duration, width, height, onClose }: InfoProps) {
  const { t } = useT();
  const rows: [string, string][] = item
    ? [
        [t("info_name"), item.name],
        [t("info_type"), item.kind === "audio" ? t("type_audio") : t("type_video")],
        [t("info_size"), item.size != null ? fmtSize(item.size) : "—"],
        [t("info_duration"), duration ? fmtTime(duration, duration >= 3600) : "—"],
        ...(item.kind === "video" && width ? ([[t("info_res"), `${width} × ${height}`]] as [string, string][]) : []),
        [t("info_source"), item.source === "file" ? t("info_local") : t("info_net")],
      ]
    : [];
  return (
    <Modal title={t("info_title")} onClose={onClose}>
      {item ? (
        <dl className="space-y-2.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex gap-4">
              <dt className="w-24 shrink-0 text-slate-500">{k}</dt>
              <dd dir="auto" className="min-w-0 flex-1 break-words text-slate-200">
                {v}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-slate-400">{t("no_media")}</p>
      )}
    </Modal>
  );
}



export function HelpDialog({ onClose, keymap, setKeymap }: { onClose: () => void; keymap: Record<string, string>; setKeymap: (k: Record<string, string>) => void }) {
  const { t, dir } = useT();
  const [listen, setListen] = useState<string | null>(null);

  useEffect(() => {
    if (!listen) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      const finalKey = getEventKeyString(e);
      // Ignore bare modifiers and keys reserved for UI behaviour (Escape closes, Enter confirms…).
      if (["ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "Escape", "Enter", "Tab"].includes(finalKey)) return;
      // One key → one action: drop any previous binding of the same key.
      const next = Object.fromEntries(Object.entries(keymap).filter(([, v]) => v !== finalKey));
      next[listen] = finalKey;
      setKeymap(next);
      setListen(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listen, keymap, setKeymap]);

  return (
    <Modal title={t("help_title")} onClose={onClose} width="max-w-xl">
      <div className="mb-3 flex justify-end">
        <button type="button" onClick={() => setKeymap(DEFAULT_KEYMAP)} className="flex items-center gap-1.5 rounded bg-white/10 px-2 py-1 text-xs text-slate-300 hover:bg-white/20">
          <RotateCcw size={13} /> {t("reset")}
        </button>
      </div>
      <ul className="grid max-h-[38vh] grid-cols-1 gap-x-8 gap-y-2 overflow-y-auto pe-1 sm:grid-cols-2">
        {Object.entries(ACTION_LABELS).map(([actionId, descKey]) => (
          <li key={actionId} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="text-slate-300">{t(descKey as Key)}</span>
            <button 
              type="button" 
              onClick={() => setListen(actionId)}
              className={cn("rounded border px-2 py-0.5 font-mono text-[11px]", listen === actionId ? "border-accent bg-accent/20 text-accent outline-none ring-2 ring-accent/50" : "border-white/15 bg-white/5 text-slate-300 hover:border-white/30")}
            >
              {listen === actionId ? "..." : (keymap[actionId] ? formatKey(keymap[actionId]) : "—")}
            </button>
          </li>
        ))}
      </ul>
      <p dir={dir} className="mt-2 text-center text-[11px] text-slate-500">
        {t("sc_seek_mod")}
      </p>
    </Modal>
  );
}
