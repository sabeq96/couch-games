import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const speaker = { song: vi.fn(), effect: vi.fn(), mute: vi.fn() };
vi.mock("@couch/games/sound", () => ({ createSpeaker: async () => speaker, sounds: [] }));

/** What the page tries whether it may be heard with. */
class FakeContext extends EventTarget {
  static last: FakeContext;
  state = "suspended";
  close = vi.fn(async () => {});
  constructor() {
    super();
    FakeContext.last = this;
  }
  run() {
    this.state = "running";
    this.dispatchEvent(new Event("statechange"));
  }
}

let saved: Map<string, string>;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  saved = new Map();
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});

afterEach(() => vi.unstubAllGlobals());

it("plays by itself, not muted, where the browser lets it", async () => {
  const { playSong, sound, startSound } = await import("./sound.ts");
  playSong("menu");
  startSound();
  FakeContext.last.run();
  await vi.waitFor(() => expect(speaker.song).toHaveBeenCalledWith("menu"));
  expect(speaker.mute).toHaveBeenLastCalledWith(false);
  expect(sound).toEqual({ locked: false, muted: false });
  expect(FakeContext.last.close).toHaveBeenCalledOnce();
});

it("waits for a click or a key where the browser does not", async () => {
  const { sound, startSound, unlockSound } = await import("./sound.ts");
  startSound();
  expect(sound.locked).toBe(true);
  await unlockSound();
  expect(sound.locked).toBe(false);
  expect(speaker.song).toHaveBeenCalledOnce();
});

it("stays muted the next time once someone muted it", async () => {
  const before = await import("./sound.ts");
  before.mute(true);
  vi.resetModules();
  const { sound, unlockSound } = await import("./sound.ts");
  expect(sound.muted).toBe(true);
  await unlockSound();
  expect(speaker.mute).toHaveBeenLastCalledWith(true);
});
