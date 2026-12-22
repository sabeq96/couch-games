import { expect, it } from "vite-plus/test";
import { createPads } from "./pad.ts";

it("walks where the D-pad points, diagonally with two directions held, and stops on release", () => {
  const read = createPads();
  expect(read("a", { dpad: "up", down: true })).toEqual({ stick: { x: 0, y: -1 } });
  expect(read("a", { dpad: "right", down: true })).toEqual({ stick: { x: 1, y: -1 } });
  expect(read("a", { dpad: "up", down: false })).toEqual({ stick: { x: 1, y: 0 } });
  expect(read("a", { dpad: "right", down: false })).toEqual({ stick: { x: 0, y: 0 } });
});

it("keeps players apart", () => {
  const read = createPads();
  read("a", { dpad: "up", down: true });
  expect(read("b", { dpad: "left", down: true })).toEqual({ stick: { x: -1, y: 0 } });
});

it("dashes with A only", () => {
  const read = createPads();
  expect(read("a", { button: "a", down: true })).toEqual({ button: "dash", down: true });
  expect(read("a", { button: "a", down: false })).toEqual({ button: "dash", down: false });
  expect(read("a", { button: "b", down: true })).toBeNull();
});

it.each([null, 5, "up", {}, { dpad: "up" }, { dpad: "diag", down: true }, { down: true }])(
  "ignores %j",
  (data) => {
    expect(createPads()("a", data)).toBeNull();
  },
);
