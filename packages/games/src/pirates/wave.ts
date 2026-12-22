import { Color, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2 } from "three";
import type { Scene } from "three";
import { SWELL } from "./drawn.ts";
import { LOOKS } from "./look.ts";
import type { PirateMatch } from "./match.ts";
import { SEA, WAVE_WAY, crossing } from "./sea.ts";
import { NOISE } from "./shader.ts";
import { PIRATES } from "./ship.ts";

/** m the water is drawn ahead of the front and behind it. */
const REACH = { ahead: 2.6, behind: 11 };
/** While it is only announced it swells at the edge: how far in (m), and to what share of its height. */
const SWELLING = { front: 2.4, rise: 0.6 };
const GROW = 8; // m it runs until it is full grown

const SHAPE = /* glsl */ `
uniform float uTime;
uniform float uRise;
varying vec3 vWave; // m behind the front, m along it, height 0…1
varying vec2 vSea;
// Where the water at p is; p.x = m ahead of the front, p.y = m along it.
vec3 surf(vec2 p) {
  float behind = -p.x + 0.45 * sin(p.y * 0.55 + uTime * 1.6) + 0.2 * sin(p.y * 1.7 - uTime * 2.3);
  float h = smoothstep(${(-SWELL.ahead).toFixed(2)}, ${SWELL.peak.toFixed(2)}, behind)
    * (1.0 - smoothstep(${SWELL.peak.toFixed(2)}, ${SWELL.end.toFixed(2)}, behind));
  float tall = uRise * (0.88 + 0.12 * sin(p.y * 0.8 - uTime * 1.1));
  float curl = 0.9 * uRise * pow(h, 5.0);
  return vec3(p.x + curl, ${SWELL.crest.toFixed(2)} * h * tall, p.y);
}`;

/** The wave: a wall of water that swells at the edge as a warning, then rolls across, foaming. */
export function createWave(scene: Scene, match: PirateMatch) {
  const { water } = LOOKS[match.layout];
  const uniforms = {
    uTime: { value: 0 },
    uRise: { value: 0 },
    uDeep: { value: new Color(water.deep) },
    uFoam: { value: new Color(water.foam) },
    uHalf: { value: new Vector2(SEA.width / 2, SEA.height / 2) },
  };
  const material = new MeshStandardMaterial({
    color: water.shallow,
    roughness: 0.22,
    transparent: true,
    side: DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${SHAPE}`)
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `vec3 at = surf(position.xz);
        vec3 ahead = surf(position.xz + vec2(0.06, 0.0)) - at;
        vec3 along = surf(position.xz + vec2(0.0, 0.06)) - at;
        vec3 objectNormal = normalize(cross(along, ahead));
        vWave = vec3(-position.x, position.z, at.y / ${SWELL.crest.toFixed(2)});`,
      )
      .replace(
        "#include <begin_vertex>",
        "vec3 transformed = at;\nvSea = (modelMatrix * vec4(at, 1.0)).xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uTime;
        uniform float uRise;
        uniform vec3 uDeep;
        uniform vec3 uFoam;
        uniform vec2 uHalf;
        varying vec3 vWave;
        varying vec2 vSea;
        ${NOISE}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        if (abs(vSea.x) > uHalf.x || abs(vSea.y) > uHalf.y) discard;
        float behind = vWave.x;
        float h = vWave.z;
        float front = 1.0 - smoothstep(${(SWELL.peak - 0.4).toFixed(2)}, ${(SWELL.peak + 0.4).toFixed(2)}, behind);
        // Dark at the foot, and light shining through where it is thin.
        diffuseColor.rgb = mix(uDeep, diffuseColor.rgb, smoothstep(0.1, 0.85, h));
        diffuseColor.rgb += 0.18 * front * smoothstep(0.35, 0.8, h);
        float grain = noise(vec2(vWave.y * 1.6, behind * 1.6 - uTime * 2.2));
        float fine = noise(vec2(vWave.y * 4.0, behind * 3.0 + uTime * 3.0));
        float lip = smoothstep(0.7, 0.86, h + 0.28 * (grain - 0.5));
        // Water drawn up the face in streaks.
        float streaks = front * smoothstep(0.62, 0.8, noise(vec2(vWave.y * 2.6, behind * 0.7 + uTime * 2.6)))
          * smoothstep(0.1, 0.4, h);
        float foot = smoothstep(-1.7, -0.9, behind + 0.7 * grain) * (1.0 - smoothstep(-0.4, 0.4, behind));
        float lace = smoothstep(0.1, 0.0, abs(grain - 0.5)) + smoothstep(0.72, 0.8, fine);
        float trail = smoothstep(${SWELL.peak.toFixed(2)}, 2.2, behind) * (1.0 - smoothstep(4.0, 10.5, behind)) * min(1.0, lace);
        float foam = clamp(max(max(lip, 0.75 * streaks), max(foot * step(0.35, fine), 0.8 * trail)), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, foam);
        diffuseColor.a = max(0.94 * smoothstep(0.02, 0.3, h), foam * smoothstep(0.0, 0.3, uRise));`,
      );
  };

  const geometries = new Map<number, PlaneGeometry>();
  /** Water as long as the side it comes from. */
  const sheet = (length: number) => {
    let geometry = geometries.get(length);
    if (!geometry) {
      const deep = REACH.ahead + REACH.behind;
      geometry = new PlaneGeometry(deep, length, 54, length * 2);
      geometry.rotateX(-Math.PI / 2).translate((REACH.ahead - REACH.behind) / 2, 0, 0);
      geometries.set(length, geometry);
    }
    return geometry;
  };
  const mesh = new Mesh(sheet(SEA.height), material);
  mesh.frustumCulled = false; // the shader moves it
  mesh.visible = false;
  scene.add(mesh);

  return {
    update(dt: number) {
      uniforms.uTime.value += dt;
      const { wave } = match;
      mesh.visible = wave !== null;
      if (!wave) {
        return;
      }
      const { warning, speed, width } = PIRATES.wave;
      const announced = Math.min(1, 1 - wave.warning / warning);
      const run = wave.warning > 0 ? 0 : wave.front - (1 - match.fraction) * PIRATES.step * speed;
      const past = Math.max(0, run - crossing(wave.from)) / width;
      const front = Math.max(run, SWELLING.front * announced);
      uniforms.uRise.value =
        wave.warning > 0
          ? SWELLING.rise * announced
          : Math.min(1, SWELLING.rise + run / GROW) * Math.max(0, 1 - past);
      const way = WAVE_WAY[wave.from];
      const at = front - crossing(wave.from) / 2;
      mesh.geometry = sheet(way.x === 0 ? SEA.width : SEA.height);
      mesh.position.set(way.x * at, 0.03, way.y * at);
      mesh.rotation.y = -Math.atan2(way.y, way.x);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      material.dispose();
    },
  };
}
