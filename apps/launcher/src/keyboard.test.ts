import { expect, test } from "vite-plus/test";
import { keyboardToDpad } from "./keyboard.ts";

test("maps arrows, Enter and Escape", () => {
  expect(keyboardToDpad("ArrowUp")).toEqual({ dpad: "up" });
  expect(keyboardToDpad("ArrowDown")).toEqual({ dpad: "down" });
  expect(keyboardToDpad("ArrowLeft")).toEqual({ dpad: "left" });
  expect(keyboardToDpad("ArrowRight")).toEqual({ dpad: "right" });
  expect(keyboardToDpad("Enter")).toEqual({ button: "a" });
  expect(keyboardToDpad("Escape")).toEqual({ button: "b" });
});

test("ignores other keys", () => {
  expect(keyboardToDpad("x")).toBeNull();
});
