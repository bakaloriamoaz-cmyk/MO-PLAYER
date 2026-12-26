// Verifies the desktop shell wiring without needing the Electron binary:
// always-on-top (منع الإشعارات), PiP restore, and folder auto-queue.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");

test("desktop shell: startup sizing, always-on-top, restore and folder listing", async () => {
  const calls = [];
  const handlers = {};
  const windowOptions = [];
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mop-user-data-"));
  const win = {
    setAlwaysOnTop: (...a) => calls.push(["setAlwaysOnTop", ...a]),
    setSkipTaskbar: (...a) => calls.push(["setSkipTaskbar", ...a]),
    minimize: () => calls.push(["minimize"]),
    restore: () => calls.push(["restore"]),
    show: () => calls.push(["show"]),
    setIcon: (icon) => calls.push(["setIcon", icon.path]),
    maximize: () => calls.push(["maximize"]),
    isMaximized: () => false,
    focus: () => calls.push(["focus"]),
    isMinimized: () => true,
    isVisible: () => false,
    isDestroyed: () => false,
    on: () => {},
    once: (ev, fn) => { handlers["once:" + ev] = fn; },
    loadURL: () => {},
    loadFile: () => {},
    webContents: {
      setWindowOpenHandler: () => {},
      send: () => {},
      once: (ev, fn) => { handlers["wc-once:" + ev] = fn; },
      on: (ev, fn) => { handlers["wc-on:" + ev] = fn; },
      reload: () => calls.push(["reload"]),
    },
  };
  const electron = {
    app: {
      setAppUserModelId: () => {},
      requestSingleInstanceLock: () => true,
      on: () => {},
      getPath: (key) => {
        assert.equal(key, "userData");
        return userDataDir;
      },
      whenReady: () => Promise.resolve(),
      quit: () => {},
    },
    BrowserWindow: function (options) {
      windowOptions.push(options);
      return win;
    },
    nativeImage: {
      createFromPath: (iconPath) => ({ path: iconPath, isEmpty: () => false }),
    },
    Menu: { setApplicationMenu: () => {} },
    shell: { openExternal: () => {} },
    ipcMain: {
      on: (ch, fn) => {
        handlers[ch] = fn;
      },
      handle: (ch, fn) => {
        handlers[ch] = fn;
      },
    },
  };

  const originalLoad = Module._load;
  Module._load = function (request, ...rest) {
    if (request === "electron") return electron;
    return originalLoad.call(this, request, ...rest);
  };
  let main;
  try {
    main = require("./main.cjs");
  } finally {
    Module._load = originalLoad;
  }
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(windowOptions[0].icon, path.join(__dirname, "resources", "icon.ico"));

  // منع الإشعارات: hold the player above popups while playing.
  assert.equal(typeof handlers["set-always-on-top"], "function");
  handlers["set-always-on-top"](null, true);
  handlers["set-always-on-top"](null, false);
  assert.deepEqual(calls[0], ["setAlwaysOnTop", true, "screen-saver"]);
  assert.deepEqual(calls[1], ["setAlwaysOnTop", false, "screen-saver"]);

  // PiP "back to tab": cancel the automatic minimize, and never leave the
  // window hidden (a hidden window still plays audio but has no taskbar button).
  assert.equal(typeof handlers["restore"], "function");
  let mark = calls.length;
  handlers["restore"]();
  let seen = calls.slice(mark);
  assert.ok(seen.some((c) => c[0] === "setSkipTaskbar" && c[1] === false));
  assert.ok(seen.some((c) => c[0] === "restore"));
  assert.ok(seen.some((c) => c[0] === "show"));
  assert.ok(seen.some((c) => c[0] === "focus"));

  // The first paint is the main show trigger.
  assert.equal(typeof handlers["once:ready-to-show"], "function");
  mark = calls.length;
  handlers["once:ready-to-show"]();
  const startupCalls = calls.slice(mark);
  assert.ok(startupCalls.some((c) => c[0] === "show"));
  assert.ok(startupCalls.some((c) => c[0] === "maximize"));
  assert.ok(startupCalls.findIndex((c) => c[0] === "maximize") < startupCalls.findIndex((c) => c[0] === "show"));
  const maximizeCalls = calls.filter((c) => c[0] === "maximize").length;
  assert.equal(typeof handlers["wc-once:did-finish-load"], "function");
  handlers["wc-once:did-finish-load"]();
  assert.equal(calls.filter((c) => c[0] === "maximize").length, maximizeCalls);
  assert.equal(main._readStartMaximized(), true);
  assert.equal(typeof handlers["set-start-maximized"], "function");
  assert.equal(await handlers["set-start-maximized"](null, false), true);
  assert.equal(main._readStartMaximized(), false);
  assert.equal(await handlers["set-start-maximized"](null, "false"), false);
  assert.equal(main._readStartMaximized(), false);

  // The saved normal-size preference is respected on the following window.
  mark = calls.length;
  main._createWindow([]);
  handlers["once:ready-to-show"]();
  assert.ok(calls.slice(mark).some((c) => c[0] === "show"));
  assert.ok(!calls.slice(mark).some((c) => c[0] === "maximize"));
  assert.equal(typeof handlers["select-audio-file"], "function");

  // The window/taskbar icon follows the theme while the app shortcut stays original.
  assert.equal(typeof handlers["set-theme-icon"], "function");
  mark = calls.length;
  handlers["set-theme-icon"](null, true);
  assert.deepEqual(calls.slice(mark), [["setIcon", path.join(__dirname, "resources", "palestine-icon.png")]]);
  mark = calls.length;
  handlers["set-theme-icon"](null, false);
  assert.deepEqual(calls.slice(mark), [["setIcon", path.join(__dirname, "resources", "icon.ico")]]);

  // A crashed renderer must reload the page instead of staying blank.
  assert.equal(typeof handlers["wc-on:render-process-gone"], "function");
  mark = calls.length;
  handlers["wc-on:render-process-gone"](null, { reason: "crashed" });
  assert.ok(calls.slice(mark).some((c) => c[0] === "reload"));
  mark = calls.length;
  handlers["wc-on:render-process-gone"](null, { reason: "clean-exit" });
  assert.equal(calls.length, mark);

  // Folder auto-queue: only media files, as file:// URLs.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mop-"));
  fs.writeFileSync(path.join(dir, "episode 2.mp4"), "");
  fs.writeFileSync(path.join(dir, "episode 10.mkv"), "");
  fs.writeFileSync(path.join(dir, "notes.txt"), "");
  const urls = handlers["list-media-folder"](null, dir);
  assert.equal(urls.length, 2);
  assert.ok(urls.every((u) => u.startsWith("file:///")));
  assert.ok(urls.some((u) => u.endsWith("episode%202.mp4")));
  assert.ok(urls.some((u) => u.endsWith("episode%2010.mkv")));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(userDataDir, { recursive: true, force: true });
});

test("ffmpeg bridge: path conversion and graceful degradation", async () => {
  const ff = require("./ffmpeg.cjs");
  // file:// URLs (including Windows drive letters) must become real paths.
  assert.ok(/C:[\\/]Videos[\\/]a\.rm$/.test(ff._toPath("file:///C:/Videos/a.rm")));
  assert.equal(ff._toPath("/tmp/x.mp4"), "/tmp/x.mp4");
  assert.equal(ff._toPath(""), "");
  // No binary bundled (dev checkout) → calls fail gracefully, never throw.
  assert.equal(typeof ff.haveFfmpeg(), "boolean");
  const p = await ff.probe("file:///C:/nope.rm");
  assert.equal(p.ok, false);
  const t = await ff.transcode("file:///C:/nope.rm");
  assert.equal(t.ok, false);
  const parsed = ff._parseStreams([
    { index: 0, codec_type: "video", codec_name: "h264" },
    { index: 1, codec_type: "audio", codec_name: "aac", tags: { language: "eng" } },
    { index: 2, codec_type: "audio", codec_name: "aac", tags: { language: "ara", title: "Arabic" }, disposition: { default: 1 } },
  ]);
  assert.equal(parsed.audioTracks.length, 2);
  assert.deepEqual(parsed.audioTracks.map((track) => track.index), [0, 1]);
  assert.equal(parsed.audioTracks[1].language, "ara");
  assert.equal(parsed.audioTracks[1].default, true);
  assert.deepEqual(ff._buildMapArgs(true, 1), ["-map", "0:v:0?", "-map", "0:a:1"]);
  assert.deepEqual(ff._buildMapArgs(false, 0), ["-map", "0:v:0?", "-map", "0:a:0?"]);
});

test("file icons: every associated format ships its own icon", () => {
  const pkg = require("./package.json");
  const assoc = pkg.build.fileAssociations;
  assert.ok(Array.isArray(assoc) && assoc.length > 0);
  const seen = new Set();
  for (const item of assoc) {
    const exts = Array.isArray(item.ext) ? item.ext : [item.ext];
    for (const ext of exts) {
      assert.ok(!seen.has(ext), `duplicate association for .${ext}`);
      seen.add(ext);
    }
    // A per-format icon is what keeps artwork-less files distinguishable in
    // Explorer instead of every format showing the same application icon.
    assert.ok(item.icon, `missing icon for ${exts.join(", ")}`);
    const file = path.join(__dirname, item.icon);
    assert.ok(fs.existsSync(file), `icon not found: ${item.icon}`);
    const ico = fs.readFileSync(file);
    // ICO header: reserved 0, type 1, followed by all seven approved sizes.
    assert.equal(ico.readUInt16LE(0), 0);
    assert.equal(ico.readUInt16LE(2), 1);
    const count = ico.readUInt16LE(4);
    assert.equal(count, 7, `${item.icon} should contain seven sizes`);
    const dimensions = [];
    for (let i = 0; i < count; i++) {
      const entry = 6 + i * 16;
      const width = ico[entry] || 256;
      const height = ico[entry + 1] || 256;
      const bytes = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);
      assert.ok(offset + bytes <= ico.length, `${item.icon} entry ${i} is truncated`);
      assert.ok(
        ico.subarray(offset, offset + 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
        `${item.icon} entry ${i} should be a PNG image`,
      );
      assert.equal(ico.readUInt32BE(offset + 16), width, `${item.icon} width mismatch`);
      assert.equal(ico.readUInt32BE(offset + 20), height, `${item.icon} height mismatch`);
      dimensions.push(width);
    }
    assert.deepEqual(dimensions.sort((a, b) => a - b), [16, 24, 32, 48, 64, 128, 256]);
  }
  assert.equal(seen.size, 48, "all 48 supported formats should have a file icon");
});

test("Windows setup: keep in-place upgrades and add a Start-menu uninstaller", () => {
  const pkg = require("./package.json");
  const nsis = pkg.build.nsis;
  assert.equal(pkg.build.appId, "app.moplayer", "keep the appId stable for upgrades");
  assert.equal(nsis.allowToChangeInstallationDirectory, false);
  assert.equal(nsis.createStartMenuShortcut, true);
  assert.equal(nsis.menuCategory, "MO-PLAYER");
  const appIconPath = path.join(__dirname, pkg.build.win.icon);
  assert.ok(fs.existsSync(appIconPath), `missing app icon: ${pkg.build.win.icon}`);
  const appIcon = fs.readFileSync(appIconPath);
  assert.equal(appIcon.readUInt16LE(0), 0);
  assert.equal(appIcon.readUInt16LE(2), 1);
  assert.equal(appIcon.readUInt16LE(4), 7, "app icon should contain seven resolutions");
  assert.ok(fs.existsSync(path.join(__dirname, "resources", "palestine-icon.png")));
  assert.ok(pkg.build.extraResources.some((r) => r.from === "resources/icon.ico" && r.to === "mo-player-icon.ico"));
  assert.ok(pkg.build.extraResources.some((r) => r.from === "resources/palestine-icon.png" && r.to === "palestine-icon.png"));
  assert.ok(fs.existsSync(path.join(__dirname, "resources", nsis.include)));
  const script = fs.readFileSync(path.join(__dirname, "resources", nsis.include), "utf8");
  assert.match(script, /!macro customInstall/);
  assert.match(script, /Uninstall MO-PLAYER\.lnk/);
  assert.match(script, /\$INSTDIR\\\$\{UNINSTALL_FILENAME\}/);
  assert.match(script, /!macro customUnInstall/);
  assert.match(script, /Delete .*Uninstall MO-PLAYER\.lnk/);
});

test("popup blocker: targets IDM popups only", () => {
  const pb = require("./popup-block.cjs");
  // IDM popups are blocked…
  assert.equal(pb.shouldBlockPopup("IDMan", "Download complete"), true);
  assert.equal(pb.shouldBlockPopup("idman", "Download progress"), true);
  assert.equal(pb.shouldBlockPopup("idmnetmon", "Downloading movie.mkv"), true);
  // …but its main window and its functional dialogs are left alone.
  assert.equal(pb.shouldBlockPopup("idman", "Internet Download Manager"), false);
  assert.equal(pb.shouldBlockPopup("idman", "Downloading file info"), false);
  assert.equal(pb.shouldBlockPopup("idman", "Internet Download Manager - Options"), false);
  assert.equal(pb.shouldBlockPopup("idman", "License activation"), false);
  // Strong popup titles are hidden whatever app shows them…
  assert.equal(pb.shouldBlockPopup("chrome", "Download complete"), true);
  assert.equal(pb.shouldBlockPopup("", "Download complete"), true);
  // …but a generic "Downloading…" title only counts for IDM.
  assert.equal(pb.shouldBlockPopup("chrome", "Downloading movie.mkv"), false);
  assert.equal(pb.shouldBlockPopup("idman", ""), false);
  // The generated sweep carries the same rule table.
  const script = pb.buildScript();
  assert.ok(script.includes("MopPopups"));
  assert.ok(script.includes("download complete"));
  assert.ok(script.includes("file info"));
  assert.equal(pb._running(), false);
});
