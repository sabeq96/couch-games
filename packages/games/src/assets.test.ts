import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vite-plus/test";

const folder = new URL("./assets/", import.meta.url);

it.each(readdirSync(folder))("%s has a colour for every part and no other", (asset) => {
  const at = new URL(`${asset}/`, folder);
  const colors: Record<string, string> = JSON.parse(
    readFileSync(new URL("colors.json", at), "utf8"),
  );
  const parts = readdirSync(at).filter((f) => f.endsWith(".stl"));
  expect(parts.map((f) => f.replace(".stl", "")).sort()).toEqual(Object.keys(colors).sort());
});
