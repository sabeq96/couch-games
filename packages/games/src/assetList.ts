/// <reference types="vite-plus/client" />
import { Box3, Vector3 } from "three";
import type { BufferGeometry } from "three";
import { shadeCorners } from "./corners.ts";
import { MODELS as flipside } from "./flipside/models.ts";
import { MODELS as kart } from "./kart/models.ts";
import { MODELS as pirates } from "./pirates/models.ts";
import { SCALE, partUrl, toGeometry } from "./stl.ts";
import type { Read } from "./stl.ts";
import { MODELS as sumo } from "./sumo/models.ts";
import { MODELS as volley } from "./volley/models.ts";

const files = import.meta.glob<Record<string, string>>("./assets/*/colors.json", {
  eager: true,
  import: "default",
});

const GAMES = [
  { id: "kart", name: "Kart", uses: Object.keys(kart.colors) },
  { id: "sumo", name: "Sumo", uses: Object.keys(sumo.colors) },
  { id: "pirates", name: "Cork Pirates", uses: Object.keys(pirates) },
  { id: "volley", name: "Beach Volley", uses: Object.keys(volley.colors) },
  { id: "flipside", name: "Flipside", uses: Object.keys(flipside.colors) },
];

/** The games an asset can be used by. */
export const ASSET_USERS = GAMES.map(({ id, name }) => ({ id, name }));

export interface AssetEntry {
  name: string;
  /** Its parts and their colours. */
  colors: Record<string, string>;
  /** Ids of the games that list it. */
  usedBy: Array<string>;
}

/** Every asset in `assets/`, by name. */
export const ASSETS: Array<AssetEntry> = Object.entries(files)
  .map(([path, colors]) => {
    const name = path.split("/").at(-2)!;
    const usedBy = GAMES.flatMap((g) => (g.uses.includes(name) ? [g.id] : []));
    return { name, colors, usedBy };
  })
  .sort((a, b) => (a.name < b.name ? -1 : 1));

export interface AssetPart {
  name: string;
  color: string;
  geometry: BufferGeometry;
}

export interface LoadedAsset {
  parts: Array<AssetPart>;
  /** In mm, as in the files: x wide, y deep, z high. */
  size: { x: number; y: number; z: number };
  triangles: number;
}

const download: Read = async (url) => (await fetch(url)).arrayBuffer();

/** Reads an asset as the games do. Dispose the geometries when done with them. */
export async function loadAsset(name: string, read: Read = download): Promise<LoadedAsset> {
  const { colors } = ASSETS.find((a) => a.name === name)!;
  const parts = await Promise.all(
    Object.entries(colors).map(async ([part, color]) => ({
      name: part,
      color,
      geometry: toGeometry(await read(partUrl(name, part))),
    })),
  );
  shadeCorners(parts.map((p) => p.geometry));
  const box = new Box3();
  let triangles = 0;
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
    triangles += geometry.getAttribute("position").count / 3;
  }
  const size = box.getSize(new Vector3()).divideScalar(SCALE);
  return { parts, size: { x: size.x, y: size.z, z: size.y }, triangles };
}
