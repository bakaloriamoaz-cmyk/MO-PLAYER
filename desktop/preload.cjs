const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("moPlayer", {
  onOpenFiles: (cb) => ipcRenderer.on("open-files", (_e, urls) => cb(urls)),
  minimize: () => ipcRenderer.send("minimize"),
  restore: () => ipcRenderer.send("restore"),
  listFolder: (dir) => ipcRenderer.invoke("list-media-folder", dir),
  setAlwaysOnTop: (val) => ipcRenderer.send("set-always-on-top", val),
  setStartMaximized: (val) => ipcRenderer.invoke("set-start-maximized", val),
  setThemeIcon: (palestineTheme) => ipcRenderer.send("set-theme-icon", palestineTheme),
  // Legacy-format fallback (bundled ffmpeg): probe / decode / cleanup.
  probe: (target) => ipcRenderer.invoke("probe-file", target),
  transcode: (target, options) => ipcRenderer.invoke("transcode-file", target, options),
  selectAudio: (target, audioTrack) => ipcRenderer.invoke("select-audio-file", target, audioTrack),
  cleanup: (url) => ipcRenderer.invoke("cleanup-file", url)
});
