// "منع الإشعارات" — keep IDM's popup dialogs away while the player is active.
//
// Keeping the player always-on-top is not enough on its own: when the player is
// windowed it does not cover a popup that IDM opens in another corner of the
// screen, and Windows/electron can silently drop the topmost flag. So while the
// player is active we (a) re-assert always-on-top from the shell and (b) run a
// small Windows sweep that hides IDM's dialogs ("Download complete", download
// progress, …). Only those popups are touched — IDM's main window and its
// "Download File Info" / Options dialogs are left alone.
//
// Everything degrades gracefully: on non-Windows platforms, or if PowerShell is
// unavailable, the sweep simply never runs.

const { execFile } = require("child_process");

const RULES = {
  /** process names (lowercase) that belong to Internet Download Manager */
  processes: ["idman", "idm", "idmnetmon"],
  /** titles that are always popups, whatever app shows them */
  blockAny: ["download complete", "download progress", "tell a friend", "registration"],
  /** titles that only count when the window belongs to IDM */
  blockIdm: ["downloading "],
  /** IDM dialogs the user still needs */
  skip: ["file info", "options", "about", "license", "activation"],
  /** IDM's main window title — never hide it */
  mainTitle: "internet download manager",
};

/** Same rule table the generated PowerShell sweep uses — kept for tests. */
function shouldBlockPopup(processName, title) {
  if (!title) return false;
  const t = title.toLowerCase().trim();
  if (!t || t === RULES.mainTitle) return false;
  if (RULES.skip.some((k) => t.includes(k))) return false;
  if (RULES.blockAny.some((k) => t.includes(k))) return true;
  if (!processName) return false;
  if (!RULES.processes.includes(processName.toLowerCase())) return false;
  return RULES.blockIdm.some((k) => t.includes(k));
}

/** Build a self-contained PowerShell script that sweeps and hides popups. */
function buildScript() {
  const q = (arr) => arr.map((p) => `"${p}"`).join(",");
  return `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
public static class MopPopups {
  private delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr p);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr h, StringBuilder sb, int n);
  private static string[] PROCS = new string[] { ${q(RULES.processes)} };
  private static string[] BLOCK_ANY = new string[] { ${q(RULES.blockAny)} };
  private static string[] BLOCK_IDM = new string[] { ${q(RULES.blockIdm)} };
  private static string[] SKIP = new string[] { ${q(RULES.skip)} };
  public static bool ShouldBlock(string proc, string title) {
    if (title == null) return false;
    string t = title.Trim().ToLowerInvariant();
    if (t.Length == 0) return false;
    if (t == "${RULES.mainTitle}") return false;
    foreach (string k in SKIP) if (t.Contains(k)) return false;
    foreach (string k in BLOCK_ANY) if (t.Contains(k)) return true;
    if (string.IsNullOrEmpty(proc)) return false;
    bool isIdm = false;
    foreach (string p in PROCS) if (string.Equals(p, proc, StringComparison.OrdinalIgnoreCase)) { isIdm = true; break; }
    if (!isIdm) return false;
    foreach (string k in BLOCK_IDM) if (t.Contains(k)) return true;
    return false;
  }
  public static void Sweep() {
    EnumWindows(delegate(IntPtr h, IntPtr p) {
      if (!IsWindowVisible(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      string proc = "";
      try { proc = Process.GetProcessById((int)pid).ProcessName; } catch { }
      StringBuilder sb = new StringBuilder(512);
      GetWindowText(h, sb, 512);
      if (ShouldBlock(proc, sb.ToString())) ShowWindow(h, 0);
      return true;
    }, IntPtr.Zero);
  }
}
'@
while ($true) { [MopPopups]::Sweep(); Start-Sleep -Milliseconds 800 }
`;
}

let child = null;

/** Start the background sweep (Windows only). Safe to call repeatedly. */
function start() {
  if (process.platform !== "win32" || child) return;
  try {
    child = execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", buildScript()],
      { windowsHide: true, timeout: 0 },
      () => {
        child = null;
      }
    );
    child.on("error", () => {
      child = null;
    });
    child.on("exit", () => {
      child = null;
    });
  } catch {
    child = null;
  }
}

/** Stop the sweep and let IDM's windows be again. */
function stop() {
  if (!child) return;
  const c = child;
  child = null;
  try {
    c.kill();
  } catch {
    /* ignore */
  }
}

module.exports = { RULES, shouldBlockPopup, buildScript, start, stop, _running: () => !!child };
