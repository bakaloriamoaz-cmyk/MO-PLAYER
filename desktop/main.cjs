// MO-PLAYER desktop shell (Windows / macOS / Linux).
//
//   cd desktop
//   npm install
//   npm start            # run from source (needs ../dist)
//   npm run dist         # build installer + portable into desktop/release
const { app, BrowserWindow, Menu, shell, ipcMain, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL, fileURLToPath } = require("url");
const ffmpeg = require("./ffmpeg.cjs");
const popups = require("./popup-block.cjs");

let mainWindow = null;
const INDEX = path.join(__dirname, "dist", "index.html");

function resolveWindowIconPath(palestineTheme) {
  const filename = palestineTheme ? "palestine-icon.png" : "mo-player-icon.ico";
  if (app.isPackaged) return path.join(process.resourcesPath, filename);
  return path.join(__dirname, "resources", palestineTheme ? "palestine-icon.png" : "icon.ico");
}

function setThemeWindowIcon(palestineTheme) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  try {
    const icon = nativeImage.createFromPath(resolveWindowIconPath(palestineTheme));
    if (icon.isEmpty()) return false;
    mainWindow.setIcon(icon);
    return true;
  } catch {
    return false;
  }
}

// Keep in sync with src/utils.ts VIDEO_EXT / AUDIO_EXT / RARE_EXT.
const MEDIA_EXT = new Set([
  ".mp4",".m4v",".mkv",".webm",".mov",".avi",".ogv",".wmv",".flv",".ts",
  ".mpg",".mpeg",".3gp",".m2ts",".mts",".vob",".mxf",".divx",".asf",".f4v",
  ".mpe",".mpv",".m2v",".3g2",".qt",
  ".mp3",".flac",".wav",".ogg",".oga",".m4a",".aac",".opus",".wma",".weba",
  ".aiff",".aif",".ape",".mka",".ac3",".dts",".amr",".au",".ra",".ram",
  ".mid",".midi",
  // RealMedia — decoded via the bundled ffmpeg fallback.
  ".rm",".rmvb"
]);

// Without an explicit AppUserModelID Windows groups the taskbar button under
// the executable's description (which shows up as "Electron" for renamed builds).
if (process.platform === "win32") app.setAppUserModelId("app.moplayer");

function isMedia(p) { return MEDIA_EXT.has(path.extname(p).toLowerCase()); }

/** File paths passed on the command line ("Open with…", second instance). */
function getFileArgs(argv) {
  return argv.slice(1).filter((a) => !a.startsWith("-") && fs.existsSync(a) && isMedia(a));
}

function pageUrl(files) {
  const base = pathToFileURL(INDEX).href;
  if (!files.length) return base;
  const q = files.map((f) => "f=" + encodeURIComponent(pathToFileURL(f).href)).join("&");
  return base + "?" + q;
}

const WINDOW_SETTINGS_FILE = "mo-player-window.json";
function windowSettingsPath() {
  return path.join(app.getPath("userData"), WINDOW_SETTINGS_FILE);
}
function readStartMaximized() {
  try {
    const value = JSON.parse(fs.readFileSync(windowSettingsPath(), "utf8")).startMaximized;
    return typeof value === "boolean" ? value : true;
  } catch {
    // Existing installs default to the current maximized-on-start behavior.
    return true;
  }
}
function writeStartMaximized(value) {
  if (typeof value !== "boolean") return false;
  try {
    const target = windowSettingsPath();
    fs.mkdirSync(path.dirname(target), { recursive: true });
    let settings = {};
    try {
      settings = JSON.parse(fs.readFileSync(target, "utf8"));
      if (!settings || typeof settings !== "object" || Array.isArray(settings)) settings = {};
    } catch { /* first save or a corrupt preferences file */ }
    settings.startMaximized = value;
    fs.writeFileSync(target, `${JSON.stringify(settings, null, 2)}\n`, "utf8");
    return true;
  } catch {
    return false;
  }
}

function createWindow(filesToOpen) {
  const startMaximizedOnLaunch = readStartMaximized();
  mainWindow = new BrowserWindow({
    width: 1180, height: 720, minWidth: 560, minHeight: 360,
    title: "MO-PLAYER", backgroundColor: "#05070a", show: false,
    icon: resolveWindowIconPath(false),
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0d0f14", symbolColor: "#00d2ff", height: 40 },
    webPreferences: {
      contextIsolation: true,
      autoplayPolicy: "no-user-gesture-required",
      preload: path.join(__dirname, "preload.cjs")
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });

  // A hidden window still runs the page, so if the first paint never happens
  // the app looks exactly like "audio plays but there is no window and no
  // taskbar button" and has to be killed from Task Manager. Show it from
  // several signals plus a fallback timer, so it can never stay hidden.
  const reveal = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try { mainWindow.setSkipTaskbar(false); } catch { /* closing */ }
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
  };
  // Apply the saved startup size only on the first reveal. Later restore/PiP
  // actions respect the user's current window choice.
  let initialRevealDone = false;
  let revealTimer;
  const revealOnOpen = () => {
    if (initialRevealDone) return;
    initialRevealDone = true;
    if (revealTimer) clearTimeout(revealTimer);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (startMaximizedOnLaunch) {
      try {
        if (!mainWindow.isMaximized()) mainWindow.maximize();
      } catch { /* window may be closing */ }
    }
    reveal();
  };
  mainWindow.once("ready-to-show", revealOnOpen);
  mainWindow.webContents.once("did-finish-load", revealOnOpen);
  revealTimer = setTimeout(revealOnOpen, 4000);
  if (typeof revealTimer.unref === "function") revealTimer.unref();

  // A renderer/GPU crash leaves the window alive but blank while audio keeps
  // playing — reload the page so the picture comes back instead of the user
  // being stuck with sound only.
  mainWindow.webContents.on("render-process-gone", (_e, details) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const reason = details && details.reason;
    if (reason === "crashed" || reason === "oom" || reason === "killed" || reason === "unknown") {
      try { mainWindow.webContents.reload(); } catch { /* already gone */ }
    }
  });
  mainWindow.webContents.on("unresponsive", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try { mainWindow.webContents.reload(); } catch { /* already gone */ }
  });

  if (filesToOpen.length) mainWindow.loadURL(pageUrl(filesToOpen));
  else mainWindow.loadFile(INDEX);

  mainWindow.on("closed", () => { mainWindow = null; });
}

ipcMain.on("minimize", () => { if (mainWindow) mainWindow.minimize(); });
// PiP "back to tab" closes the floating window: cancel the automatic minimize
// so the player is visible again instead of staying hidden in the taskbar.
ipcMain.on("restore", () => {
  if (!mainWindow) return;
  try { mainWindow.setSkipTaskbar(false); } catch { /* closing */ }
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
});
// "منع الإشعارات": keep the player above popup windows while it is active.
// Two mechanisms, because neither alone is reliable on Windows:
//   1. always-on-top at the "screen-saver" level (the only level that maps to
//      HWND_TOPMOST), re-asserted periodically — Windows/DWM and fullscreen apps
//      can silently clear the topmost flag otherwise;
//   2. an active sweep that hides IDM's own popup dialogs.
let keepTopTimer = null;
function keepTop(on) {
  if (!mainWindow) return;
  try {
    mainWindow.setAlwaysOnTop(on, "screen-saver");
  } catch {
    /* window may be closing */
  }
  try {
    if (on) popups.start();
    else popups.stop();
  } catch {
    /* non-Windows / no PowerShell */
  }
  if (on && !keepTopTimer) {
    keepTopTimer = setInterval(() => {
      if (!mainWindow) return;
      try {
        mainWindow.setAlwaysOnTop(true, "screen-saver");
      } catch {
        /* ignore */
      }
    }, 3000);
    if (typeof keepTopTimer.unref === "function") keepTopTimer.unref();
  } else if (!on && keepTopTimer) {
    clearInterval(keepTopTimer);
    keepTopTimer = null;
  }
}
ipcMain.on("set-always-on-top", (event, val) => keepTop(!!val));

// Media files in a folder (used to queue the whole folder when a single file
// is opened). Accepts a folder path or a file URL/path; returns file:// URLs,
// unsorted — the renderer orders them naturally.
ipcMain.handle("list-media-folder", (event, target) => {
  try {
    let p = typeof target === "string" && target.startsWith("file:") ? fileURLToPath(target) : target;
    if (!p || !fs.statSync(p).isDirectory()) p = path.dirname(p);
    return fs
      .readdirSync(p, { withFileTypes: true })
      .filter((e) => e.isFile() && isMedia(e.name))
      .map((e) => pathToFileURL(path.join(p, e.name)).href);
  } catch {
    return [];
  }
});

// Persist the preferred startup size so the main process can honor it before
// the renderer has finished loading.
ipcMain.handle("set-start-maximized", (_event, value) => writeStartMaximized(value));

// Keep the OS window/taskbar icon in sync with the selected theme. The .exe,
// installer and Start-menu shortcut keep the original MO-PLAYER icon.
ipcMain.on("set-theme-icon", (_event, palestineTheme) => {
  setThemeWindowIcon(palestineTheme === true);
});

// Legacy-format fallback: decode/remux with the bundled ffmpeg so containers
// Chromium can't play (rm/rmvb, DivX AVI, FLV, WMV…) still work.
ipcMain.handle("probe-file", (event, target) => ffmpeg.probe(target));
ipcMain.handle("transcode-file", (event, target, options) => ffmpeg.transcode(target, options));
ipcMain.handle("select-audio-file", (event, target, audioTrack) => ffmpeg.selectAudio(target, audioTrack));
ipcMain.handle("cleanup-file", (event, target) => {
  ffmpeg.cleanup(target);
  return true;
});

// Remove temporary transcoded files and stop the popup sweep when the app closes.
app.on("before-quit", () => {
  popups.stop();
  try {
    const dir = path.join(require("os").tmpdir(), "mo-player-media");
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_e, argv) => {
    if (!mainWindow) return;
    try { mainWindow.setSkipTaskbar(false); } catch { /* closing */ }
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
    const files = getFileArgs(argv);
    if (files.length) mainWindow.webContents.send("open-files", files.map((f) => pathToFileURL(f).href));
  });
  app.whenReady().then(() => createWindow(getFileArgs(process.argv)));
}

// macOS: re-open a window when the dock icon is clicked and no window exists.
app.on("activate", () => {
  if (process.platform === "darwin" && BrowserWindow.getAllWindows().length === 0) {
    createWindow(getFileArgs(process.argv));
  }
});

app.on("window-all-closed", () => app.quit());

// Exported only to keep startup preference behavior testable without Electron.
module.exports = {
  _readStartMaximized: readStartMaximized,
  _createWindow: createWindow,
};
