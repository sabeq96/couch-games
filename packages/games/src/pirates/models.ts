import { Box3, BufferAttribute, Color, Vector3 } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { shadeCorners } from "../corners.ts";
import { partUrl, toGeometry as readPart } from "../stl.ts";
import bathTap from "../assets/bath_tap/colors.json";
import bigChest from "../assets/big_chest/colors.json";
import cat from "../assets/cat/colors.json";
import mediumChest from "../assets/medium_chest/colors.json";
import rubberDuck from "../assets/rubber_duck/colors.json";
import ship from "../assets/ship/colors.json";
import smallChest from "../assets/small_chest/colors.json";
import soapIsland from "../assets/soap_island/colors.json";
import spongeIsland from "../assets/sponge_island/colors.json";

/** Every model: its parts, each an STL file of that name, with their colours. */
export const MODELS = {
  bath_tap: bathTap,
  big_chest: bigChest,
  cat,
  medium_chest: mediumChest,
  rubber_duck: rubberDuck,
  ship,
  small_chest: smallChest,
  soap_island: soapIsland,
  sponge_island: spongeIsland,
};
export type Asset = keyof typeof MODELS;
export type Parts = Map<string, BufferGeometry>;

/** Reads a part, all in `color`. */
export function toGeometry(data: ArrayBuffer, color: string): BufferGeometry {
  const geometry = readPart(data);
  paint(geometry, color);
  return geometry;
}

/** Gives every corner of `geometry` one colour. */
export function paint(geometry: BufferGeometry, color: string): void {
  const { r, g, b } = new Color(color);
  const { count } = geometry.getAttribute("position");
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors.set([r, g, b], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
}

const loaded = new Map<Asset, Promise<Parts>>();

/** The parts of a model by name. Each file is loaded once; do not change or dispose what you get. */
export function loadModel(asset: Asset): Promise<Parts> {
  let parts = loaded.get(asset);
  if (!parts) {
    parts = Promise.all(
      Object.entries(MODELS[asset]).map(async ([part, color]) => {
        const data = await (await fetch(partUrl(asset, part))).arrayBuffer();
        return [part, toGeometry(data, color)] as const;
      }),
    ).then((all) => {
      shadeCorners(all.map(([, geometry]) => geometry));
      return new Map(all);
    });
    loaded.set(asset, parts);
    parts.catch(() => loaded.delete(asset)); // the next match tries again
  }
  return parts;
}

/** The named parts as one new geometry, all of them without `names`. */
export function join(parts: Parts, names: Iterable<string> = parts.keys()): BufferGeometry {
  return mergeGeometries([...names].map((name) => parts.get(name)!));
}

/** Where `geometry` crosses the water. */
export function shore(geometry: BufferGeometry): Array<Vector3> {
  const at = geometry.getAttribute("position");
  const cut: Array<Vector3> = [];
  const [a, b] = [new Vector3(), new Vector3()];
  for (let i = 0; i < at.count; i++) {
    a.fromBufferAttribute(at, i);
    b.fromBufferAttribute(at, i % 3 === 2 ? i - 2 : i + 1);
    if (a.y < 0 !== b.y < 0) {
      cut.push(a.clone().lerp(b, a.y / (a.y - b.y)));
    }
  }
  return cut;
}

/** The scale in x and z that makes the shore of `geometry` a circle of 1 m. */
export function roundScale(geometry: BufferGeometry) {
  const cut = shore(geometry);
  const half = new Box3().setFromPoints(cut).getSize(new Vector3()).multiplyScalar(0.5);
  // A squarish shore is taken at its mean, between its sides and its corners.
  const far = cut.reduce((sum, p) => sum + Math.hypot(p.x / half.x, p.z / half.z), 0) / cut.length;
  return { x: 1 / (half.x * far), z: 1 / (half.z * far) };
}
