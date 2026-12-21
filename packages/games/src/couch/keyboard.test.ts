import { normalizeKey } from "@couch/engine";
import { describe, expect, it } from "vite-plus/test";
import { createKeyboard } from "./keyboard.ts";

const tiltOf = (out: Array<{ playerId: string; data: unknown }>, id: string) =>
  out.find((m) => m.playerId === id)?.data;

describe("keyboard", () => {
  it("moves an axis toward its key at 4 per second, clamped", () => {
    const kb = createKeyboard("tilt", ["p1", "p2"]);
    kb.keydown("w");
    expect(tiltOf(kb.tick(0.1), "p1")).toEqual({ tilt: expect.closeTo(-0.4, 9) });
    expect(tiltOf(kb.tick(1), "p1")).toEqual({ tilt: -1 });
  });
  it("returns toward 0 after release", () => {
    const kb = createKeyboard("tilt", ["p1"]);
    kb.keydown("s");
    kb.tick(1);
    kb.keyup("s");
    expect(tiltOf(kb.tick(0.1), "p1")).toEqual({ tilt: expect.closeTo(0.6, 9) });
    expect(tiltOf(kb.tick(1), "p1")).toEqual({ tilt: 0 });
  });
  it("maps player 2 to the arrow keys", () => {
    const kb = createKeyboard("tilt", ["p1", "p2"]);
    kb.keydown("ArrowDown");
    expect(tiltOf(kb.tick(0.1), "p2")).toEqual({ tilt: expect.closeTo(0.4, 9) });
    expect(tiltOf(kb.tick(0.1), "p1")).toBeUndefined();
  });
  it("ignores keys of players that are not in the game", () => {
    const kb = createKeyboard("tilt", ["p1"]);
    kb.keydown("ArrowUp");
    expect(kb.tick(0.5)).toEqual([]);
  });
  it("sends dpad keys as the messages a phone would send", () => {
    const kb = createKeyboard("dpad", ["p1"]);
    kb.keydown("ArrowUp");
    kb.keydown("Enter");
    expect(kb.tick(0.016)).toEqual([
      { playerId: "p1", data: { dpad: "up" } },
      { playerId: "p1", data: { button: "a" } },
    ]);
    expect(kb.tick(0.016)).toEqual([]);
  });
  it("has no keys for kart yet", () => {
    const kb = createKeyboard("kart", ["p1"]);
    kb.keydown("w");
    expect(kb.tick(0.5)).toEqual([]);
  });
});

describe("key case", () => {
  it("W with Shift moves like w, and its keyup releases w", () => {
    const kb = createKeyboard("tilt", ["p1"]);
    kb.keydown("W");
    expect(kb.tick(0.1)).toEqual([{ playerId: "p1", data: { tilt: -0.4 } }]);
    kb.keyup("w");
    kb.tick(1);
    expect(kb.tick(1)).toEqual([]);
  });

  it("keeps named keys as they are", () => {
    expect(normalizeKey("ArrowUp")).toBe("ArrowUp");
    expect(normalizeKey("S")).toBe("s");
  });
});
