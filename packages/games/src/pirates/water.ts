import { Color, MeshStandardMaterial, Vector3 } from "three";
import type { LOOK } from "./look.ts";
import { SEA } from "./sea.ts";
import type { Island } from "./sea.ts";

const MOST_ISLANDS = 6;

/** Lit water with drifting ripples, foam round the islands and along the rim; lies at y = 0. */
export function createWater(look: (typeof LOOK)["water"], islands: ReadonlyArray<Island>) {
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new Color(look.deep) },
    uFoam: { value: new Color(look.foam) },
    uHalf: { value: new Vector3(SEA.width / 2, 0, SEA.height / 2) },
    uIslands: {
      value: Array.from({ length: MOST_ISLANDS }, (_, i) => {
        const island = islands.at(i % islands.length)!;
        return new Vector3(island.pos.x, island.radius, island.pos.y);
      }),
    },
  };
  const material = new MeshStandardMaterial({ color: look.shallow, roughness: 0.35 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSea;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSea = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        varying vec2 vSea;
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uFoam;
        uniform vec3 uHalf;
        uniform vec3 uIslands[${MOST_ISLANDS}];
        vec2 spot(vec2 c) {
          vec2 h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5);
          return 0.5 + 0.4 * sin(uTime * 0.7 + 6.283 * h);
        }
        // How far the nearest two of a field of wandering points are apart: 0 on the net between them.
        float net(vec2 p) {
          vec2 cell = floor(p);
          float a = 8.0;
          float b = 8.0;
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec2 c = cell + vec2(x, y);
              float d = length(c + spot(c) - p);
              if (d < a) { b = a; a = d; } else { b = min(b, d); }
            }
          }
          return b - a;
        }`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        vec2 bent = vSea + 0.35 * sin(vSea.yx * 0.9 + uTime * 0.6);
        float shore = min(uHalf.x - abs(vSea.x), uHalf.z - abs(vSea.y));
        for (int i = 0; i < ${MOST_ISLANDS}; i++) {
          shore = min(shore, distance(vSea, uIslands[i].xz) - uIslands[i].y);
        }
        float wobble = 0.14 * sin(bent.x * 2.3 + uTime) * sin(bent.y * 2.1 - uTime * 0.8);
        float edge = shore + wobble;
        float depth = smoothstep(0.0, 4.5, shore) * (0.8 + 0.2 * sin(bent.x * 0.25) * sin(bent.y * 0.31));
        diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, depth);
        float ripples = 1.0 - smoothstep(0.03, 0.1, net(bent * 0.42));
        float ring = 0.75 + 0.2 * sin(uTime * 1.3);
        float foam = max(
          1.0 - smoothstep(0.2, 0.28, edge),
          0.6 * (1.0 - smoothstep(0.05, 0.1, abs(edge - ring)))
        );
        diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, max(foam, 0.12 * ripples));`,
      );
  };
  return { material, time: uniforms.uTime };
}
