import {
  BackSide,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Object3D } from "three";
import type { Conditions, Setting, TimeOfDay } from "./conditions.ts";
import type { Look } from "./look.ts";
import type { Air } from "./shader.ts";
import { HAZE_COLOR, NOISE } from "./shader.ts";

/** Camera layer of the sky and the rain: the chase cameras see it, the overview doesn't. */
export const WEATHER_LAYER = 1;

export interface WeatherView {
  objects: Array<Object3D>;
  dispose(): void;
}

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 100.0, 1.0);
    gl_Position = p.xyww; // at the far plane, behind everything
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  ${NOISE}
  ${HAZE_COLOR}
  uniform vec3 zenith;
  uniform vec3 cloud;
  uniform vec3 shade;
  uniform float cover;
  /** How clearly the sun or moon shows, 0…1. */
  uniform float clear;
  varying vec3 vDir;

  float puffs(vec2 p) {
    return 0.65 * sNoise(p) + 0.25 * sNoise(p * 2.03 + 17.0) + 0.1 * sNoise(p * 4.1 + 51.0);
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    float near = max(dot(dir, sunDir), 0.0);
    vec3 col = mix(hazeAlong(dir, skyColor), zenith, pow(smoothstep(0.0, 0.7, up), 0.7));
    // A little deeper below the horizon, so the edge of the playset stands out.
    col = mix(col, zenith, 0.4 * smoothstep(0.0, 0.3, -dir.y));

    #ifdef NIGHT
      vec2 grid = dir.xz / (up + 0.35) * 60.0;
      vec2 cell = floor(grid);
      float pick = sHash(cell + 500.0);
      vec2 off = fract(grid) - 0.3 - 0.4 * vec2(sHash(cell + 511.0), sHash(cell + 523.0));
      float twinkle = 0.65 + 0.35 * sin(surfaceTime * (1.0 + 3.0 * pick) + pick * 90.0);
      float star = step(0.9, pick) * smoothstep(0.16, 0.0, length(off)) * twinkle;
      col += vec3(1.5, 1.6, 1.9) * star * (pick - 0.88) * 9.0 * clear * smoothstep(0.02, 0.2, up);
      #ifdef AURORA
        vec2 far = dir.xz / (up + 0.3);
        float bend = sNoise(vec2(far.x * 1.1 + surfaceTime * 0.03, surfaceTime * 0.02));
        for (int k = 0; k < 2; k++) {
          float band = far.y * (k == 0 ? 1.0 : -1.0) - 0.9 + 1.1 * (bend - 0.5);
          float ray = 0.45 + 0.55 * sNoise(vec2(far.x * 11.0 + float(k) * 9.0, surfaceTime * 0.25));
          float curtain = exp(-abs(band) * (band > 0.0 ? 2.2 : 7.0)) * ray * smoothstep(0.02, 0.25, up);
          col += mix(vec3(0.05, 0.6, 0.36), vec3(0.36, 0.18, 0.65), smoothstep(0.2, 0.7, up)) * curtain * 0.4;
        }
      #endif
      // A round cream moon with a soft halo.
      float disc = smoothstep(0.99885, 0.999, near);
      col = mix(col, vec3(1.0, 0.93, 0.74), disc * clear);
      col += hazeGlow * clear * (0.35 * pow(near, 220.0) + 0.18 * pow(near, 14.0));
    #else
      // A painted sun: a disc in a soft halo.
      col = mix(col, vec3(1.0, 0.86, 0.5), clear * smoothstep(0.9988, 0.9993, near));
      col += hazeGlow * clear * (0.25 * pow(near, 260.0) + 0.12 * pow(near, 9.0));
    #endif

    // Clouds on flat layers overhead and far below: they shrink and crowd toward the horizon.
    vec2 p = dir.xz / (abs(dir.y) + 0.14) * 1.15 + vec2(surfaceTime * 0.018, surfaceTime * 0.007);
    float n = puffs(p);
    float mask = smoothstep(1.0 - cover, 1.1 - cover, n) * smoothstep(0.01, 0.1, abs(dir.y));
    // Thick where the cloud goes on toward the sun: that side is in its own shade.
    float thick = smoothstep(0.96 - cover, 1.32 - cover, puffs(p + normalize(sunDir.xz) * 0.13));
    vec3 body = mix(cloud, shade, thick);
    body += hazeGlow * clear * pow(near, 5.0) * (1.0 - thick) * 0.7;
    col = mix(col, mix(body, hazeAlong(dir, skyColor), 0.55 * smoothstep(0.3, 0.0, abs(dir.y))), mask * 0.9);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Specks wrapped into a box around whichever camera is drawing, so every view is full of them. */
const FALL_VERTEX = /* glsl */ `
  attribute vec3 seed;
  uniform vec3 box;
  uniform vec3 velocity;
  uniform vec2 size;
  uniform float sway;
  /** 1 for specks that light up and go out by themselves. */
  uniform float pulse;
  uniform float surfaceTime;
  varying vec2 vUv;
  varying float vFade;
  void main() {
    vUv = uv;
    vec3 p = seed * box + velocity * surfaceTime * (0.8 + 0.4 * seed.x);
    p.xz += sway * vec2(sin(surfaceTime * 1.3 + seed.y * 40.0), cos(surfaceTime * 1.1 + seed.z * 40.0));
    vec3 rel = mod(p - cameraPosition, box) - 0.5 * box;
    vec3 along = normalize(velocity);
    vec3 across = normalize(cross(along, rel));
    vec3 tall = sway > 0.0 ? normalize(cross(across, rel)) : along;
    float d = length(rel);
    vFade = smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(0.35 * box.x, 0.5 * box.x, d));
    vFade *= mix(1.0, smoothstep(0.0, 0.8, sin(surfaceTime * 1.6 + seed.x * 60.0)), pulse);
    vec3 world = cameraPosition + rel + across * position.x * size.x + tall * position.y * size.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const FALL_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  varying vec2 vUv;
  varying float vFade;
  void main() {
    vec2 c = abs(vUv - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.4, 1.0, length(c))) * opacity * vFade;
    if (a < 0.01) discard;
    gl_FragColor = vec4(color, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Something in the air: how many specks fill a box (m) around the camera, and how they move. */
interface Specks {
  count: number;
  box: Vector3;
  velocity: Vector3;
  /** Width and length, m. */
  size: Vector2;
  sway: number;
  opacity: number;
  color: string;
  /** Above 1 it glows. */
  bright?: number;
  pulse?: boolean;
}

const RAIN: Specks = {
  count: 3500,
  box: new Vector3(36, 18, 36),
  velocity: new Vector3(3, -26, 1.5),
  size: new Vector2(0.03, 0.9),
  sway: 0,
  opacity: 0.45,
  color: "#e4eef8",
};
const SNOW: Specks = {
  count: 3500,
  box: new Vector3(40, 20, 40),
  velocity: new Vector3(1.2, -2.6, 0.6),
  size: new Vector2(0.11, 0.11),
  sway: 0.6,
  opacity: 0.9,
  color: "#eef4fc",
};
const NIGHT_FALL = "#b4c4ee";

const DRIFTING = {
  box: new Vector3(44, 13, 44),
  velocity: new Vector3(0.9, -0.35, 0.5),
  size: new Vector2(0.1, 0.13),
  sway: 0.9,
  opacity: 0.9,
};
const FIREFLIES: Specks = {
  ...DRIFTING,
  count: 260,
  velocity: new Vector3(0.12, 0.05, 0.08),
  size: new Vector2(0.11, 0.11),
  sway: 1.4,
  color: "#e4ff7a",
  bright: 1.3,
  pulse: true,
};

/** What drifts through dry air in each setting. */
const MOTES: Record<Setting, Record<TimeOfDay, Specks>> = {
  meadow: {
    day: { ...DRIFTING, count: 420, color: "#ffe3ee" },
    night: FIREFLIES,
  },
  desert: {
    day: {
      ...DRIFTING,
      count: 700,
      velocity: new Vector3(5, -0.2, 2.6),
      size: new Vector2(0.05, 0.05),
      opacity: 0.6,
      color: "#ffdba0",
    },
    night: { ...FIREFLIES, count: 90, color: "#ffc46a", bright: 1.3 },
  },
  snow: {
    day: { ...DRIFTING, count: 700, size: new Vector2(0.06, 0.06), color: "#ffffff" },
    night: { ...DRIFTING, count: 700, size: new Vector2(0.06, 0.06), color: "#c4dcff" },
  },
  city: {
    day: { ...DRIFTING, count: 200, color: "#f0b04a" },
    night: { ...FIREFLIES, count: 80, color: "#ffd690", bright: 1.2 },
  },
};

const COVER = { clear: 0.5, overcast: 0.72, wet: 0.8 };

/** The sky with its sun or moon and drifting clouds, and what falls or floats through the air. */
export function buildWeather(
  { setting, time, weather }: Conditions,
  look: Look,
  air: Air,
): WeatherView {
  const night = time === "night";
  const wet = weather === "wet";
  const dull = weather !== "clear";
  const cloud = new Color(night ? "#7486bc" : dull ? "#e4eeee" : "#fdfaf2");
  const shade = new Color(night ? "#4a589a" : dull ? "#9ab4c2" : "#bcd8e4");
  if (!dull) {
    // Lit by the low sun on top, by the horizon from below.
    cloud.lerp(look.glow, night ? 0.2 : 0.3);
    shade.lerp(look.horizon, 0.35);
  }
  const defines: Record<string, string> = night ? { NIGHT: "" } : {};
  if (night && setting === "snow" && !dull) {
    defines.AURORA = "";
  }
  const dome = new Mesh(
    new SphereGeometry(1, 24, 16),
    new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false,
      defines,
      uniforms: {
        ...air,
        zenith: { value: look.zenith },
        cloud: { value: cloud },
        shade: { value: shade },
        cover: { value: COVER[weather] },
        clear: { value: { clear: 1, overcast: 0.25, wet: 0.08 }[weather] },
      },
    }),
  );
  // Last of the solid things: only where nothing else covers the sky.
  dome.renderOrder = 2;

  const fall = setting === "snow" ? SNOW : RAIN;
  const kind = wet ? { ...fall, color: night ? NIGHT_FALL : fall.color } : MOTES[setting][time];
  const quad = new PlaneGeometry(1, 1);
  const geo = new InstancedBufferGeometry();
  geo.setIndex(quad.getIndex());
  geo.setAttribute("position", quad.getAttribute("position"));
  geo.setAttribute("uv", quad.getAttribute("uv"));
  geo.instanceCount = kind.count;
  const seeds = Float32Array.from({ length: kind.count * 3 }, () => Math.random());
  geo.setAttribute("seed", new InstancedBufferAttribute(seeds, 3));
  const specks = new Mesh(
    geo,
    new ShaderMaterial({
      vertexShader: FALL_VERTEX,
      fragmentShader: FALL_FRAGMENT,
      transparent: true,
      side: DoubleSide, // rain streaks may face either way
      depthWrite: false,
      uniforms: {
        box: { value: kind.box },
        velocity: { value: kind.velocity },
        size: { value: kind.size },
        sway: { value: kind.sway },
        opacity: { value: kind.opacity },
        pulse: { value: kind.pulse ? 1 : 0 },
        color: { value: new Color(kind.color).multiplyScalar(kind.bright ?? 1) },
        surfaceTime: air.surfaceTime,
      },
    }),
  );
  const objects = [dome, specks];
  for (const o of objects) {
    // Both follow the camera in their shaders, so their own bounds mean nothing.
    o.frustumCulled = false;
    o.layers.set(WEATHER_LAYER);
  }
  return {
    objects,
    dispose() {
      for (const o of objects) {
        o.geometry.dispose();
        o.material.dispose();
      }
    },
  };
}
