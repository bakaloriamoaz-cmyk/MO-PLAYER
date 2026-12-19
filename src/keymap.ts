export const DEFAULT_KEYMAP: Record<string, string> = {
  play: "Space",
  stop: "KeyS",
  prev: "PageUp",
  next: "PageDown",
  seekBack: "ArrowLeft",
  seekFwd: "ArrowRight",
  frameBack: "Comma",
  frameFwd: "Period",
  volUp: "ArrowUp",
  volDown: "ArrowDown",
  mute: "KeyM",
  speedDown: "BracketLeft",
  speedUp: "BracketRight",
  speedReset: "Backslash",
  ab: "KeyL",
  full: "KeyF",
  panel: "KeyP",
  pip: "KeyT",
  subs: "KeyV",
  subDelayDown: "KeyZ",
  subDelayUp: "KeyX",
  screenshot: "KeyC",
  open: "ctrl+KeyO",
  openUrl: "ctrl+KeyU",
  close: "ctrl+KeyW",
  info: "KeyI",
  help: "F1"
};

export const ACTION_LABELS: Record<string, string> = {
  play: "play_pause", stop: "stop", prev: "prev", next: "next",
  seekBack: "sc_seek", seekFwd: "sc_seek", frameBack: "frame_back", frameFwd: "frame_step",
  volUp: "vol_up", volDown: "vol_down", mute: "mute",
  speedDown: "sc_speed", speedUp: "sc_speed", speedReset: "speed_reset",
  ab: "ab_loop", full: "fullscreen", panel: "toggle_panel", pip: "pip",
  subs: "toggle_subs", subDelayDown: "sub_earlier", subDelayUp: "sub_later",
  screenshot: "screenshot", open: "open_file", openUrl: "open_url", close: "close_file", info: "properties",
  help: "shortcuts"
};

export function formatKey(code: string) {
  if (code === "Space") return "Space";
  let s = code.replace("Key", "").replace("Arrow", "").replace("Digit", "");
  if (s === "BracketLeft") return "[";
  if (s === "BracketRight") return "]";
  if (s === "Backslash") return "\\";
  if (s === "Comma") return ",";
  if (s === "Period") return ".";
  return s;
}

/** Translates modifiers + code to our internal key string */
export function getEventKeyString(e: KeyboardEvent): string {
  const mods = [];
  if (e.ctrlKey || e.metaKey) mods.push("ctrl");
  if (e.shiftKey) mods.push("shift");
  if (e.altKey) mods.push("alt");
  return [...mods, e.code].join("+");
}
