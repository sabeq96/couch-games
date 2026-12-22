import { expect, it } from "vite-plus/test";
import { directionsAt } from "./dpad.ts";

it.each([
  [0, -0.7, ["up"]],
  [0.7, -0.7, ["up", "right"]],
  [0.7, 0, ["right"]],
  [0.7, 0.7, ["right", "down"]],
  [0, 0.7, ["down"]],
  [-0.7, 0.7, ["down", "left"]],
  [-0.7, 0, ["left"]],
  [-0.7, -0.7, ["left", "up"]],
  // The thumb slid off the pad, and it rests on the middle.
  [-3, 0.2, ["left"]],
  [0.1, -0.1, []],
])("reads a thumb at %d, %d", (x, y, directions) => {
  expect(directionsAt(x, y)).toEqual(directions);
});
