import { expect, it } from "vite-plus/test";
import { pickSetting } from "./conditions.ts";

it("can pick every setting", () => {
  const picked = [0, 0.34, 0.99].map((n) => pickSetting(() => n));
  expect(picked).toEqual(["sunset", "lanterns", "snow"]);
});
