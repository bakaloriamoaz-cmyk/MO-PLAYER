import { describe, expect, it } from "vitest";
import { formatKey, getEventKeyString } from "./keymap";
import {
  ACCEPT_ALL,
  activeCueText,
  clamp,
  dirOfPath,
  fmtSize,
  fmtTime,
  isAudioName,
  isMediaFile,
  isRareName,
  isValidPlaylist,
  naturalSort,
  parseSubtitles,
  pathToFileUrl,
  sameUrl,
  shouldStayOnTop,
} from "./utils";

/** Minimal File stand-in — the helpers only read name/type. */
const fakeFile = (name: string, type = "") => ({ name, type }) as File;

describe("fmtTime", () => {
  it("formats mm:ss and hh:mm:ss", () => {
    expect(fmtTime(0)).toBe("00:00");
    expect(fmtTime(65)).toBe("01:05");
    expect(fmtTime(3600)).toBe("1:00:00");
    expect(fmtTime(3661, true)).toBe("1:01:01");
  });

  it("clamps invalid values", () => {
    expect(fmtTime(NaN)).toBe("00:00");
    expect(fmtTime(-5)).toBe("00:00");
  });
});

describe("fmtSize", () => {
  it("scales units", () => {
    expect(fmtSize(0)).toBe("0 B");
    expect(fmtSize(512)).toBe("512 B");
    expect(fmtSize(1024)).toBe("1.0 KB");
    expect(fmtSize(1536 * 1024)).toBe("1.5 MB");
  });

  it("handles undefined", () => {
    expect(fmtSize(undefined)).toBe("—");
  });
});

describe("clamp / naturalSort", () => {
  it("clamps", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
  });

  it("sorts naturally", () => {
    expect(["file10", "file2", "file1"].sort(naturalSort)).toEqual(["file1", "file2", "file10"]);
  });
});

describe("parseSubtitles", () => {
  it("parses SRT", () => {
    const srt = "1\n00:00:01,000 --> 00:00:03,000\nمرحبا\n\n2\n00:00:04,000 --> 00:00:06,000\nعالم\n";
    const cues = parseSubtitles(srt, "srt");
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ start: 1, end: 3, text: "مرحبا" });
  });

  it("parses VTT with header", () => {
    const vtt = "WEBVTT\n\n00:00.500 --> 00:02.000\nأهلاً\n";
    expect(parseSubtitles(vtt, "vtt")[0]).toEqual({ start: 0.5, end: 2, text: "أهلاً" });
  });

  it("parses ASS with a Format line", () => {
    const ass = [
      "[Script Info]",
      "",
      "[V4+ Styles]",
      "Format: Name, Fontname",
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      "Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,مرحبا",
      "",
    ].join("\n");
    const cues = parseSubtitles(ass, "ass");
    expect(cues).toHaveLength(1);
    expect(cues[0].start).toBe(1);
    expect(cues[0].end).toBe(3);
    expect(cues[0].text).toBe("مرحبا");
  });

  it("skips a malformed cue instead of dropping the whole file", () => {
    const bad = "1\n00:00:01,000 -->\nتالف\n\n2\n00:00:02,000 --> 00:00:03,000\nسليم\n";
    const cues = parseSubtitles(bad, "srt");
    expect(cues).toHaveLength(1);
    expect(cues[0].text).toBe("سليم");
  });
});

describe("activeCueText", () => {
  const cues = [
    { start: 0, end: 2, text: "أ" },
    { start: 2, end: 4, text: "ب" },
  ];

  it("returns the cue active at t", () => {
    expect(activeCueText(cues, 1)).toBe("أ");
    expect(activeCueText(cues, 2)).toBe("ب");
  });

  it("returns empty outside the cues", () => {
    expect(activeCueText(cues, 5)).toBe("");
    expect(activeCueText([], 1)).toBe("");
  });
});

describe("pathToFileUrl / dirOfPath", () => {
  it("builds a file URL from a Windows path", () => {
    expect(pathToFileUrl("C:\\Videos\\a b.mp4")).toBe("file:///C:/Videos/a%20b.mp4");
  });

  it("builds a file URL from a unix path and keeps non-ASCII", () => {
    expect(pathToFileUrl("/home/user/فيلم.mp4")).toBe("file:///home/user/%D9%81%D9%8A%D9%84%D9%85.mp4");
  });

  it("returns the directory part", () => {
    expect(dirOfPath("C:\\Videos\\a.mp4")).toBe("C:\\Videos");
    expect(dirOfPath("/home/user/a.mp4")).toBe("/home/user");
  });
});

describe("sameUrl", () => {
  it("matches a picked file with its folder-listing URL", () => {
    expect(sameUrl("file:///C:/Videos/episode%203.mp4", "file:///c:/videos/episode%203.mp4")).toBe(true);
    expect(sameUrl("C:\\Videos\\a.mp4", "c:/videos/a.mp4")).toBe(true);
  });

  it("rejects different files", () => {
    expect(sameUrl("file:///C:/a.mp4", "file:///C:/b.mp4")).toBe(false);
  });
});

describe("isValidPlaylist", () => {
  it("accepts saved items", () => {
    expect(isValidPlaylist([{ id: "1", name: "a.mp4", url: "file:///a.mp4" }])).toBe(true);
  });

  it("rejects junk", () => {
    expect(isValidPlaylist(null)).toBe(false);
    expect(isValidPlaylist([{ name: "a.mp4" }])).toBe(false);
    expect(isValidPlaylist("nope")).toBe(false);
  });
});

describe("shouldStayOnTop (منع الإشعارات)", () => {
  it("holds the window above popups while playing", () => {
    expect(shouldStayOnTop(true, false)).toBe(true);
    expect(shouldStayOnTop(true, true)).toBe(true);
  });

  it("releases it when paused and not fullscreen", () => {
    expect(shouldStayOnTop(false, false)).toBe(false);
  });

  it("keeps it while fullscreen even when paused", () => {
    expect(shouldStayOnTop(false, true)).toBe(true);
  });

  it("keeps it while a media file is loaded, even when paused", () => {
    expect(shouldStayOnTop(false, false, true)).toBe(true);
    expect(shouldStayOnTop(false, false)).toBe(false);
  });
});

describe("keymap", () => {
  it("formats keys for display", () => {
    expect(formatKey("Space")).toBe("Space");
    expect(formatKey("ArrowLeft")).toBe("Left");
    expect(formatKey("ctrl+KeyO")).toBe("ctrl+O");
  });

  it("builds the internal key string", () => {
    const ev = { code: "KeyO", ctrlKey: true, shiftKey: false, altKey: false, metaKey: false } as KeyboardEvent;
    expect(getEventKeyString(ev)).toBe("ctrl+KeyO");
  });
});

describe("format support", () => {
  it("accepts modern and legacy containers", () => {
    for (const n of ["a.mp4", "a.mkv", "a.webm", "a.mov", "a.avi", "a.flv", "a.wmv", "a.m2ts", "a.vob", "a.divx"]) {
      expect(isMediaFile(fakeFile(n)), n).toBe(true);
    }
  });

  it("accepts rare RealMedia and legacy audio", () => {
    expect(isRareName("movie.rm")).toBe(true);
    expect(isRareName("movie.rmvb")).toBe(true);
    expect(isMediaFile(fakeFile("movie.rm"))).toBe(true);
    expect(isMediaFile(fakeFile("old.ra"))).toBe(true);
    expect(isMediaFile(fakeFile("cd.ape"))).toBe(true);
    expect(isAudioName("soundtrack.ac3")).toBe(true);
  });

  it("rejects non-media files", () => {
    expect(isMediaFile(fakeFile("notes.txt"))).toBe(false);
    expect(isMediaFile(fakeFile("photo.jpg"))).toBe(false);
  });

  it("advertises the rare extensions in the picker filter", () => {
    expect(ACCEPT_ALL).toContain(".rm");
    expect(ACCEPT_ALL).toContain(".rmvb");
    expect(ACCEPT_ALL).toContain(".ape");
  });
});
