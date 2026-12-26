import { Download, FolderOpen, Link2, MonitorPlay, Play } from "lucide-react";
import palestineLanding from "../assets/palestine-landing-bg.jpg";
import { useT } from "../i18n";
import { Logo } from "./ui";

interface Props {
  onOpen: () => void;
  onFolder: () => void;
  onUrl: () => void;
  onDemo: () => void;
  canInstall: boolean;
  onInstall: () => void;
  palestineTheme?: boolean;
}

export function IdleScreen({ onOpen, onFolder, onUrl, onDemo, canInstall, onInstall, palestineTheme = false }: Props) {
  const { t, dir } = useT();
  return (
    <div
      dir={dir}
      className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#05070a] px-4 py-6 text-center"
    >
      {palestineTheme && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${palestineLanding})` }}
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(5,7,10,0.24)_0%,rgba(5,7,10,0.12)_26%,rgba(5,7,10,0.48)_52%,rgba(5,7,10,0.12)_100%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(5,7,10,0.12)_0%,rgba(5,7,10,0.08)_48%,rgba(5,7,10,0.56)_100%)]" />
        </div>
      )}

      <div className="relative z-10 flex min-h-full w-full flex-col items-center justify-center gap-4 py-2 sm:gap-5">
        <div className="anim-float relative z-10 shrink-0 max-[520px]:scale-75 max-[380px]:scale-[0.6]">
          <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-accent/30 blur-3xl" />
          <Logo size={palestineTheme ? 176 : 140} palestine={palestineTheme} className="border-2 border-accent/40 shadow-2xl" />
        </div>

        <div className="shrink-0">
          <h1
            className={palestineTheme ? "brand-gradient text-4xl font-bold tracking-wide sm:text-5xl" : "text-3xl font-bold tracking-wide text-white"}
            style={palestineTheme ? { textShadow: "0 3px 22px rgba(0,0,0,.9)" } : undefined}
          >
            {t("app_name")}
          </h1>
          <p
            className="mt-1.5 text-sm text-slate-300"
            style={palestineTheme ? { textShadow: "0 2px 12px rgba(0,0,0,.95)" } : undefined}
          >
            {t("tagline")}
          </p>
          {palestineTheme && (
            <div aria-hidden="true" className="mx-auto mt-3 flex h-[3px] w-44 overflow-hidden rounded-full shadow-[0_0_14px_rgba(255,255,255,.16)]">
              <span className="flex-1 bg-[#e31b23]" />
              <span className="flex-1 bg-white" />
              <span className="flex-1 bg-[#00843d]" />
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpen}
            className="palestine-cta relative isolate flex items-center gap-2 overflow-hidden rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-accent/30 transition hover:brightness-110 active:scale-95"
          >
            {palestineTheme && (
              <svg
                aria-hidden="true"
                viewBox="0 0 240 56"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 z-0 h-full w-full"
              >
                <rect width="240" height="56" fill="#00843d" />
                <rect y="18.67" width="240" height="18.66" fill="#f7f7f4" />
                <rect width="240" height="18.67" fill="#151515" />
                <path d="M0 0 84 28 0 56Z" fill="#e31b23" />
                <rect width="240" height="56" fill="#050608" fillOpacity=".5" />
              </svg>
            )}
            <span className="relative z-10 flex items-center gap-2">
              <Play size={16} fill="currentColor" />
              {t("idle_open")}
            </span>
          </button>
          <button
            type="button"
            onClick={onFolder}
            className="palestine-secondary flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-100 transition hover:bg-white/10 active:scale-95"
          >
            <FolderOpen size={16} />
            {t("open_folder")}
          </button>
          <button
            type="button"
            onClick={onUrl}
            className="palestine-secondary flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-100 transition hover:bg-white/10 active:scale-95"
          >
            <Link2 size={16} />
            {t("open_url")}
          </button>
          <button
            type="button"
            onClick={onDemo}
            className="palestine-secondary flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-100 transition hover:bg-white/10 active:scale-95"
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

        <div
          className="shrink-0 space-y-0.5 text-xs text-slate-200"
          style={palestineTheme ? { textShadow: "0 2px 10px rgba(0,0,0,.95)" } : undefined}
        >
          <p>{t("idle_drop")}</p>
          <p dir="ltr" className="font-mono text-[11px] text-slate-100/80">
            {t("idle_formats")}
          </p>
        </div>
      </div>
    </div>
  );
}
