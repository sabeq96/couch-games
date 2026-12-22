import { expect, test } from "vite-plus/test";
import { keyboardToDpad } from "./keyboard.ts";

test("maps arrows, Enter and Escape", () => {
  expect(keyboardToDpad("ArrowUp")).toEqual({ dpad: "up", down: true });
  expect(keyboardToDpad("ArrowDown")).toEqual({ dpad: "down", down: true });
  expect(keyboardToDpad("ArrowLeft")).toEqual({ dpad: "left", down: true });
  expect(keyboardToDpad("ArrowRight")).toEqual({ dpad: "right", down: true });
  expect(keyboardToDpad("Enter")).toEqual({ button: "a", down: true });
  expect(keyboardToDpad("Escape")).toEqual({ button: "b", down: true });
});

test("ignores other keys", () => {
  expect(keyboardToDpad("x")).toBeNull();
});
