import { expect, it } from "vite-plus/test";
import { TIMES, WEATHERS, pickConditions } from "./conditions.ts";

it("picks any time with any weather", () => {
  const picked = new Set<string>();
  for (let t = 0; t < TIMES.length; t++) {
    for (let w = 0; w < WEATHERS.length; w++) {
      const values = [(t + 0.5) / TIMES.length, (w + 0.5) / WEATHERS.length];
      const { time, weather } = pickConditions(() => values.shift()!);
      picked.add(`${time} ${weather}`);
    }
  }
  expect(picked.size).toBe(TIMES.length * WEATHERS.length);
});
