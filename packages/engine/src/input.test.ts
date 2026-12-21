import { describe, expect, it } from "vite-plus/test";
import { InputState, keys, normalizeKey } from "./input.ts";

const make = () => new InputState({ move: "axis", jump: "button" });

describe("InputState", () => {
  it("stores axes, clamped to −1…1", () => {
    const s = make();
    s.setAxis("move", 0.5);
    expect(s.axis("move")).toBe(0.5);
    s.setAxis("move", 3);
    expect(s.axis("move")).toBe(1);
    s.setAxis("move", -3);
    expect(s.axis("move")).toBe(-1);
  });
  it("ignores values that are not finite", () => {
    const s = make();
    s.setAxis("move", 0.5);
    s.setAxis("move", Number.NaN);
    s.setAxis("move", Infinity);
    expect(s.axis("move")).toBe(0.5);
  });
  it("presses on hold, holds until release", () => {
    const s = make();
    s.hold("jump");
    expect(s.pressed("jump")).toBe(true);
    expect(s.held("jump")).toBe(true);
    s.endFrame();
    expect(s.pressed("jump")).toBe(false);
    expect(s.held("jump")).toBe(true);
    s.hold("jump");
    expect(s.pressed("jump")).toBe(false);
    s.release("jump");
    expect(s.held("jump")).toBe(false);
  });
  it("taps for one frame", () => {
    const s = make();
    s.tap("jump");
    expect(s.pressed("jump")).toBe(true);
    expect(s.held("jump")).toBe(true);
    s.endFrame();
    expect(s.pressed("jump")).toBe(false);
    expect(s.held("jump")).toBe(false);
  });
  it("throws for unknown actions and actions of the wrong kind", () => {
    const s = make();
    expect(() => s.axis("nope")).toThrow(/nope/);
    expect(() => s.held("nope")).toThrow(/nope/);
    expect(() => s.setAxis("jump", 1)).toThrow(/jump/);
    expect(() => s.hold("move")).toThrow(/move/);
  });
});

const makeKeys = () => {
  const state = new InputState({ move: "axis", jump: "button" });
  const binding = keys("p1", {
    a: { axis: "move", dir: -1 },
    d: { axis: "move", dir: 1 },
    " ": { button: "jump" },
    W: { button: "jump" },
  });
  const send = (key: string, down: boolean) => binding.read({ key, down }, state);
  return { state, binding, send };
};

describe("keys", () => {
  it("is the keyboard source of its owner", () => {
    const { binding } = makeKeys();
    expect(binding.source).toBe("keyboard");
    expect(binding.owner).toBe("p1");
    expect(binding.takes?.("a")).toBe(true);
    expect(binding.takes?.("w")).toBe(true);
    expect(binding.takes?.("z")).toBe(false);
  });
  it("sums held axis keys", () => {
    const { state, send } = makeKeys();
    send("a", true);
    expect(state.axis("move")).toBe(-1);
    send("d", true);
    expect(state.axis("move")).toBe(0);
    send("a", false);
    expect(state.axis("move")).toBe(1);
  });
  it("ignores auto-repeat of a held key", () => {
    const { state, send } = makeKeys();
    send(" ", true);
    send(" ", true);
    expect(state.pressed("jump")).toBe(true);
    state.endFrame();
    send(" ", true);
    expect(state.pressed("jump")).toBe(false);
    send(" ", false);
    expect(state.held("jump")).toBe(false);
  });
  it("reads Shift and CapsLock variants as the same key", () => {
    const { state, send } = makeKeys();
    send("A", true);
    expect(state.axis("move")).toBe(-1);
    send("w", true);
    expect(state.held("jump")).toBe(true);
  });
  it("ignores malformed messages and unmapped keys", () => {
    const { state, binding, send } = makeKeys();
    for (const m of [null, 5, {}, { key: "a" }, { key: 1, down: true }]) {
      binding.read(m, state);
    }
    send("z", true);
    expect(state.axis("move")).toBe(0);
    expect(state.held("jump")).toBe(false);
  });
});

describe("normalizeKey", () => {
  it("keeps named keys as they are", () => {
    expect(normalizeKey("ArrowUp")).toBe("ArrowUp");
    expect(normalizeKey("S")).toBe("s");
  });
});
