import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { MODELS, roundScale, shore, toGeometry } from "./models.ts";
import { ISLANDS } from "./world.ts";

const folder = new URL("./models/", import.meta.url);

it("lists every model with every part it has", () => {
  expect(Object.keys(MODELS).sort()).toEqual(readdirSync(folder).sort());
  for (const [asset, colors] of Object.entries(MODELS)) {
    const files = readdirSync(new URL(`${asset}/`, folder)).filter((f) => f.endsWith(".stl"));
    expect(files.map((f) => f.replace(".stl", "")).sort()).toEqual(Object.keys(colors).sort());
  }
});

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
