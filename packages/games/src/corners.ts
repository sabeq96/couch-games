// Soft shadows in the corners of models: how much of each corner's surroundings the model itself
// covers. Worked out once when a model is loaded, and drawn by every lit material.
import { BufferAttribute, ShaderChunk, Vector3 } from "three";
import type { BufferGeometry } from "three";

const CELLS = 48; // along the longest side of a model
const REACH = 12; // cells; what is farther away casts no corner shadow
const RAYS = 32;
/** What the light in the deepest corner is multiplied by: warm and dark, never grey. */
const DEEP = "vec3(0.38, 0.32, 0.33)";

/** Directions spread evenly over a ball. */
const AROUND = Array.from({ length: RAYS * 2 }, (_, i) => {
  const y = 1 - (2 * i + 1) / (RAYS * 2);
  const angle = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
});

/**
 * Gives the parts of one model, in place, the attribute `corner`: 1 in the open to 2 where nearly
 * everything around is covered. The model stands on a floor at its lowest point.
 */
export function shadeCorners(parts: ReadonlyArray<BufferGeometry>): void {
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const g of parts) {
    g.computeBoundingBox();
    low.min(g.boundingBox!.min);
    high.max(g.boundingBox!.max);
  }
  const cell = Math.max(high.x - low.x, high.y - low.y, high.z - low.z) / CELLS;
  const [w, h, d] = [high.x - low.x, high.y - low.y, high.z - low.z].map(
    (side) => Math.floor(side / cell) + 1,
  );
  const full = new Uint8Array(w * h * d);
  const [a, b, c, p, n] = Array.from({ length: 5 }, () => new Vector3());
  const cellOf = (x: number, y: number, z: number) =>
    x < 0 || z < 0 || y < 0 || x >= w || y >= h || z >= d ? -1 : x + w * (y + h * z);

  // Which cells the surface goes through.
  for (const g of parts) {
    const at = g.getAttribute("position");
    for (let i = 0; i < at.count; i += 3) {
      a.fromBufferAttribute(at, i).sub(low).divideScalar(cell);
      b.fromBufferAttribute(at, i + 1)
        .sub(low)
        .divideScalar(cell)
        .sub(a);
      c.fromBufferAttribute(at, i + 2)
        .sub(low)
        .divideScalar(cell)
        .sub(a);
      const steps = Math.ceil(Math.max(b.length(), c.length(), 1) * 1.5);
      for (let u = 0; u <= steps; u++) {
        for (let v = 0; v <= steps - u; v++) {
          p.copy(a)
            .addScaledVector(b, u / steps)
            .addScaledVector(c, v / steps);
          const k = cellOf(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
          if (k >= 0) {
            full[k] = 1;
          }
        }
      }
    }
  }

  const known = new Map<string, number>();
  for (const g of parts) {
    const at = g.getAttribute("position");
    const normal = g.getAttribute("normal");
    const corner = new Float32Array(at.count);
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).sub(low).divideScalar(cell);
      n.fromBufferAttribute(normal, i);
      const key = [p.x, p.y, p.z, n.x * 8, n.y * 8, n.z * 8].map((v) => Math.round(v * 4)).join();
      let covered = known.get(key);
      if (covered === undefined) {
        // Out of its own surface first.
        p.addScaledVector(n, 1.8);
        let [sum, all] = [0, 0];
        for (const way of AROUND) {
          const facing = way.dot(n);
          if (facing < 0.1) {
            continue;
          }
          all += facing;
          for (let s = 1; s <= REACH; s++) {
            const y = Math.floor(p.y + way.y * s);
            const k = cellOf(Math.floor(p.x + way.x * s), y, Math.floor(p.z + way.z * s));
            if (y < 0 || (k >= 0 && full[k] === 1)) {
              sum += facing * (1 - (s - 1) / REACH);
              break;
            }
          }
        }
        covered = sum / all;
        known.set(key, covered);
      }
      corner[i] = 1 + covered;
    }
    g.setAttribute("corner", new BufferAttribute(corner, 1));
  }
}

// Every lit material of three.js draws them. A model also gets a clear tone for each way its faces
// look: bright on top, dark below. Under 1, `corner` is how much of that shows and nothing is in a
// corner; a geometry without the attribute reads 0, and is left as it is.
ShaderChunk.shadowmap_pars_vertex += /* glsl */ `
  attribute float corner;
  varying float vCorner;
`;
ShaderChunk.shadowmap_vertex += /* glsl */ `
  vCorner = corner;
`;
ShaderChunk.lights_pars_begin += /* glsl */ `
  varying float vCorner;
`;
ShaderChunk.lights_fragment_end += /* glsl */ `
  vec3 faces = (vec4(normal, 0.0) * viewMatrix).xyz;
  float tone = mix(0.42, 1.12, smoothstep(-0.6, 0.95, faces.y)) * (1.0 + 0.12 * faces.x);
  vec3 cornerShade = tone * mix(vec3(1.0), ${DEEP}, smoothstep(0.04, 0.47, vCorner - 1.0));
  cornerShade = mix(vec3(1.0), cornerShade, min(vCorner, 1.0));
  reflectedLight.directDiffuse *= cornerShade;
  reflectedLight.indirectDiffuse *= cornerShade;
`;
