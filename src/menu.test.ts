import { describe, expect, it } from "vitest";
import { buildMenu, type Actions, type MenuState } from "./menu";
import { dictionaries, type Key } from "./i18n";
import type { MenuEntry } from "./types";

const tracks = [
  {
    index: 0,
    streamIndex: 1,
    codec: "aac",
    language: "eng",
    title: "Original",
    channels: 2,
    layout: "stereo",
    default: false,
  },
  {
    index: 1,
    streamIndex: 2,
    codec: "eac3",
    language: "ara",
    title: "Arabic",
    channels: 6,
    layout: "5.1",
    default: true,
  },
];

function state(audioTracks = tracks): MenuState {
  return {
    playing: true,
    hasMedia: true,
    speed: 1,
    playMode: "sequential",
    aspect: "auto",
    flip: false,
    muted: false,
    subsEnabled: false,
    hasSub: false,
    panelOpen: false,
    showStatus: true,
    startMaximized: true,
    accent: "blue",
    lang: "en",
    eqPreset: "flat",
    fullscreen: false,
    canInstall: false,
    isDesktop: true,
    keymap: {},
    audioTracks,
    audioTrack: 1,
    audioSwitching: false,
  };
}

function actions(selected: number[]): Actions {
  const noop = () => {};
  return new Proxy(
    { selectAudioTrack: (index: number) => selected.push(index) } as unknown as Actions,
    {
      get(target, property) {
        return Reflect.get(target, property) ?? noop;
      },
    },
  );
}

function findSub(entries: MenuEntry[], label: string): Extract<MenuEntry, { type: "sub" }> | undefined {
  return entries.find((entry): entry is Extract<MenuEntry, { type: "sub" }> =>
    entry.type === "sub" && entry.label === label,
  );
}

describe("multi-audio menu", () => {
  it("shows labeled, checked stream choices and calls the selected track action", () => {
    const selected: number[] = [];
    const menu = buildMenu((key: Key) => dictionaries.en[key], state(), actions(selected));
    const audioMenu = findSub(menu, dictionaries.en.m_audio);
    expect(audioMenu).toBeDefined();

    const trackMenu = findSub(audioMenu!.items, dictionaries.en.audio_track);
    expect(trackMenu).toBeDefined();
    const options = trackMenu!.items.filter(
      (entry): entry is Extract<MenuEntry, { type: "item" }> => entry.type === "item",
    );
    expect(options).toHaveLength(2);
    expect(options[0].label).toContain("Audio track 1 · ENG · Original · AAC");
    expect(options[1].label).toContain("Audio track 2 · ARA · Arabic · EAC3");
    expect(options[1].checked).toBe(true);

    options[0].onClick();
    expect(selected).toEqual([0]);
  });

  it("exposes the startup window-size preference only in the desktop app", () => {
    const desktopMenu = buildMenu((key: Key) => dictionaries.en[key], state(), actions([]));
    const desktopView = findSub(desktopMenu, dictionaries.en.m_view);
    const startup = desktopView?.items.find(
      (entry): entry is Extract<MenuEntry, { type: "item" }> =>
        entry.type === "item" && entry.label === dictionaries.en.start_maximized,
    );
    expect(startup?.checked).toBe(true);

    const browserMenu = buildMenu(
      (key: Key) => dictionaries.en[key],
      { ...state(), isDesktop: false },
      actions([]),
    );
    const browserView = findSub(browserMenu, dictionaries.en.m_view);
    expect(
      browserView?.items.some((entry) => entry.type !== "sep" && entry.label === dictionaries.en.start_maximized),
    ).toBe(false);
  });

  it("hides the chooser when there is only one audio stream", () => {
    const menu = buildMenu(
      (key: Key) => dictionaries.en[key],
      state(tracks.slice(0, 1)),
      actions([]),
    );
    const audioMenu = findSub(menu, dictionaries.en.m_audio);
    expect(audioMenu).toBeDefined();
    expect(findSub(audioMenu!.items, dictionaries.en.audio_track)).toBeUndefined();
  });
});
