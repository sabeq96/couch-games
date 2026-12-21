import {
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  MeshStandardMaterial,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
} from "three";
import type { MeshStandardMaterialParameters } from "three";
import type { Conditions, Setting } from "./conditions.ts";
import { PIT_DEPTH } from "./pose.ts";

/** GLSL added to three's standard shader at each stage. */
interface Chunks {
  /** Declarations before main(). */
  head: string;
  /** Changes `diffuseColor`. */
  color: string;
  /** Changes `roughnessFactor`. */
  roughness: string;
  /** Changes `normal` (view space). */
  normal: string;
  /** Changes `outgoingLight`. */
  light: string;
}

/** Seconds since the race began, shared by every surface that moves. */
export interface Clock {
  value: number;
}

const NOISE_SIZE = 256;

/** Random greys the shaders blend into noise: one lookup instead of hashing every pixel. */
function noiseTexture(): DataTexture {
  const greys = Uint8Array.from({ length: NOISE_SIZE ** 2 }, () => Math.random() * 256);
  const map = new DataTexture(greys, NOISE_SIZE, NOISE_SIZE, RedFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

const NOISE = /* glsl */ `
  varying vec2 vLane;
  varying vec2 vSpot;
  uniform sampler2D noiseMap;
  uniform float surfaceTime;
  uniform vec3 skyColor;

  float sHash(vec2 p) {
    uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673U, 3812015801U);
    return float((q.x ^ q.y) * 1597334673U) / 4294967295.0;
  }
  /** Smooth noise from the lookup texture; repeats after ${NOISE_SIZE} cells. */
  float sNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(noiseMap, (i + f + 0.5) / ${NOISE_SIZE}.0, 0.0).r;
  }
  float sFbm(vec2 p) {
    return 0.55 * sNoise(p) + 0.3 * sNoise(p * 2.1 + 7.0) + 0.15 * sNoise(p * 4.3 + 19.0);
  }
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
  /** Slow patches of cloud shade drifting over the land. */
  float sClouds() {
    return 1.0 - CLOUD_SHADE * smoothstep(0.4, 0.75, sNoise(vSpot * 0.018 + surfaceTime * 0.025));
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
    float tone = sFbm(vSpot * 0.16);
    float grain = (sNoise(vSpot * 16.0) - 0.5) * sKeep(vSpot * 16.0);
    diffuseColor.rgb *= 1.0 + 0.45 * (tone - 0.5) + 0.55 * grain;

    // Rubber laid down by the wheels, in bands that wander and break up along the lap.
    float wander = (sNoise(vec2(vLane.y * 0.035, 3.0)) - 0.5) * 2.5;
    float band = min(abs(vLane.x - wander - 1.5), abs(vLane.x - wander + 1.5));
    float rubber = exp(-band * band * 3.0) * smoothstep(0.2, 0.75, sNoise(vec2(vLane.x, vLane.y * 0.07)));
    diffuseColor.rgb *= 1.0 - 0.4 * rubber * asphalt;

    float vein = abs(sNoise(vSpot * 0.6 + 0.5 * sNoise(vSpot * 3.0)) - 0.5);
    float broken = smoothstep(0.62, 0.72, sNoise(vSpot * 0.11 + 40.0));
    float crack = (1.0 - smoothstep(0.002, 0.012, vein)) * broken * sKeep(vSpot * 5.0);
    diffuseColor.rgb *= 1.0 - 0.32 * crack * asphalt;

    // Worn paint: a line along both edges and dashes down the middle.
    float dash = sInside(abs(fract(vLane.y / 9.0) - 0.5) - 0.2);
    float paint = max(sInside(abs(lat - 6.45) - 0.11), sInside(lat - 0.09) * dash);
    float worn = smoothstep(0.25, 0.5, sNoise(vSpot * 2.7) + 0.25 * grain);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62) * PAINT_TONE, paint * worn * 0.85);

    #ifdef DRIFT
      drift = smoothstep(0.35, 0.75, (lat - 3.2) / 6.0 + 0.9 * (sFbm(vSpot * 0.45) - 0.5));
      drift *= DRIFT;
      diffuseColor.rgb = mix(diffuseColor.rgb, driftColor * (0.92 + 0.3 * grain), drift);
    #endif
    #ifdef RAIN
      puddle = smoothstep(0.52, 0.6, sFbm(vSpot * vec2(0.17, 0.13) + 9.0)) * asphalt;
      diffuseColor.rgb *= 1.0 - 0.45 * puddle;
    #endif
    diffuseColor.rgb *= sClouds();
  `,
  roughness: /* glsl */ `
    roughnessFactor = mix(roughnessFactor, 0.95, drift);
    #ifdef RAIN
      roughnessFactor = mix(roughnessFactor + 0.15 * tone, 0.07, puddle);
    #endif
  `,
  normal: /* glsl */ `
    vec2 bump = 0.35 * vec2(grain, sNoise(vSpot.yx * 16.0) - 0.5) * sKeep(vSpot * 16.0);
    #ifdef RAIN
      bump = mix(bump * 0.2, 0.35 * sRipples(vSpot) * sKeep(vSpot * 7.0), puddle);
    #endif
    normal = normalize(normal + mat3(viewMatrix) * vec3(bump.x, 0.0, bump.y));
  `,
  light: /* glsl */ `
    #ifdef RAIN
      // The sky mirrored in the water, strongest at a glancing angle.
      float glance = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      outgoingLight = mix(outgoingLight, skyColor, glance * (0.2 + 0.65 * puddle));
    #endif
  `,
};

/** Ground: vLane.x is the distance from the centre line (m). */
const GROUND: Chunks = {
  head: /* glsl */ `
    float paved = 0.0;
    /** Small relief of the ground (m-ish), only used to shade it. */
    float sRelief(vec2 p) {
      #if defined(SAND)
        float dune = sNoise(p * 0.09) * 9.0 + sNoise(p * 0.5) * 1.2;
        return 0.055 * sin(dot(p, vec2(2.3, 1.5)) + dune) + 0.1 * sNoise(p * 0.7);
      #elif defined(SNOW)
        return 0.5 * sFbm(p * vec2(0.5, 0.22)) + 0.05 * sNoise(p * 3.0);
      #else
        return 0.26 * sNoise(p * 1.7);
      #endif
    }
  `,
  color: /* glsl */ `
    float tone = sFbm(vSpot * 0.3);
    float broad = sNoise(vSpot * 0.07 + 11.0);
    #if defined(SAND) || defined(SNOW) || defined(PAVED)
      float grain = (sNoise(vSpot * 12.0) - 0.5) * sKeep(vSpot * 12.0);
    #endif
    #if defined(SAND)
      float crest = sin(dot(vSpot, vec2(2.3, 1.5)) + sNoise(vSpot * 0.09) * 9.0 + sNoise(vSpot * 0.5) * 1.2);
      diffuseColor.rgb *= 1.0 + 0.09 * crest * sKeep(vSpot * 1.2) + 0.3 * (tone - 0.5) + 0.25 * grain;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 0.72, 0.55), smoothstep(0.5, 0.75, broad) * 0.6);
    #elif defined(SNOW)
      diffuseColor.rgb *= mix(vec3(0.84, 0.92, 1.0), vec3(1.0), smoothstep(0.3, 0.65, tone));
      diffuseColor.rgb *= 1.0 + 0.08 * grain;
    #else
      // Grass: clumps, blades stretched across two directions, dry patches and small flowers.
      vec2 b1 = vec2(vSpot.x * 7.0 + vSpot.y * 2.0, vSpot.y * 22.0 - vSpot.x * 6.0);
      vec2 b2 = vec2(vSpot.x * 21.0 - vSpot.y * 7.0, vSpot.y * 6.0 + vSpot.x * 3.0);
      float blades = (sNoise(b1) - 0.5) * sKeep(b1) + (sNoise(b2) - 0.5) * sKeep(b2);
      float clumps = sNoise(vSpot * 1.3) - 0.5;
      diffuseColor.rgb *= 1.0 + 0.6 * (tone - 0.5) + 0.35 * clumps + 0.6 * blades;
      vec3 dry = diffuseColor.rgb * vec3(1.55, 1.15, 0.75);
      diffuseColor.rgb = mix(diffuseColor.rgb, dry, 0.6 * smoothstep(0.52, 0.72, broad));
      vec2 cell = floor(vSpot * 2.5);
      float pick = sHash(cell + 77.0);
      vec2 at = fract(vSpot * 2.5) - 0.3 - 0.4 * vec2(sHash(cell + 5.0), sHash(cell + 9.0));
      float petal = step(0.95, pick) * sInside(length(at) - 0.13) * sKeep(vSpot * 5.0);
      petal *= smoothstep(0.45, 0.6, sNoise(vSpot * 0.12 + 60.0)) * smoothstep(11.0, 12.0, vLane.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, pick > 0.975 ? vec3(0.9) : vec3(0.9, 0.65, 0.08), petal);
    #endif
    #ifdef PAVED
      // Pavement along the road: slabs with joints, each a slightly different grey.
      vec2 slab = vSpot / 1.5;
      slab.x += 0.5 * mod(floor(slab.y), 2.0);
      vec2 edge = 0.5 - abs(fract(slab) - 0.5);
      float joint = sInside(min(edge.x, edge.y) - 0.025) * sKeep(slab * 4.0);
      vec3 stone = vec3(0.34, 0.335, 0.32) * (0.82 + 0.36 * sHash(floor(slab))) * (1.0 + 0.4 * grain);
      paved = sInside(vLane.x - 14.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone * (1.0 - 0.45 * joint), paved);
    #endif
    #ifdef RAIN
      diffuseColor.rgb *= 0.78;
    #endif
    diffuseColor.rgb *= sClouds();
  `,
  roughness: /* glsl */ `
    #ifdef RAIN
      roughnessFactor = mix(0.85, 0.4, paved);
    #endif
  `,
  normal: /* glsl */ `
    const float STEP = 0.12;
    float here = sRelief(vSpot);
    vec2 rise = vec2(sRelief(vSpot + vec2(STEP, 0.0)), sRelief(vSpot + vec2(0.0, STEP))) - here;
    vec2 bump = -rise / STEP * sKeep(vSpot * 2.0) * (1.0 - paved);
    normal = normalize(normal + mat3(viewMatrix) * vec3(bump.x, 0.0, bump.y));
  `,
  light: /* glsl */ `
    #ifdef SNOW
      // Glints that come and go as the view moves.
      vec2 flake = floor(vSpot * 14.0);
      float spark = step(0.985, sHash(flake)) * sKeep(vSpot * 14.0);
      float turn = sHash(flake + 13.0) * 6.28 + dot(vViewPosition, vec3(1.7, 2.3, 1.1));
      outgoingLight += skyColor * spark * pow(max(sin(turn), 0.0), 6.0) * 1.5;
    #endif
  `,
};

/** Ramp deck: vLane is (m right of the centre line, m up the ramp). */
const RAMP_DECK: Chunks = {
  head: "float arrow = 0.0;",
  color: /* glsl */ `
    float lat = abs(vLane.x);
    // Steel plates with joints and rivets, scuffed by tyres.
    vec2 plate = vec2(vLane.x / 3.2 + 0.5, vLane.y / 2.0);
    vec2 inner = (0.5 - abs(fract(plate) - 0.5)) * vec2(3.2, 2.0);
    float joint = sInside(min(inner.x, inner.y) - 0.03);
    float rivet = sInside(length(inner - 0.16) - 0.05) * sKeep(vLane * 5.0);
    float grain = (sNoise(vSpot * 14.0) - 0.5) * sKeep(vSpot * 14.0);
    float scuff = smoothstep(0.45, 0.8, sNoise(vec2(vLane.x * 2.2, vLane.y * 0.25)));
    diffuseColor.rgb *= (0.85 + 0.3 * sHash(floor(plate))) * (1.0 + 0.4 * grain) * (1.0 - 0.45 * scuff);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), joint * 0.8);
    diffuseColor.rgb += 0.18 * rivet;
    // Hazard stripes down both edges and across the lip.
    float border = max(1.0 - sInside(lat - 8.5), 1.0 - sInside(vLane.y - 15.2));
    float stripe = sInside(abs(fract((vLane.x + vLane.y) / 1.6) - 0.5) - 0.25);
    vec3 hazard = mix(vec3(0.02), vec3(0.95, 0.52, 0.02), stripe) * (1.0 - 0.35 * scuff);
    diffuseColor.rgb = mix(diffuseColor.rgb, hazard, border);
    // Light arrows running up to the lip.
    float run = fract((vLane.y + lat * 0.75) / 4.0 - surfaceTime * 1.1);
    arrow = sInside(abs(run - 0.5) - 0.17) * sInside(lat - 6.4) * (1.0 - border);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.3, 0.02), arrow * 0.8);
  `,
  roughness: "roughnessFactor = mix(0.5, 0.85, scuff);",
  normal: /* glsl */ `
    // Raised tread pattern: short bars in alternating directions.
    vec2 tread = vec2(vLane.x + vLane.y, vLane.x - vLane.y) * 2.4;
    float bar = (sin(tread.x * 6.28) * sin(tread.y * 6.28)) * sKeep(tread * 3.0);
    normal = normalize(normal + 0.16 * bar * mat3(viewMatrix) * vec3(1.0, 0.0, 0.6));
  `,
  light: "outgoingLight += vec3(1.0, 0.33, 0.03) * arrow * (0.25 + 0.05 * vLane.y);",
};

/** Ramp sides: vLane is (m along the side, m below the deck). */
const RAMP_PANEL: Chunks = {
  head: "",
  color: /* glsl */ `
    float rib = 0.5 + 0.5 * sin(vLane.x * 12.0);
    float rust = smoothstep(0.5, 0.8, sFbm(vLane * vec2(1.4, 0.6)));
    diffuseColor.rgb *= 0.7 + 0.4 * mix(0.5, rib, sKeep(vLane * 4.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.09, 0.03), rust * 0.7);
    float stripe = sInside(abs(fract((vLane.x + vLane.y) / 1.2) - 0.5) - 0.25);
    vec3 hazard = mix(vec3(0.02), vec3(0.95, 0.52, 0.02), stripe);
    diffuseColor.rgb = mix(diffuseColor.rgb, hazard, sInside(vLane.y - 0.55));
  `,
  roughness: "",
  normal: "",
  light: "",
};

/** Cliffs: vLane is (m along the wall, m below its top). */
const CLIFF: Chunks = {
  head: /* glsl */ `
    uniform vec3 glow;
    uniform float floorDepth;
  `,
  color: /* glsl */ `
    // Uneven layers of rock, split by cracks, darker further down.
    float bend = sFbm(vLane * vec2(0.12, 0.2)) * 3.0;
    float layer = sNoise(vec2(vLane.x * 0.08, vLane.y * 1.5 + bend));
    float chip = sFbm(vLane * vec2(0.9, 1.6));
    float split = smoothstep(0.03, 0.0, abs(sNoise(vLane * vec2(0.7, 0.16)) - 0.5));
    diffuseColor.rgb *= 0.55 + 0.6 * layer + 0.45 * (chip - 0.5);
    diffuseColor.rgb *= 1.0 - 0.5 * split;
    diffuseColor.rgb *= mix(1.0, 0.3, smoothstep(0.0, floorDepth, vLane.y));
  `,
  roughness: "",
  normal: /* glsl */ `
    normal = normalize(normal + mat3(viewMatrix) * vec3(chip - 0.5, 1.4 * (layer - 0.5), 0.5 - chip));
  `,
  light: "outgoingLight += glow * exp((vLane.y - floorDepth) * 0.3) * (0.6 + 0.6 * chip);",
};

const FLOOR_VERTEX = /* glsl */ `
  varying vec2 vSpot;
  void main() {
    vSpot = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  #define CLOUD_SHADE 0.0
  ${NOISE.replace("varying vec2 vLane;", "")}
  uniform vec3 deep;
  uniform vec3 bright;
  uniform float cover;
  void main() {
    vec2 p = vSpot * 0.35;
    vec2 warp = vec2(sFbm(p + surfaceTime * 0.12), sFbm(p + 31.0 - surfaceTime * 0.1));
    float vein = abs(sFbm(p + 1.6 * warp) - 0.5) * 2.0;
    vec3 col = mix(bright, deep, smoothstep(0.0, cover, vein));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** What runs along the bottom of the gorge; lava lights the cliffs by itself. */
const FLOOR: Record<Setting, { deep: string; bright: string; cover: number; glow: number }> = {
  meadow: { deep: "#1c6f96", bright: "#a5e0ee", cover: 0.28, glow: 0.12 },
  desert: { deep: "#5a1206", bright: "#ff7a14", cover: 0.26, glow: 0.6 },
  snow: { deep: "#2f8fc4", bright: "#dff6ff", cover: 0.3, glow: 0.3 },
  city: { deep: "#1a5f7a", bright: "#8fd0d8", cover: 0.25, glow: 0.12 },
};

/** Shader switches and constants by name. */
type Defines = Record<string, string>;

/** A lit material whose colour, roughness, relief and reflections are drawn by `chunks`. */
function surface(
  chunks: Chunks,
  params: MeshStandardMaterialParameters,
  defines: Defines,
  uniforms: Record<string, { value: unknown }>,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, ...params });
  // The defines are part of three's program key, so each look compiles its own shader.
  Object.assign(material.defines!, defines);
  material.customProgramCacheKey = () => chunks.color;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 lane;\nvarying vec2 vLane;\nvarying vec2 vSpot;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLane = lane;\nvSpot = position.xz;",
      );
    const after = (chunk: string, code: string) => {
      shader.fragmentShader = shader.fragmentShader.replace(chunk, `${chunk}\n${code}`);
    };
    after("#include <common>", `uniform vec3 driftColor;\n${NOISE}\n${chunks.head}`);
    after("#include <color_fragment>", chunks.color);
    after("#include <roughnessmap_fragment>", chunks.roughness);
    after("#include <normal_fragment_maps>", chunks.normal);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `${chunks.light}\n#include <opaque_fragment>`,
    );
  };
  return material;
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
  /** Frees what the materials share; dispose the materials themselves separately. */
  dispose(): void;
}

/** The kind of ground of each setting; grass where nothing else is named. */
const KIND: Record<Setting, Defines> = {
  meadow: {},
  desert: { SAND: "" },
  snow: { SNOW: "" },
  city: { PAVED: "" },
};

/** The road and ground materials of one race. */
export function createSurfaces(
  { setting, time, weather }: Conditions,
  sky: Color,
  clock: Clock,
): Surfaces {
  // Only a sunny sky throws cloud shadows.
  const shade = { CLOUD_SHADE: time === "day" && weather === "clear" ? "0.3" : "0.0" };
  const shared = weather === "wet" && setting !== "snow" ? { ...shade, RAIN: "" } : shade;
  const road = { ...shared, PAINT_TONE: setting === "desert" ? "0.85" : "1.0" };
  const drifts: Partial<Record<Setting, [strength: string, color: string]>> = {
    snow: ["0.85", "#e4edf5"],
    desert: ["0.7", "#cf9a5a"],
  };
  const drift = drifts[setting];
  const ground = { ...shared, ...KIND[setting] };
  const bright = new Color(FLOOR[setting].bright);
  // Water goes dark at night; lava does not.
  const dim = time === "night" && setting !== "desert" ? 0.25 : 1;
  const noise = noiseTexture();
  const uniforms = {
    noiseMap: { value: noise },
    surfaceTime: clock,
    skyColor: { value: sky },
    driftColor: { value: new Color(drift?.[1] ?? "#ffffff") },
  };
  return {
    dispose: () => noise.dispose(),
    road: (params) => surface(ROAD, params, drift ? { ...road, DRIFT: drift[0] } : road, uniforms),
    ground: (params) => surface(GROUND, params, ground, uniforms),
    ramp: () => surface(RAMP_DECK, { side: DoubleSide, metalness: 0.2 }, shared, uniforms),
    panel: () => surface(RAMP_PANEL, { side: DoubleSide, roughness: 0.7 }, shared, uniforms),
    cliff: () =>
      surface(CLIFF, { side: DoubleSide, roughness: 1 }, shared, {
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
          ...uniforms,
          deep: { value: new Color(FLOOR[setting].deep).multiplyScalar(dim) },
          bright: { value: bright.clone().multiplyScalar(dim) },
          cover: { value: FLOOR[setting].cover },
        },
      }),
  };
}
