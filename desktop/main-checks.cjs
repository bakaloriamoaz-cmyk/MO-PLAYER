// Verifies the desktop shell wiring without needing the Electron binary:
// always-on-top (منع الإشعارات), PiP restore, and folder auto-queue.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");

test("desktop shell: always-on-top, restore and folder listing", async () => {
  const calls = [];
  const handlers = {};
  const win = {
    setAlwaysOnTop: (...a) => calls.push(["setAlwaysOnTop", ...a]),
    setSkipTaskbar: (...a) => calls.push(["setSkipTaskbar", ...a]),
    minimize: () => calls.push(["minimize"]),
    restore: () => calls.push(["restore"]),
    show: () => calls.push(["show"]),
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
      whenReady: () => Promise.resolve(),
      quit: () => {},
    },
    BrowserWindow: function () {
      return win;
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
  try {
    require("./main.cjs");
  } finally {
    Module._load = originalLoad;
  }
  await new Promise((r) => setTimeout(r, 10));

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
  assert.ok(calls.slice(mark).some((c) => c[0] === "show"));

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
    const fd = fs.openSync(file, "r");
    const head = Buffer.alloc(4);
    fs.readSync(fd, head, 0, 4, 0);
    fs.closeSync(fd);
    // ICO header: reserved 0, type 1.
    assert.equal(head.readUInt16LE(0), 0);
    assert.equal(head.readUInt16LE(2), 1);
  }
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
