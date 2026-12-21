import { describe, expect, it } from "vite-plus/test";
import { createKeyboard, InputState, LAYOUTS, normalizeKey } from "./input.ts";

function fed(layout: keyof typeof LAYOUTS, ...messages: Array<unknown>) {
  const state = new InputState();
  for (const m of messages) {
    LAYOUTS[layout].feed(state, m);
  }
  return state;
}

describe("layouts", () => {
  it("feeds tilt into the tilt axis", () => {
    expect(fed("tilt", { tilt: 0.5 }).axis("tilt")).toBe(0.5);
  });
  it("ignores malformed tilt data and keeps the last good value", () => {
    const s = fed("tilt", { tilt: 0.5 }, null, 5, {}, { tilt: "1" }, { tilt: null });
    expect(s.axis("tilt")).toBe(0.5);
  });
  it("presses a dpad button for the frame it arrives in", () => {
    const s = fed("dpad", { button: "a" }, { dpad: "left" });
    expect(s.pressed("a")).toBe(true);
    expect(s.held("a")).toBe(true);
    expect(s.pressed("left")).toBe(true);
    s.endFrame();
    expect(s.pressed("a")).toBe(false);
    expect(s.held("a")).toBe(false);
    expect(s.held("left")).toBe(false);
  });
  it("holds a kart button until it is released", () => {
    const s = fed("kart", { button: "gas", down: true });
    expect(s.pressed("gas")).toBe(true);
    s.endFrame();
    expect(s.pressed("gas")).toBe(false);
    expect(s.held("gas")).toBe(true);
    LAYOUTS.kart.feed(s, { button: "gas", down: false });
    expect(s.held("gas")).toBe(false);
  });
  it("feeds kart tilt into the steer axis", () => {
    expect(fed("kart", { tilt: -0.3 }).axis("steer")).toBe(-0.3);
  });
  it("returns 0 or false for unknown names", () => {
    const s = fed("tilt", { tilt: 0.5 });
    expect(s.axis("nope")).toBe(0);
    expect(s.held("nope")).toBe(false);
    expect(s.pressed("nope")).toBe(false);
  });
});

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
