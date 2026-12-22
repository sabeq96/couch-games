import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { ASSETS, loadAsset } from "./assetList.ts";

const folder = new URL("./assets/", import.meta.url);
const named = (name: string) => ASSETS.find((a) => a.name === name)!;

it("lists every asset folder, by name", () => {
  expect(ASSETS.map((a) => a.name)).toEqual(readdirSync(folder).sort());
});

it("says which games use an asset", () => {
  expect(named("car").usedBy).toEqual(["kart"]);
  expect(named("frosted_pine").usedBy).toEqual(["sumo"]);
  expect(named("ship").usedBy).toEqual(["pirates"]);
  expect(named("ball").usedBy).toEqual(["pong", "volley"]);
  expect(named("crab").usedBy).toEqual(["volley"]);
});

it("reads an asset's parts, their colours and its size in mm", async () => {
  const { parts, size, triangles } = await loadAsset(
    "ball",
    async (url) => new Uint8Array(readFileSync(url)).buffer,
  );
  expect(parts.map((p) => p.name)).toEqual(Object.keys(named("ball").colors));
  expect(parts[0].color).toBe(Object.values(named("ball").colors)[0]);
  expect(size.x).toBeGreaterThan(1);
  expect(size.y).toBeGreaterThan(1);
  expect(triangles).toBeGreaterThan(10);
});
