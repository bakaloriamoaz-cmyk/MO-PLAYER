import { describe, expect, it } from "vitest";
import { formatPlaybackTime } from "./TimeDisplay";

describe("playback time display", () => {
  it("shows elapsed time by default", () => {
    expect(formatPlaybackTime(32, 120, false)).toEqual({ current: "00:32", total: "02:00" });
  });

  it("switches to a negative remaining-time display", () => {
    expect(formatPlaybackTime(32, 120, true)).toEqual({ current: "−01:28", total: "02:00" });
  });

  it("keeps remaining time at zero after playback ends", () => {
    expect(formatPlaybackTime(150, 120, true)).toEqual({ current: "−00:00", total: "02:00" });
  });

  it("does not show a negative clock before duration is known", () => {
    expect(formatPlaybackTime(0, 0, true)).toEqual({ current: "00:00", total: "--:--" });
  });
});
