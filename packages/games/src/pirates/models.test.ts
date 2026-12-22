import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { roundScale, shore, toGeometry } from "./models.ts";
import { ISLANDS } from "./world.ts";

const folder = new URL("../assets/", import.meta.url);

it.each(Object.values(ISLANDS).flat())(
  "$asset meets the water where ships bounce off it",
  ({ asset, shore: part }) => {
    const file = readFileSync(new URL(`${asset}/${part}.stl`, folder));
    const geometry = toGeometry(new Uint8Array(file).buffer, "#ffffff");
    const { x, z } = roundScale(geometry);
    for (const p of shore(geometry)) {
      const far = Math.hypot(p.x * x, p.z * z);
      expect(far).toBeGreaterThan(0.88);
      expect(far).toBeLessThan(1.12);
    }
  },
);
