import { describe, expect, it } from "vite-plus/test";
import { createKeys } from "./keys.ts";

function keys() {
  const sent: Array<unknown> = [];
  return { sent, ...createKeys((data) => sent.push(data)) };
}

describe("keys", () => {
  it("turns WASD into a stick, x right and y down", () => {
    const k = keys();
    k.down("KeyW");
    k.up("KeyW");
    k.down("KeyD");
    expect(k.sent).toEqual([
      { stick: { x: 0, y: -1 } },
      { stick: { x: 0, y: 0 } },
      { stick: { x: 1, y: 0 } },
    ]);
  });

  it("keeps a diagonal as long as a straight push", () => {
    const k = keys();
    k.down("KeyS");
    k.down("KeyA");
    expect(k.sent.at(-1)).toEqual({
      stick: { x: expect.closeTo(-Math.SQRT1_2), y: expect.closeTo(Math.SQRT1_2) },
    });
  });

  it("presses B with space and X with x, once while held", () => {
    const k = keys();
    k.down("Space");
    k.down("Space");
    k.down("KeyX");
    k.up("Space");
    expect(k.sent).toEqual([
      { button: "b", down: true },
      { button: "x", down: true },
      { button: "b", down: false },
    ]);
  });

  it("says whether a key is one of its own", () => {
    const k = keys();
    expect(k.down("Space")).toBe(true);
    expect(k.down("KeyQ")).toBe(false);
    expect(k.sent).toHaveLength(1);
  });

  it("lets go of everything at once", () => {
    const k = keys();
    k.down("KeyW");
    k.down("Space");
    k.releaseAll();
    expect(k.sent.slice(2)).toEqual([{ stick: { x: 0, y: 0 } }, { button: "b", down: false }]);
  });
});
