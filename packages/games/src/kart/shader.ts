import { DataTexture, LinearFilter, RedFormat, RepeatWrapping, ShaderChunk } from "three";
import type { IUniform, MeshLambertMaterial, MeshStandardMaterial, Vector3, Color } from "three";
import type { Look } from "./look.ts";

/** Uniforms every material of the world shares. */
export interface Air {
  [name: string]: IUniform<unknown>;
  /** Seconds since the race began. */
  surfaceTime: IUniform<number>;
  noiseMap: IUniform<DataTexture>;
  sunDir: IUniform<Vector3>;
  sunColor: IUniform<Color>;
  hazeGlow: IUniform<Color>;
  skyColor: IUniform<Color>;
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

export function createAir(look: Look): Air {
  return {
    surfaceTime: { value: 0 },
    noiseMap: { value: noiseTexture() },
    sunDir: { value: look.sunDir },
    sunColor: { value: look.sun.color.clone().multiplyScalar(look.sun.intensity) },
    hazeGlow: { value: look.glow },
    skyColor: { value: look.horizon },
  };
}

/** Noise for fragment and vertex shaders. */
export const NOISE = /* glsl */ `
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
`;

/**
 * Colour of far-away air along `ray`: warmer on the side of the sun. The haze and the sky at the
 * horizon both use it, so the land melts into the sky.
 */
export const HAZE_COLOR = /* glsl */ `
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform vec3 hazeGlow;
  vec3 hazeAlong(vec3 ray, vec3 base) {
    return mix(base, hazeGlow, 0.8 * pow(max(dot(ray, sunDir), 0.0), 5.0));
  }
`;

const HAZE = /* glsl */ `
  #ifdef USE_FOG
    vec3 hazeRay = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
    float hazeClear = 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    hazeClear *= 1.0 - 0.3 * min(vFogDepth / fogFar, 1.0);
    gl_FragColor.rgb = mix(hazeAlong(hazeRay, fogColor), gl_FragColor.rgb, hazeClear);
  #endif
`;

/** For `light`: a bright edge in the colour of the sky, most on what faces up. */
export const RIM = /* glsl */ `
  float rimEdge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
  float rimUp = 0.55 + 0.45 * dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  outgoingLight += rimEdge * rimUp * (skyColor * 0.4 + 0.02);
`;

/** For `light`: polish, mirroring a bright sky over darker land, on top of the bright edge. */
export const GLOSS = /* glsl */ `
  ${RIM}
  vec3 glossRay = reflect(normalize(-vViewPosition), normal);
  float glossUp = dot(glossRay, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float glossSky = smoothstep(-0.05, 0.12, glossUp) * (1.25 - 0.6 * smoothstep(0.1, 0.9, glossUp));
  outgoingLight += (skyColor + 0.03) * glossSky * (0.02 + 0.35 * rimEdge);
`;

/**
 * Three's lights, with the first directional light (the sun) also shaded by the second one's
 * shadows. The second gives no light: it only holds the shadows of what moves, so those of the
 * still world can be drawn once.
 */
const LIGHTS = ShaderChunk.lights_fragment_begin.replace(
  /RE_Direct\( directLight,[^;]*;(?=\s*\}\s*#pragma unroll_loop_end\s*#endif\s*#if \( NUM_RECT)/,
  (call) => /* glsl */ `
    #if UNROLLED_LOOP_INDEX == 0
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
        if (directLight.visible && receiveShadow) {
          DirectionalLightShadow moving = directionalLightShadows[1];
          directLight.color *= getShadow(
            directionalShadowMap[1], moving.shadowMapSize, moving.shadowIntensity,
            moving.shadowBias, moving.shadowRadius, vDirectionalShadowCoord[1]
          );
        }
      #endif
      ${call}
    #endif
  `,
);

/** GLSL added to three's lit shaders at each stage. */
export interface Chunks {
  /** Vertex declarations before main(). */
  vertexHead?: string;
  /** Changes `transformed`, the vertex in its own frame. */
  vertex?: string;
  /** Fragment declarations before main(). */
  head?: string;
  /** Changes `diffuseColor`. */
  color?: string;
  /** Changes `roughnessFactor`. */
  roughness?: string;
  /** Changes `normal` (view space), and may still change `diffuseColor`. */
  normal?: string;
  /** Changes `outgoingLight`. */
  light?: string;
}

/** Draws a lit material with `chunks` and the haze of this race's air; `key` names the chunks. */
export function shade<M extends MeshStandardMaterial | MeshLambertMaterial>(
  material: M,
  air: Air,
  key: string,
  chunks: Chunks = {},
  uniforms: Record<string, IUniform<unknown>> = {},
): M {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, air, uniforms);
    const swap = (stage: "vertexShader" | "fragmentShader", at: string, code: string) => {
      shader[stage] = shader[stage].replace(at, () => code);
    };
    const after = (stage: "vertexShader" | "fragmentShader", at: string, code = "") =>
      swap(stage, at, `${at}\n${code}`);
    after("vertexShader", "#include <common>", chunks.vertexHead);
    after("vertexShader", "#include <begin_vertex>", chunks.vertex);
    after("fragmentShader", "#include <common>", `${NOISE}\n${HAZE_COLOR}\n${chunks.head ?? ""}`);
    after("fragmentShader", "#include <color_fragment>", chunks.color);
    after("fragmentShader", "#include <roughnessmap_fragment>", chunks.roughness);
    after("fragmentShader", "#include <normal_fragment_maps>", chunks.normal);
    const opaque = "#include <opaque_fragment>";
    swap("fragmentShader", opaque, `${chunks.light ?? ""}\n${opaque}`);
    swap("fragmentShader", "#include <lights_fragment_begin>", LIGHTS);
    swap("fragmentShader", "#include <fog_fragment>", HAZE);
  };
  return material;
}
