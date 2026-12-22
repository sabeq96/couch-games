import { Color, DoubleSide, ShaderMaterial } from "three";
import type { MeshStandardMaterial, MeshStandardMaterialParameters } from "three";
import { toyMaterial } from "../look.ts";
import type { Conditions, Setting } from "./conditions.ts";
import { PIT_DEPTH } from "./pose.ts";
import type { Air, Chunks } from "./shader.ts";
import { NOISE, shade } from "./shader.ts";

/** The soft wide stripes of a mown playmat: how much lighter the ground is at p. */
export const MOWN = /* glsl */ `
  float sMown(vec2 p) {
    return 0.95 + 0.11 * smoothstep(-0.3, 0.3, sin(dot(p, vec2(0.36, 0.17))));
  }
`;

/** What the surfaces draw with, on top of the shared noise. */
const DRAW = /* glsl */ `
  varying vec2 vLane;
  varying vec2 vSpot;
  /** 1 while a pattern at p is bigger than a pixel, 0 once it would only flicker. */
  float sKeep(vec2 p) {
    vec2 w = fwidth(p);
    return 1.0 - smoothstep(0.35, 1.0, max(w.x, w.y));
  }
  /** Soft-edged 1 where d < 0. */
  float sInside(float d) {
    float w = max(fwidth(d), 1e-4);
    return 1.0 - smoothstep(-w, w, d);
  }
`;

/** Road: vLane is (m right of the centre line, m along the lap). */
const ROAD: Chunks = {
  head: /* glsl */ `
    float puddle = 0.0;
    float drift = 0.0;
    /** Slope of the rings that raindrops make in puddles. */
    vec2 sRipples(vec2 p) {
      vec2 sum = vec2(0.0);
      for (int k = 0; k < 2; k++) {
        vec2 q = p * 1.6 + float(k) * 5.37;
        vec2 cell = floor(q);
        float seed = sHash(cell + float(k) * 31.0);
        float t = fract(surfaceTime * 1.3 + seed);
        vec2 d = fract(q) - 0.5;
        float r = length(d);
        float ring = sin((r - t * 0.5) * 45.0) * smoothstep(0.09, 0.0, abs(r - t * 0.5));
        sum += d / max(r, 0.01) * ring * (1.0 - t);
      }
      return sum;
    }
  `,
  color: /* glsl */ `
    float lat = abs(vLane.x);
    float asphalt = sInside(lat - 7.0);
    // The one pattern: the pieces the toy track is clipped together from, in two soft tones.
    diffuseColor.rgb *= 1.0 + 0.1 * smoothstep(-0.15, 0.15, sin(vLane.y * 0.3927)) * asphalt;

    // Cream paint: a line along both edges and dashes down the middle.
    float dash = sInside(abs(fract(vLane.y / 9.0) - 0.5) - 0.2);
    float paint = max(sInside(abs(lat - 6.45) - 0.18), sInside(lat - 0.14) * dash);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.78, 0.58) * PAINT_TONE, paint);

    #ifdef DRIFT
      drift = smoothstep(0.45, 0.6, (lat - 3.2) / 6.0 + 0.5 * (sNoise(vSpot * 0.25) - 0.5));
      drift *= DRIFT;
      diffuseColor.rgb = mix(diffuseColor.rgb, driftColor, drift);
    #endif
    #ifdef RAIN
      puddle = smoothstep(0.55, 0.59, sNoise(vSpot * vec2(0.17, 0.13) + 9.0)) * asphalt;
      diffuseColor.rgb = mix(diffuseColor.rgb, skyColor * 0.55, 0.6 * puddle);
    #endif
  `,
  roughness: /* glsl */ `
    roughnessFactor = mix(roughnessFactor, 0.95, drift);
    #ifdef RAIN
      roughnessFactor = mix(roughnessFactor, 0.2, puddle);
    #endif
  `,
  normal: /* glsl */ `
    #ifdef RAIN
      vec2 bump = 0.3 * sRipples(vSpot) * sKeep(vSpot * 7.0) * puddle;
      normal = normalize(normal + mat3(viewMatrix) * vec3(bump.x, 0.0, bump.y));
    #endif
  `,
  light: /* glsl */ `
    #ifdef RAIN
      // The sky mirrored in the water, strongest at a glancing angle.
      float glance = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      outgoingLight = mix(outgoingLight, skyColor, glance * (0.1 + 0.5 * puddle));
    #endif
  `,
};

/** Ground: vLane.x is the distance from the centre line (m). */
const GROUND: Chunks = {
  head: /* glsl */ `
    float paved = 0.0;
    ${MOWN}
  `,
  color: /* glsl */ `
    // One soft, wide pattern a setting: mown stripes, dunes or drifts.
    #if defined(SAND) || defined(SNOW)
      float wave = sin(dot(vSpot, vec2(0.42, 0.28)) + 1.8 * sin(vSpot.x * 0.09 - vSpot.y * 0.05));
      float band = smoothstep(-0.5, 0.5, wave);
      #ifdef SNOW
        diffuseColor.rgb *= mix(vec3(0.9, 0.95, 1.0), vec3(1.03), band);
      #else
        diffuseColor.rgb *= 0.95 + 0.09 * band;
      #endif
    #else
      diffuseColor.rgb *= sMown(vSpot);
    #endif
    #ifdef PAVED
      // Pavement along the road: wide slabs with soft joints.
      vec2 slab = vSpot / 3.0;
      slab.x += 0.5 * mod(floor(slab.y), 2.0);
      vec2 edge = 0.5 - abs(fract(slab) - 0.5);
      float joint = sInside(min(edge.x, edge.y) - 0.03) * sKeep(slab * 4.0);
      paved = sInside(vLane.x - 14.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.52, 0.42) * (1.0 - 0.18 * joint), paved);
    #endif
    #ifdef RAIN
      diffuseColor.rgb *= 0.88;
    #endif
  `,
  roughness: /* glsl */ `
    #ifdef RAIN
      roughnessFactor = mix(0.65, 0.4, paved);
    #endif
  `,
};

/** Ramp deck: vLane is (m right of the centre line, m up the ramp). */
const RAMP_DECK: Chunks = {
  head: "float arrow = 0.0;",
  color: /* glsl */ `
    float lat = abs(vLane.x);
    // Painted planks.
    float plank = 0.5 - abs(fract(vLane.y / 1.6) - 0.5);
    diffuseColor.rgb *= 1.0 - 0.22 * sInside(plank - 0.04) * sKeep(vLane * 2.0);
    // Brick and cream blocks down both edges and across the lip.
    float border = max(1.0 - sInside(lat - 8.5), 1.0 - sInside(vLane.y - 15.2));
    float stripe = sInside(abs(fract((vLane.x + vLane.y) / 2.4) - 0.5) - 0.25);
    vec3 warning = mix(vec3(0.39, 0.056, 0.028), vec3(1.0, 0.9, 0.67), stripe);
    diffuseColor.rgb = mix(diffuseColor.rgb, warning, border);
    // Gold arrows running up to the lip.
    float run = fract((vLane.y + lat * 0.75) / 4.0 - surfaceTime * 1.1);
    arrow = sInside(abs(run - 0.5) - 0.17) * sInside(lat - 6.4) * (1.0 - border);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.89, 0.54, 0.03), arrow);
  `,
  light: "outgoingLight += vec3(0.3, 0.17, 0.01) * arrow;",
};

/** Ramp sides: vLane is (m along the side, m below the deck). */
const RAMP_PANEL: Chunks = {
  color: /* glsl */ `
    // Upright boards under a band like the deck's edge.
    float board = 0.5 - abs(fract(vLane.x / 1.6) - 0.5);
    diffuseColor.rgb *= 1.0 - 0.25 * sInside(board - 0.04) * sKeep(vLane * 2.0);
    float stripe = sInside(abs(fract((vLane.x + vLane.y) / 1.8) - 0.5) - 0.25);
    vec3 warning = mix(vec3(0.39, 0.056, 0.028), vec3(1.0, 0.9, 0.67), stripe);
    diffuseColor.rgb = mix(diffuseColor.rgb, warning, sInside(vLane.y - 0.6));
  `,
};

/** Cliffs: vLane is (m along the wall, m below its top). */
const CLIFF: Chunks = {
  head: /* glsl */ `
    uniform vec3 glow;
    uniform float floorDepth;
  `,
  color: /* glsl */ `
    // Wide wavy layers of rock, darker further down.
    float layer = sin(vLane.y * 1.7 + 1.3 * sNoise(vLane * vec2(0.14, 0.1)));
    diffuseColor.rgb *= 0.92 + 0.2 * smoothstep(-0.3, 0.3, layer);
    diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(0.0, floorDepth, vLane.y));
  `,
  light: "outgoingLight += glow * exp((vLane.y - floorDepth) * 0.3);",
};

const FLOOR_VERTEX = /* glsl */ `
  varying vec2 vSpot;
  void main() {
    vSpot = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  varying vec2 vSpot;
  ${NOISE}
  uniform vec3 deep;
  uniform vec3 bright;
  uniform float cover;
  void main() {
    vec2 p = vSpot * 0.35;
    vec2 warp = vec2(sNoise(p + surfaceTime * 0.12), sNoise(p + 31.0 - surfaceTime * 0.1));
    float vein = abs(sNoise(p + 1.6 * warp) - 0.5) * 2.0;
    vec3 col = mix(bright, deep, smoothstep(0.0, cover, vein));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** What runs along the bottom of the gorge; lava lights the cliffs by itself. */
const FLOOR: Record<Setting, { deep: string; bright: string; cover: number; glow: number }> = {
  meadow: { deep: "#58bccb", bright: "#e4faf6", cover: 0.3, glow: 0.04 },
  desert: { deep: "#c8481c", bright: "#ffb03a", cover: 0.3, glow: 0.3 },
  snow: { deep: "#5aaace", bright: "#eef9fb", cover: 0.3, glow: 0.08 },
  city: { deep: "#4a9cb4", bright: "#c4ecea", cover: 0.3, glow: 0.04 },
};

/** Shader switches and constants by name. */
type Defines = Record<string, string>;

const VERTEX = {
  vertexHead: "attribute vec2 lane;\nvarying vec2 vLane;\nvarying vec2 vSpot;",
  vertex: "vLane = lane;\nvSpot = position.xz;",
};

/** A lit material whose colour, roughness, relief and reflections are drawn by `chunks`. */
function surface(
  chunks: Chunks,
  params: MeshStandardMaterialParameters,
  defines: Defines,
  air: Air,
  uniforms: Record<string, { value: unknown }>,
): MeshStandardMaterial {
  const material = toyMaterial({ vertexColors: true, ...params });
  // The defines are part of three's program key, so each look compiles its own shader.
  Object.assign(material.defines!, defines);
  const head = `uniform vec3 driftColor;\n${DRAW}\n${chunks.head ?? ""}`;
  return shade(material, air, chunks.color!, { ...chunks, ...VERTEX, head }, uniforms);
}

export interface Surfaces {
  /** For meshes with a `lane` attribute: (m right of the centre line, m along the lap). */
  road(params: MeshStandardMaterialParameters): MeshStandardMaterial;
  /** For meshes with a `lane` attribute: (distance from the centre line, 0). */
  ground(params: MeshStandardMaterialParameters): MeshStandardMaterial;
  ramp(): MeshStandardMaterial;
  panel(): MeshStandardMaterial;
  cliff(): MeshStandardMaterial;
  /** Floor of the gorge: lava or water. */
  floor(): ShaderMaterial;
}

/** The kind of ground of each setting; grass where nothing else is named. */
const KIND: Record<Setting, Defines> = {
  meadow: {},
  desert: { SAND: "" },
  snow: { SNOW: "" },
  city: { PAVED: "" },
};

/** The road and ground materials of one race. */
export function createSurfaces({ setting, time, weather }: Conditions, air: Air): Surfaces {
  const shared: Defines = weather === "wet" && setting !== "snow" ? { RAIN: "" } : {};
  const road = { ...shared, PAINT_TONE: setting === "desert" ? "0.85" : "1.0" } satisfies Defines;
  const drifts: Partial<Record<Setting, [strength: string, color: string]>> = {
    snow: ["1.0", "#dde9f6"],
    desert: ["1.0", "#e3b47a"],
  };
  const drift = drifts[setting];
  const ground = { ...shared, ...KIND[setting] } satisfies Defines;
  const bright = new Color(FLOOR[setting].bright);
  // Water goes dark at night; lava does not.
  const dim = time === "night" && setting !== "desert" ? 0.6 : 1;
  const uniforms = { driftColor: { value: new Color(drift?.[1] ?? "#ffffff") } };
  return {
    road: (params) =>
      surface(ROAD, params, drift ? { ...road, DRIFT: drift[0] } : road, air, uniforms),
    ground: (params) => surface(GROUND, params, ground, air, uniforms),
    ramp: () => surface(RAMP_DECK, { side: DoubleSide }, shared, air, uniforms),
    panel: () => surface(RAMP_PANEL, { side: DoubleSide }, shared, air, uniforms),
    cliff: () =>
      surface(CLIFF, { side: DoubleSide, roughness: 0.85 }, shared, air, {
        ...uniforms,
        floorDepth: { value: PIT_DEPTH },
        glow: { value: bright.clone().multiplyScalar(FLOOR[setting].glow * dim) },
      }),
    floor: () =>
      new ShaderMaterial({
        vertexShader: FLOOR_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        side: DoubleSide,
        uniforms: {
          ...air,
          deep: { value: new Color(FLOOR[setting].deep).multiplyScalar(dim) },
          bright: { value: bright.clone().multiplyScalar(dim) },
          cover: { value: FLOOR[setting].cover },
        },
      }),
  };
}
