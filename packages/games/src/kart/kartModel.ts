import { BufferAttribute, Color } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MODELS } from "./models.ts";
import type { Model } from "./models.ts";

/**
 * The kart in kart space: forward +x, up +y, right +z, wheels on y = 0. Built from the models
 * `models/kart/` and `models/kart_wheel/`: one geometry per material, the wheels apart so they spin.
 */
export interface KartModel {
  /** Body panels, driver suit and helmet: drawn in the player colour. */
  paint: BufferGeometry;
  /** Dark trim, seat, chrome, gloves and visor: vertex coloured. */
  trim: BufferGeometry;
  /** Headlights. */
  lamps: BufferGeometry;
  /** Red lights at the back. */
  tails: BufferGeometry;
  /** Tyre and hub cap, axle along z, centred: vertex coloured. */
  frontWheel: BufferGeometry;
  rearWheel: BufferGeometry;
  /** Wheel centres, front pair first. */
  wheels: Array<{ x: number; y: number; z: number; front: boolean }>;
}

const FRONT = { x: 0.8, r: 0.3, width: 0.28, z: 0.72 };
const REAR = { x: -0.78, r: 0.36, width: 0.38, z: 0.76 };
/** The size the wheel is modelled at. */
const WHEEL = REAR;

/** The named parts of a model as one new geometry, each in its colour, its front toward +x. */
function joined(model: Model, names: Array<string>): BufferGeometry {
  const parts = names.map((name) => {
    const { geometry, color } = MODELS.get(model).get(name)!;
    const g = geometry.clone().rotateY(Math.PI / 2);
    const { r, g: green, b } = new Color(color);
    const rgb = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < rgb.length; i += 3) {
      rgb.set([r, green, b], i);
    }
    return g.setAttribute("color", new BufferAttribute(rgb, 3));
  });
  const out = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return out;
}

const wheel = (r: number, width: number): BufferGeometry =>
  joined("kart_wheel", ["tyre", "hub"]).scale(r / WHEEL.r, r / WHEEL.r, width / WHEEL.width);

export function buildKartModel(): KartModel {
  return {
    paint: joined("kart", ["paint"]),
    trim: joined("kart", ["trim", "chrome", "glove", "visor", "stripe"]),
    lamps: joined("kart", ["glow_lamps"]),
    tails: joined("kart", ["glow_tails"]),
    frontWheel: wheel(FRONT.r, FRONT.width),
    rearWheel: wheel(REAR.r, REAR.width),
    wheels: [
      { x: FRONT.x, y: FRONT.r, z: FRONT.z, front: true },
      { x: FRONT.x, y: FRONT.r, z: -FRONT.z, front: true },
      { x: REAR.x, y: REAR.r, z: REAR.z, front: false },
      { x: REAR.x, y: REAR.r, z: -REAR.z, front: false },
    ],
  };
}
