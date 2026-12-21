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
import type { Conditions } from "./conditions.ts";

/** Camera layer of the sky and the rain: the chase cameras see it, the overview doesn't. */
export const WEATHER_LAYER = 1;

export interface WeatherView {
  objects: Array<Object3D>;
  update(dt: number): void;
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
  uniform vec3 horizon;
  uniform vec3 zenith;
  uniform vec3 cloud;
  uniform vec3 shade;
  uniform float cover;
  uniform float time;
  varying vec3 vDir;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += amp * noise(p);
      p = p * 2.03 + 17.0;
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, up));
    // Clouds on a flat layer overhead: they shrink and crowd toward the horizon.
    vec2 p = dir.xz / (up + 0.12) * 1.3 + vec2(time * 0.02, time * 0.008);
    float n = fbm(p);
    float mask = smoothstep(1.0 - cover, 1.18 - cover, n) * smoothstep(0.015, 0.12, up);
    float thick = smoothstep(1.05 - cover, 1.4 - cover, fbm(p + vec2(0.12, 0.08)));
    col = mix(col, mix(cloud, shade, thick), mask * 0.92);
    gl_FragColor = vec4(col, 1.0);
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
  uniform float time;
  varying vec2 vUv;
  varying float vFade;
  void main() {
    vUv = uv;
    vec3 p = seed * box + velocity * time * (0.8 + 0.4 * seed.x);
    p.xz += sway * vec2(sin(time * 1.3 + seed.y * 40.0), cos(time * 1.1 + seed.z * 40.0));
    vec3 rel = mod(p - cameraPosition, box) - 0.5 * box;
    vec3 along = normalize(velocity);
    vec3 across = normalize(cross(along, rel));
    vec3 tall = sway > 0.0 ? normalize(cross(across, rel)) : along;
    float d = length(rel);
    vFade = smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(0.35 * box.x, 0.5 * box.x, d));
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
    #include <colorspace_fragment>
  }
`;

const RAIN = {
  count: 3500,
  box: new Vector3(36, 18, 36),
  velocity: new Vector3(3, -26, 1.5),
  size: new Vector2(0.03, 0.9),
  sway: 0,
  opacity: 0.45,
};
const SNOW = {
  count: 3500,
  box: new Vector3(40, 20, 40),
  velocity: new Vector3(1.2, -2.6, 0.6),
  size: new Vector2(0.11, 0.11),
  sway: 0.6,
  opacity: 0.9,
};

const COVER = { clear: 0.5, overcast: 0.72, wet: 0.8 };

/** Drifting clouds over a sky that meets the fog at the horizon, and rain or snow when wet. */
export function buildWeather(
  { setting, time, weather }: Conditions,
  sky: { horizon: Color; zenith: Color },
): WeatherView {
  const night = time === "night";
  const clock = { value: 0 };
  const grey = weather !== "clear";
  const cloud = new Color(night ? "#39436b" : grey ? "#c3cad2" : "#ffffff");
  const shade = new Color(night ? "#1a2040" : grey ? "#8a949f" : "#c9d6e2");
  const dome = new Mesh(
    new SphereGeometry(1, 24, 16),
    new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false,
      uniforms: {
        horizon: { value: sky.horizon },
        zenith: { value: sky.zenith },
        cloud: { value: cloud },
        shade: { value: shade },
        cover: { value: COVER[weather] },
        time: clock,
      },
    }),
  );
  // Last of the solid things: only where nothing else covers the sky.
  dome.renderOrder = 2;
  const objects: Array<Mesh<SphereGeometry | InstancedBufferGeometry, ShaderMaterial>> = [dome];

  if (weather === "wet") {
    const kind = setting === "snow" ? SNOW : RAIN;
    const quad = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.setIndex(quad.getIndex());
    geo.setAttribute("position", quad.getAttribute("position"));
    geo.setAttribute("uv", quad.getAttribute("uv"));
    geo.instanceCount = kind.count;
    const seeds = Float32Array.from({ length: kind.count * 3 }, () => Math.random());
    geo.setAttribute("seed", new InstancedBufferAttribute(seeds, 3));
    objects.push(
      new Mesh(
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
            color: { value: new Color(night ? "#8fa3d8" : "#e4eef8") },
            time: clock,
          },
        }),
      ),
    );
  }
  for (const o of objects) {
    // Both follow the camera in their shaders, so their own bounds mean nothing.
    o.frustumCulled = false;
    o.layers.set(WEATHER_LAYER);
  }
  return {
    objects,
    update(dt) {
      clock.value += dt;
    },
    dispose() {
      for (const o of objects) {
        o.geometry.dispose();
        o.material.dispose();
      }
    },
  };
}
