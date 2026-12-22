import {
  AdditiveBlending,
  BackSide,
  Color,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";
import type { IUniform } from "three";
import { CLOUD_LEVEL, EMBER } from "./settings.ts";
import type { Look } from "./settings.ts";

/** Uniforms every material of the stage shares. */
export interface Shared {
  time: IUniform<number>;
  /** r = soft noise, g = puffs, ba = slope of the puffs (per tile). */
  noise: IUniform<DataTexture>;
  /** Current platform radius. */
  radius: IUniform<number>;
}

/** What a piece of ground is doing. */
export interface GroundState {
  /** 0 = solid … 1 = about to break. */
  crack: IUniform<number>;
  /** Seconds since it broke off, 0 while it holds. */
  fall: IUniform<number>;
}

/** Distance from the camera (m) over which things fade into the horizon. */
export const HAZE = { from: 45, to: 115 };

const SIZE = 256;

/** A tile of noise and of cloud puffs, worked out once so the shaders need only lookups. */
export function noiseTexture(random: () => number): DataTexture {
  const soft = new Float32Array(SIZE * SIZE);
  const puff = new Float32Array(SIZE * SIZE);
  let weight = 0.5;
  for (const cells of [4, 8, 16, 32, 64]) {
    addSoft(soft, cells, weight, random);
    weight /= 2;
  }
  addPuffs(puff, 5, 0.68, random);
  addPuffs(puff, 11, 0.24, random);
  addPuffs(puff, 24, 0.08, random);

  const data = new Uint16Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const right = puff[y * SIZE + ((x + 1) % SIZE)];
      const down = puff[((y + 1) % SIZE) * SIZE + x];
      data.set(
        [
          DataUtils.toHalfFloat(soft[i]),
          DataUtils.toHalfFloat(puff[i]),
          DataUtils.toHalfFloat((right - puff[i]) * SIZE),
          DataUtils.toHalfFloat((down - puff[i]) * SIZE),
        ],
        i * 4,
      );
    }
  }
  const map = new DataTexture(data, SIZE, SIZE, RGBAFormat, HalfFloatType);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Adds smooth random hills, `cells` per side of the tile. */
function addSoft(out: Float32Array, cells: number, weight: number, random: () => number): void {
  const grid = Float32Array.from({ length: cells * cells }, random);
  const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)];
  for (let y = 0; y < SIZE; y++) {
    const v = (y / SIZE) * cells;
    const fy = ease(v % 1);
    for (let x = 0; x < SIZE; x++) {
      const u = (x / SIZE) * cells;
      const fx = ease(u % 1);
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
      const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
      out[y * SIZE + x] += weight * (top + (bottom - top) * fy);
    }
  }
}

/** How sharply puffs meet; low values melt them together. */
const SOFTNESS = 9;

/** Adds round domes at random spots, `cells` per side of the tile. */
function addPuffs(out: Float32Array, cells: number, weight: number, random: () => number): void {
  const spots = Float32Array.from({ length: cells * cells * 2 }, random);
  for (let y = 0; y < SIZE; y++) {
    const v = (y / SIZE) * cells;
    for (let x = 0; x < SIZE; x++) {
      const u = (x / SIZE) * cells;
      let high = 0;
      for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
        for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const k = (((j + cells) % cells) * cells + ((i + cells) % cells)) * 2;
          const dx = i + spots[k] - u;
          const dy = j + spots[k + 1] - v;
          high += Math.exp(-SOFTNESS * (dx * dx + dy * dy));
        }
      }
      out[y * SIZE + x] += weight * Math.max(0, 1 + Math.log(high + 1e-6) / SOFTNESS);
    }
  }
}

const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/**
 * Clay, rope and rock of one ring, in one draw call. The vertex shader moves whole chunks: it makes
 * them tremble, then lets them tumble. For the core it pulls the rim in to the current radius.
 */
export function groundMaterial(
  look: Look,
  shared: Shared,
  state: GroundState,
  ring: { inner: number; outer: number; rope: number; core: boolean },
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.9 });
  if (ring.core) {
    material.defines = { ...material.defines, CORE: "" };
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: shared.time,
      uNoise: shared.noise,
      uRadius: shared.radius,
      uCrack: state.crack,
      uFall: state.fall,
      uSpan: { value: new Vector3(ring.inner, ring.outer, ring.rope) },
      uClay: { value: new Color(look.clay) },
      uRope: { value: new Color(look.rope) },
      uRock: { value: new Color(look.rock) },
      uFrost: { value: look.frost },
      uEmber: { value: new Color(EMBER) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec3 pivot;
        /** x = random per chunk, y = metres to the chunk's border, z = 0 clay, 1 rope, 2 rock. */
        attribute vec3 chunk;
        uniform float uTime;
        uniform float uCrack;
        uniform float uFall;
        uniform float uRadius;
        uniform vec3 uSpan;
        varying vec3 vSpot;
        varying vec3 vChunk;
        mat3 chunkTurn(float angle, float axis) {
          vec3 a = vec3(cos(axis), 0.0, sin(axis));
          float c = cos(angle);
          float s = sin(angle);
          return mat3(c) + (1.0 - c) * outerProduct(a, a)
            + s * mat3(0.0, a.z, -a.y, -a.z, 0.0, a.x, a.y, -a.x, 0.0);
        }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `#include <beginnormal_vertex>
        float since = max(0.0, uFall - 0.12 * chunk.x);
        float shiver = sin(uTime * (38.0 + 9.0 * chunk.x) + chunk.x * 50.0) * uCrack;
        #ifdef CORE
          shiver *= 0.25; // people stand on it
        #endif
        mat3 turn = chunkTurn(0.012 * shiver + since * (0.6 + 1.8 * chunk.x), chunk.x * 40.0);
        objectNormal = turn * objectNormal;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        #ifdef CORE
          float edge = min(uRadius, uSpan.y);
          float reach = length(transformed.xz);
          vec2 outward = transformed.xz / max(reach, 1e-4);
          if (chunk.z < 0.5) {
            reach = min(reach, max(edge - uSpan.z, 0.0));
          } else if (chunk.z < 1.5) {
            reach = max(edge - (uSpan.y - reach), 0.0);
          } else {
            reach *= edge / uSpan.y;
          }
          transformed.xz = outward * reach;
        #endif
        vSpot = transformed;
        vChunk = chunk;
        transformed = turn * (transformed - pivot) + pivot;
        transformed.y += 0.02 * shiver - 0.06 * uCrack * chunk.x - 10.0 * since * since;
        transformed.xz += pivot.xz / max(length(pivot.xz), 1e-3) * since * (0.6 + 2.5 * chunk.x);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform sampler2D uNoise;
        uniform float uTime;
        uniform float uCrack;
        uniform float uRadius;
        uniform vec3 uSpan;
        uniform vec3 uClay;
        uniform vec3 uRope;
        uniform vec3 uRock;
        uniform float uFrost;
        uniform vec3 uEmber;
        varying vec3 vSpot;
        varying vec3 vChunk;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float far = length(vSpot.xz);
        float soft = texture2D(uNoise, vSpot.xz * 0.075).r;
        float fine = texture2D(uNoise, vSpot.zx * 0.6).r;
        #ifdef CORE
          float rim = min(uRadius, uSpan.y) - far;
        #else
          float rim = uSpan.y - far;
        #endif
        vec3 embers = vec3(0.0);
        vec2 relief = vec2(0.0);
        float heat = smoothstep(0.0, 0.18, uCrack);
        float strand = 0.0;
        if (vChunk.z < 0.5) {
          // Packed clay, swept in circles, darker where the ropes keep the broom away.
          float phase = far * 30.0 + soft * 14.0;
          float swept = sin(phase) * (1.0 - smoothstep(0.6, 2.2, fwidth(phase)));
          diffuseColor.rgb = uClay * (0.8 + 0.36 * soft) * (0.93 + 0.14 * fine) * (1.0 + 0.05 * swept);
          relief = vSpot.xz / max(far, 0.1) * swept * 0.06 + (fine - 0.5) * 0.16;
          float tucked = min(rim - uSpan.z * 2.0, far - uSpan.x);
          diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.55, tucked + 0.25 * (fine - 0.5));
          float drift = uFrost * (1.0 - smoothstep(0.0, 0.5, tucked - 1.6 * (soft - 0.55)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 1.0), drift * 0.85);
          #ifdef CORE
            // The two white lines a bout starts from.
            vec2 line = abs(vec2(abs(vSpot.x) - 1.25, vSpot.z)) - vec2(0.09, 0.75);
            float paint = 1.0 - smoothstep(-0.02, 0.02, max(line.x, line.y));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), paint * (0.55 + 0.4 * fine));
          #endif
        } else if (vChunk.z < 1.5) {
          // Twisted straw: slanted strands, dark in the grooves.
          float along = atan(vSpot.z, vSpot.x + 1e-5) * uSpan.y;
          strand = abs(fract(along * 2.1 + rim * 2.6) - 0.5) * 2.0;
          diffuseColor.rgb = uRope * (0.35 + 0.8 * smoothstep(0.0, 0.55, strand)) * (0.8 + 0.4 * fine);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 1.0),
            0.8 * uFrost * smoothstep(0.66, 0.8, soft + 0.3 * fine));
        } else {
          float layer = texture2D(uNoise, vec2(far * 0.05, vSpot.y * 0.22)).r;
          diffuseColor.rgb = mix(uRock * (0.6 + 0.8 * layer), uClay * 0.6, smoothstep(-0.5, -0.4, vSpot.y));
        }

        // Breaking ground: scorched dark, its cracks alight. The value change reads without colour.
        float beat = 0.75 + 0.25 * sin(uTime * (5.0 + 9.0 * uCrack));
        #ifdef CORE
          float doomed = heat * (1.0 - smoothstep(0.1, 1.5, rim + 0.8 * (soft - 0.5)));
          float gap = abs(texture2D(uNoise, vSpot.xz * 0.21).r - 0.5) * 3.0;
        #else
          float doomed = heat;
          float gap = max(vChunk.y - 0.12 * fine, 0.0);
        #endif
        float vein = abs(texture2D(uNoise, vSpot.xz * 0.13 + 0.3).r - 0.5) * 5.0 + 0.05;
        if (vChunk.z < 0.5) {
          float wide = 0.035 + 0.065 * uCrack;
          float lava = 1.0 - smoothstep(wide * 0.3, wide, gap);
          lava = max(lava, 0.6 * uCrack * (1.0 - smoothstep(0.05, 0.1, vein)));
          float halo = exp(-gap * 5.0) * (0.2 + 0.35 * uCrack);
          embers = uEmber * doomed * beat * (lava * (1.9 + 0.7 * uCrack) + halo);
          embers.g += 0.2 * doomed * lava * lava * uCrack;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.26, 0.17, 0.2), doomed);
        } else if (vChunk.z < 1.5) {
          // The rope chars and glows between its strands.
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.13, 0.14), doomed);
          float glowing = 1.0 - smoothstep(0.0, 0.5, strand) + 0.25 * smoothstep(0.5, 0.7, fine);
          embers = uEmber * doomed * beat * glowing * (0.6 + 1.1 * uCrack);
        } else {
          embers = uEmber * doomed * beat * 1.4 * exp(min(vSpot.y, 0.0) * 2.5);
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        roughnessFactor = vChunk.z < 0.5 ? 0.62 + 0.3 * fine : 0.95;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * vec3(relief.x, 0.0, relief.y));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += embers;`,
      );
  };
  return material;
}

const CLOUDS = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  /** Height 0…1 and slope (per metre) of the cloud tops: two layers drifting past each other. */
  vec3 cloudAt(vec2 p) {
    // Bends the pattern, so it neither repeats nor looks like cobbles.
    vec4 bank = LOOKUP(uNoise, p / 130.0 + uTime * 0.0012);
    p += (vec2(bank.r, LOOKUP(uNoise, p.yx / 90.0).r) - 0.5) * 15.0;
    vec4 big = LOOKUP(uNoise, p / 74.0 + uTime * vec2(0.0045, 0.0015));
    vec4 small = LOOKUP(uNoise, p.yx / 31.0 + uTime * vec2(-0.004, 0.006));
    return vec3(
      0.72 * big.g + 0.28 * small.g + (bank.r - 0.5) * 1.1,
      0.72 * big.ba / 74.0 + 0.28 * small.ab / 31.0
    );
  }
`;

/** The cloud sea: rolling puffs lit by the sun or moon, darkened by the platform's own shadow. */
export function cloudMaterial(look: Look, shared: Shared): ShaderMaterial {
  const from = new Vector3(...look.key.from).normalize();
  const lamps = look.lamps.at.map(([x, , z]) => new Vector2(x, z));
  return new ShaderMaterial({
    defines: { LAMPS: lamps.length },
    uniforms: {
      uTime: shared.time,
      uNoise: shared.noise,
      uRadius: shared.radius,
      uFrom: { value: from },
      uLit: { value: new Color(look.cloud.lit) },
      uShade: { value: new Color(look.cloud.shade) },
      uDeep: { value: new Color(look.cloud.deep) },
      uHaze: { value: new Color(look.sky.near) },
      uKey: { value: new Color(look.key.color) },
      uLampColor: { value: new Color(look.lamps.color) },
      ...(lamps.length > 0 && { uLamps: { value: lamps } }),
    },
    vertexShader: /* glsl */ `
      #define LOOKUP(map, p) textureLod(map, p, 3.0)
      ${CLOUDS}
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.y += (cloudAt(world.xz).x - 0.5) * 5.0;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      #define LOOKUP(map, p) texture2D(map, p)
      ${CLOUDS}
      uniform float uRadius;
      uniform vec3 uFrom;
      uniform vec3 uLit;
      uniform vec3 uShade;
      uniform vec3 uDeep;
      uniform vec3 uHaze;
      uniform vec3 uKey;
      uniform vec3 uLampColor;
      #if LAMPS > 0
        uniform vec2 uLamps[LAMPS];
      #endif
      varying vec3 vWorld;
      void main() {
        vec3 cloud = cloudAt(vWorld.xz);
        vec3 normal = normalize(vec3(-cloud.y * 11.0, 1.0, -cloud.z * 11.0));
        float facing = dot(normal, uFrom) * 0.5 + 0.5;
        float high = smoothstep(0.28, 0.72, cloud.x);
        // The platform's shadow, thrown along the light onto the clouds.
        vec2 above = vWorld.xz - uFrom.xz / uFrom.y * vWorld.y;
        float open = smoothstep(uRadius - 1.5, uRadius + 2.5, length(above));
        vec3 color = mix(uDeep, uShade, high);
        float lit = smoothstep(0.55, 0.98, facing) * high * mix(0.12, 1.0, open);
        color = mix(color, uLit, lit);
        // Brighter toward the light, where it shines through the edges.
        float toward = max(dot(vWorld.xz / max(length(vWorld.xz), 1e-3), normalize(uFrom.xz)), 0.0);
        color += uKey * lit * lit * toward * toward * 0.35;
        #if LAMPS > 0
          for (int i = 0; i < LAMPS; i++) {
            float d = distance(vWorld.xz, uLamps[i]);
            color += uLampColor * exp(-d * 0.24) * (0.15 + 0.85 * high) * 0.55;
          }
        #endif
        float haze = smoothstep(${HAZE.from.toFixed(1)}, ${HAZE.to.toFixed(1)}, distance(vWorld, cameraPosition));
        gl_FragColor = vec4(mix(color, uHaze, haze), 1.0);
        ${OUTPUT}
      }
    `,
  });
}

/** Sky from the horizon up, with the glow of the sun or moon and, at night, stars. */
export function skyMaterial(look: Look): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      uFrom: { value: new Vector3(...look.key.from).normalize() },
      uTop: { value: new Color(look.sky.top) },
      uNear: { value: new Color(look.sky.near) },
      uKey: { value: new Color(look.key.color) },
      uStars: { value: look.sky.stars },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFrom;
      uniform vec3 uTop;
      uniform vec3 uNear;
      uniform vec3 uKey;
      uniform float uStars;
      varying vec3 vWay;
      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      }
      void main() {
        vec3 way = normalize(vWay);
        vec3 color = mix(uNear, uTop, pow(clamp(way.y, 0.0, 1.0), 0.55));
        float near = max(dot(way, uFrom), 0.0);
        color += uKey * (0.35 * pow(near, 6.0) + 2.5 * smoothstep(0.9985, 0.9992, near));
        vec3 cell = floor(way * 90.0);
        float star = step(0.993, hash(cell)) * (1.0 - smoothstep(0.1, 0.35, length(fract(way * 90.0) - 0.5)));
        color += uStars * star * smoothstep(0.02, 0.4, way.y) * (0.4 + hash(cell + 7.0));
        gl_FragColor = vec4(color, 1.0);
        ${OUTPUT}
      }
    `,
  });
}

/**
 * Scenery: vertex colours, an own `glow` per vertex, and mist rising from the clouds that swallows
 * its feet. `sway` lets instances swing from their top; `melts` fades the feet out altogether.
 */
export function sceneryMaterial(
  look: Look,
  shared: Shared,
  { sway = false, melts = false } = {},
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    transparent: melts,
    vertexColors: true,
    flatShading: true,
    roughness: 0.85,
  });
  if (sway) {
    material.defines = { ...material.defines, SWAY: "" };
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uMist = {
      value: new Color(look.cloud.shade).lerp(new Color(look.cloud.lit), 0.6),
    };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute float glow;
        uniform float uTime;
        varying float vGlow;
        varying float vHeight;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vGlow = glow;
        vec4 place = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          #ifdef SWAY
            float swing = sin(uTime * 1.3 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z) * 0.16;
            transformed.xz += transformed.y * swing * vec2(1.0, 0.5);
            vGlow *= 0.88 + 0.12 * sin(uTime * 2.1 + instanceMatrix[3].x * 5.0);
          #endif
          place = instanceMatrix * place;
        #endif
        vHeight = (modelMatrix * place).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform vec3 uMist;
        varying float vGlow;
        varying float vHeight;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vGlow;`,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        float mist = 1.0 - smoothstep(${(CLOUD_LEVEL + 0.5).toFixed(1)}, ${(CLOUD_LEVEL + 4.5).toFixed(1)}, vHeight);
        outgoingLight = mix(outgoingLight, uMist, mist * 0.9);
        diffuseColor.a = 1.0 - smoothstep(0.55, 1.0, mist);
        #include <opaque_fragment>`,
      );
  };
  return material;
}

/** Petals, fireflies or snowflakes, moved entirely by the vertex shader in a box round the platform. */
export function airMaterial(look: Look, shared: Shared): ShaderMaterial {
  const { color, size, fall, drift, kind } = look.air;
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    defines: { [kind.toUpperCase()]: "" },
    uniforms: {
      uTime: shared.time,
      uColor: { value: new Color(color) },
      uMove: { value: new Vector3(size, fall, drift) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 seed;
      uniform float uTime;
      uniform vec3 uMove;
      varying float vLife;
      varying float vTurn;
      varying vec2 vCorner;
      void main() {
        vCorner = position.xy * 2.0;
        vec3 box = vec3(50.0, 14.0, 40.0);
        vec3 p = seed * box;
        p.y -= uTime * uMove.y * (0.7 + 0.6 * seed.x);
        p.x += uTime * uMove.z * (0.6 + 0.8 * seed.z);
        p = mod(p, box) - vec3(25.0, 7.0, 26.0);
        p.x += sin(uTime * 0.9 + seed.y * 40.0) * uMove.z;
        p.z += cos(uTime * 0.7 + seed.x * 40.0) * uMove.z;
        vLife = smoothstep(-7.0, -4.0, p.y) * (1.0 - smoothstep(5.0, 7.0, p.y));
        #ifdef FIREFLY
          // They keep to the edge of the light, off the platform.
          p.xz *= max(1.0, 13.5 / max(length(p.xz), 0.1));
          // Not pow(): sin may dip just under -1, and NaN would spread through the bloom.
          float blink = max(0.5 + 0.5 * sin(uTime * (1.2 + seed.x) + seed.z * 60.0), 0.0);
          vLife *= blink * blink * blink;
        #endif
        vTurn = uTime * (1.0 + 2.0 * seed.y) + seed.x * 30.0;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        view.xy += position.xy * uMove.x * (0.7 + 0.8 * seed.z);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vLife;
      varying float vTurn;
      varying vec2 vCorner;
      void main() {
        vec2 p = vCorner;
        #ifdef PETAL
          float c = cos(vTurn);
          float s = sin(vTurn);
          p = mat2(c, s, -s, c) * p;
          p.y *= 1.6 + 0.8 * sin(vTurn * 1.7);
        #endif
        float d = length(p);
        #ifdef FIREFLY
          float alpha = exp(-d * d * 5.0) * vLife;
          vec3 color = uColor * (0.6 + 3.0 * (1.0 - smoothstep(0.0, 0.35, d)));
        #else
          float alpha = (1.0 - smoothstep(0.55, 1.0, d)) * vLife * 0.85;
          vec3 color = uColor * 0.85;
        #endif
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(color, alpha);
        ${OUTPUT}
      }
    `,
  });
}

export const BEAM_TALL = 6.5; // m

/** A pickup's column of light and the ring on the clay that shows its reach. */
export function beamMaterial(shared: Shared, color: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: BackSide, // only the far wall, so the light never covers the pickup
    uniforms: { uTime: shared.time, uColor: { value: new Color(color) } },
    vertexShader: /* glsl */ `
      varying vec3 vSpot;
      varying float vFlat;
      void main() {
        vSpot = position;
        vFlat = abs(normal.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec3 vSpot;
      varying float vFlat;
      void main() {
        vec4 color;
        if (vFlat > 0.5) {
          // Dark inside a bright ring, so it stands out on the pale clay.
          float d = length(vSpot.xz) / 0.75;
          float ring = 1.0 - smoothstep(0.03, 0.1, abs(d - 0.86));
          float wave = 0.5 - 0.5 * smoothstep(0.0, 0.12, abs(d - fract(uTime * 0.7) * 0.8));
          float dark = (1.0 - smoothstep(0.6, 1.0, d)) * 0.55;
          color = vec4(mix(uColor * 0.12, uColor * 1.9, max(ring, wave)), max(max(ring, wave), dark));
        } else {
          float up = clamp(vSpot.y / ${BEAM_TALL.toFixed(1)}, 0.0, 1.0);
          float streak = 0.75 + 0.25 * sin(atan(vSpot.z, vSpot.x) * 6.0 + uTime * 2.0 - up * 5.0);
          color = vec4(uColor * 1.25, 0.85 * pow(1.0 - up, 1.2) * streak);
        }
        gl_FragColor = color;
        ${OUTPUT}
      }
    `,
  });
}

/** Ice on the clay: frosted rim, cracks inside, and a sheen that slides across it. */
export function iceMaterial(
  shared: Shared,
  left: IUniform<number>,
  edge: IUniform<number>,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: "#4cc3f2",
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: shared.time,
      uNoise: shared.noise,
      uEdge: edge,
      uLeft: left,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vLocal;\nvarying vec2 vGround;",
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vLocal = position.xz;
        vGround = (modelMatrix * vec4(position, 1.0)).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform sampler2D uNoise;
        uniform float uTime;
        uniform float uEdge;
        uniform float uLeft;
        varying vec2 vLocal;
        varying vec2 vGround;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        if (length(vGround) > uEdge - 0.3) discard; // never past the rope
        float d = length(vLocal);
        float cloudy = texture2D(uNoise, vGround * 0.17).r;
        float split = abs(texture2D(uNoise, vGround * 0.09 + 0.6).r - 0.5) * 9.0;
        float crack = 1.0 - smoothstep(0.05, 0.16, split);
        float frost = smoothstep(0.72, 0.98, d + 0.22 * (cloudy - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * cloudy), vec3(0.93, 0.98, 1.0),
          max(frost, crack * 0.75));
        diffuseColor.a = (0.9 + 0.1 * max(frost, crack)) * smoothstep(0.0, 1.0, uLeft);
        diffuseColor.a *= 1.0 - smoothstep(0.985, 1.0, d);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        float band = fract((vLocal.x + vLocal.y * 0.6) * 0.45 - uTime * 0.28);
        float sheen = 1.5 - smoothstep(0.0, 0.12, abs(band - 0.5)) - 0.5 * smoothstep(0.0, 0.04, abs(band - 0.68));
        totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * sheen * (0.35 + 0.5 * cloudy);`,
      );
  };
  return material;
}

/** Soft light hanging round a lantern. */
export function haloMaterial(color: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uColor: { value: new Color(color) } },
    vertexShader: /* glsl */ `
      varying vec2 vCorner;
      void main() {
        vCorner = position.xy * 2.0;
        vec4 view = modelViewMatrix * instanceMatrix * vec4(0.0, -0.35, 0.0, 1.0);
        view.xy += position.xy * 3.2;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vCorner;
      void main() {
        float d = length(vCorner);
        gl_FragColor = vec4(uColor * 0.2 * pow(max(1.0 - d, 0.0), 2.2), 1.0);
        ${OUTPUT}
      }
    `,
  });
}
