import { Box3, BufferAttribute, Color, Vector3 } from "three";
import type { BufferGeometry } from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import bathTap from "./models/bath_tap/colors.json";
import bigChest from "./models/big_chest/colors.json";
import iceFloe from "./models/ice_floe/colors.json";
import mediumChest from "./models/medium_chest/colors.json";
import narwhal from "./models/narwhal/colors.json";
import palmIsland from "./models/palm_island/colors.json";
import rockIsland from "./models/rock_island/colors.json";
import ship from "./models/ship/colors.json";
import smallChest from "./models/small_chest/colors.json";
import soapIsland from "./models/soap_island/colors.json";
import spongeIsland from "./models/sponge_island/colors.json";
import whale from "./models/whale/colors.json";
import windupWhale from "./models/windup_whale/colors.json";

/** Every model: its parts, each an STL file of that name, with their colours. */
export const MODELS = {
  bath_tap: bathTap,
  big_chest: bigChest,
  ice_floe: iceFloe,
  medium_chest: mediumChest,
  narwhal,
  palm_island: palmIsland,
  rock_island: rockIsland,
  ship,
  small_chest: smallChest,
  soap_island: soapIsland,
  sponge_island: spongeIsland,
  whale,
  windup_whale: windupWhale,
};
export type Asset = keyof typeof MODELS;
export type Parts = Map<string, BufferGeometry>;

/** m per mm of a model: a ship is about 3.3 m long. */
export const SCALE = 0.01;
const CREASE = 0.7; // rad; softer edges than this are drawn round

/** Reads a part: in metres, up is y, and its front (-y in the file) faces the camera, +z. */
export function toGeometry(data: ArrayBuffer, color: string): BufferGeometry {
  const flat = new STLLoader().parse(data);
  const geometry = toCreasedNormals(flat, CREASE);
  geometry.rotateX(-Math.PI / 2).scale(SCALE, SCALE, SCALE);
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
        const url = new URL(`./models/${asset}/${part}.stl`, import.meta.url);
        const data = await (await fetch(url)).arrayBuffer();
        return [part, toGeometry(data, color)] as const;
      }),
    ).then((all) => new Map(all));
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
