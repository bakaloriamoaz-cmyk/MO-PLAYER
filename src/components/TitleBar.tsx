import { ChevronDown, Maximize, PanelRight, PictureInPicture2 } from "lucide-react";
import { useT } from "../i18n";
import type { Actions } from "../menu";
import type { Lang } from "../types";
import { IconButton, Logo } from "./ui";

interface Props {
  title: string;
  lang: Lang;
  hasMedia: boolean;
  panelOpen: boolean;
  palestineTheme: boolean;
  actions: Actions;
  onMenu: (rect: DOMRect) => void;
}

/**
 * Custom title bar. When installed as a desktop app (Window Controls Overlay)
 * the OS draws the minimize / maximize / close buttons on the right and the
 * `env(titlebar-area-*)` variables keep our content clear of them.
 */
export function TitleBar({ title, lang, hasMedia, panelOpen, palestineTheme, actions, onMenu }: Props) {
  const { t } = useT();
  return (
    <header
      dir="ltr"
      className="app-drag flex shrink-0 items-center border-b border-white/[0.05] bg-[#0f1115]"
      style={{ height: "env(titlebar-area-height, 40px)" }}
    >
      <div
        className="flex items-center gap-1 px-2"
        style={{ marginLeft: "env(titlebar-area-x, 0px)", width: "env(titlebar-area-width, 100%)" }}
      >
        <button
          type="button"
          onClick={(e) => onMenu(e.currentTarget.getBoundingClientRect())}
          title={t("menu")}
          className="app-no-drag flex h-8 items-center gap-2 rounded-md px-2 transition hover:bg-white/10 active:scale-95"
        >
          <Logo size={20} palestine={palestineTheme} />
          <span className={palestineTheme ? "brand-gradient text-[13px] font-semibold tracking-wide" : "text-[13px] font-semibold tracking-wide text-slate-100"}>
            {t("app_name")}
          </span>
          <ChevronDown size={14} className="text-slate-500" />
        </button>

        <div className="min-w-0 flex-1 truncate px-3 text-center text-xs text-slate-500" dir="auto">
          {title}
        </div>

        <button
          type="button"
          onClick={() => actions.setLang(lang === "ar" ? "en" : "ar")}
          title={t("language")}
          className="app-no-drag grid h-8 min-w-8 place-items-center rounded-md px-1.5 text-xs font-bold text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          {lang === "ar" ? "EN" : "ع"}
        </button>
        <IconButton icon={PictureInPicture2} label={t("pip")} onClick={actions.togglePip} disabled={!hasMedia} size={17} />
        <IconButton icon={PanelRight} label={t("toggle_panel")} onClick={actions.togglePanel} active={panelOpen} size={17} />
        <IconButton icon={Maximize} label={t("fullscreen")} onClick={actions.toggleFullscreen} size={16} />
      </div>
    </header>
  );
}
