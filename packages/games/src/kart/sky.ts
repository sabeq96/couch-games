// What falls through the air of the yard: rain or snow, and fireflies on a dry night.
import {
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";
import type { Conditions } from "../home/conditions.ts";
import type { Air } from "./shader.ts";

/** Camera layer of the rain and snow: the chase cameras see it, the overview doesn't. */
export const WEATHER_LAYER = 1;

/** Specks wrapped into a box around whichever camera is drawing, so every view is full of them. */
const VERTEX = /* glsl */ `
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

const FRAGMENT = /* glsl */ `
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
  count: 3000,
  box: new Vector3(40, 20, 40),
  velocity: new Vector3(1.2, -2.6, 0.6),
  size: new Vector2(0.11, 0.11),
  sway: 0.6,
  opacity: 0.9,
  color: "#f4f8ff",
};
const FIREFLIES: Specks = {
  count: 220,
  box: new Vector3(44, 13, 44),
  velocity: new Vector3(0.12, 0.05, 0.08),
  size: new Vector2(0.11, 0.11),
  sway: 1.4,
  opacity: 0.9,
  color: "#e4ff7a",
  pulse: true,
};

function specksOf({ time, weather }: Conditions): Specks | null {
  if (weather === "rain") {
    return RAIN;
  }
  if (weather === "snow") {
    return SNOW;
  }
  return time === "night" ? FIREFLIES : null;
}

/** The specks in the air as one mesh, or null on a still, dry day. */
export function buildSpecks(conditions: Conditions, air: Air) {
  const kind = specksOf(conditions);
  if (!kind) {
    return null;
  }
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("uv", quad.getAttribute("uv"));
  geometry.instanceCount = kind.count;
  const seeds = Float32Array.from({ length: kind.count * 3 }, () => Math.random());
  geometry.setAttribute("seed", new InstancedBufferAttribute(seeds, 3));
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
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
      color: { value: new Color(kind.color) },
      surfaceTime: air.surfaceTime,
    },
  });
  const mesh = new Mesh(geometry, material);
  // It follows the camera in its shader, so its own bounds mean nothing.
  mesh.frustumCulled = false;
  mesh.layers.set(WEATHER_LAYER);
  return mesh;
}
