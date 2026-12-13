import { Download, FolderOpen, Link2, MonitorPlay, Play } from "lucide-react";
import { useT } from "../i18n";
import { Logo } from "./ui";

interface Props {
  onOpen: () => void;
  onFolder: () => void;
  onUrl: () => void;
  onDemo: () => void;
  canInstall: boolean;
  onInstall: () => void;
}

export function IdleScreen({ onOpen, onFolder, onUrl, onDemo, canInstall, onInstall }: Props) {
  const { t, dir } = useT();
  return (
    <div
      dir={dir}
      className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-[#05070a] px-4 py-6 text-center sm:gap-5 sm:px-6 sm:py-8"
    >
      <div className="anim-float relative shrink-0 z-10 max-[520px]:scale-75 max-[380px]:scale-[0.6]">
        <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-accent/30 blur-3xl" />
        <Logo size={140} className="border-2 border-accent/40 shadow-2xl" />
      </div>

      <div className="shrink-0">
        <h1 className="text-3xl font-bold tracking-wide text-white">{t("app_name")}</h1>
        <p className="mt-1.5 text-sm text-slate-400">{t("tagline")}</p>
      </div>

      <div className="flex flex-wrap shrink-0 items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-2 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-accent/30 transition hover:brightness-110 active:scale-95"
        >
          <Play size={16} fill="currentColor" />
          {t("idle_open")}
        </button>
        <button
          type="button"
          onClick={onFolder}
          className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
        >
          <FolderOpen size={16} />
          {t("open_folder")}
        </button>
        <button
          type="button"
          onClick={onUrl}
          className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
        >
          <Link2 size={16} />
          {t("open_url")}
        </button>
        <button
          type="button"
          onClick={onDemo}
          className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
        >
          <MonitorPlay size={16} />
          {t("idle_demo")}
        </button>
        {canInstall && (
          <button
            type="button"
            onClick={onInstall}
            className="flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-4 py-2.5 text-xs text-accent transition hover:bg-accent/20"
          >
            <Download size={14} />
            {t("install_app")}
          </button>
        )}
      </div>

      <div className="shrink-0 space-y-0.5 text-xs text-slate-500">
        <p>{t("idle_drop")}</p>
        <p dir="ltr" className="font-mono text-[11px] text-slate-600">
          {t("idle_formats")}
        </p>
      </div>

    </div>
  );
}
