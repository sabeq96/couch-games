import { BufferAttribute, Color } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Parts } from "../stl.ts";

/**
 * A loaded model as one new geometry, its colours on the corners, so it is one draw call. `colors`
 * names another colour for a part; null leaves the part out.
 */
export function mergeModel(
  parts: Parts,
  colors: Record<string, string | null> = {},
): BufferGeometry {
  const painted: Array<BufferGeometry> = [];
  for (const [name, part] of parts) {
    const color = name in colors ? colors[name] : part.color;
    if (color === null) {
      continue;
    }
    const geometry = part.geometry.clone();
    const { r, g, b } = new Color(color);
    const { count } = geometry.getAttribute("position");
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      rgb.set([r, g, b], i * 3);
    }
    geometry.setAttribute("color", new BufferAttribute(rgb, 3));
    painted.push(geometry);
  }
  const whole = mergeGeometries(painted);
  for (const g of painted) {
    g.dispose();
  }
  return whole;
}
