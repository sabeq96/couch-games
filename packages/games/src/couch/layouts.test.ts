import { InputState } from "@couch/engine";
import { describe, expect, it } from "vite-plus/test";
import type { Player } from "./contract.ts";
import { LAYOUTS, couchInput, phoneSource } from "./layouts.ts";

function fed(layout: keyof typeof LAYOUTS, ...messages: Array<unknown>) {
  const state = new InputState(LAYOUTS[layout].actions);
  for (const m of messages) {
    LAYOUTS[layout].read(m, state);
  }
  return state;
}

describe("layouts", () => {
  it("reads tilt into the tilt axis", () => {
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
  it("ignores unknown dpad and kart button names", () => {
    expect(() => fed("dpad", { button: "x" }, { dpad: "diagonal" })).not.toThrow();
    expect(() => fed("kart", { button: "nitro", down: true })).not.toThrow();
  });
  it("holds a kart button until it is released", () => {
    const s = fed("kart", { button: "gas", down: true });
    expect(s.pressed("gas")).toBe(true);
    s.endFrame();
    expect(s.pressed("gas")).toBe(false);
    expect(s.held("gas")).toBe(true);
    LAYOUTS.kart.read({ button: "gas", down: false }, s);
    expect(s.held("gas")).toBe(false);
  });
  it("reads kart tilt into the steer axis", () => {
    expect(fed("kart", { tilt: -0.3 }).axis("steer")).toBe(-0.3);
  });
});

describe("couchInput", () => {
  it("binds each player's phone to their owner", () => {
    const p1: Player = { id: "p1", name: "One", index: 0, color: "#f00" };
    const p2: Player = { id: "p2", name: "Two", index: 1, color: "#00f" };
    const input = couchInput("tilt", [p1, p2], (_p, i) => (i ? "right" : "left"));
    expect(input.actions).toEqual({ tilt: "axis" });
    expect(input.bindings.map((b) => [b.source, b.owner])).toEqual([
      ["phone:p1", "left"],
      ["phone:p2", "right"],
    ]);
    expect(phoneSource("p1")).toBe("phone:p1");
  });
});
