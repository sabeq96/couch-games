import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
} from "three";
import type { Scene } from "three";
import { drawnAt } from "./drawn.ts";
import type { PirateEvent, PirateMatch } from "./match.ts";
import { PIRATES, ramDamage } from "./ship.ts";

/** GLSL: smooth random values, 0…1. */
const NOISE = /* glsl */ `
float hash(vec2 c) {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5);
}
float noise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(c), hash(c + vec2(1.0, 0.0)), f.x),
    mix(hash(c + vec2(0.0, 1.0)), hash(c + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`;

/** The colour of a ram by the damage it would do. */
const HEAT = ["#ffffff", "#ffc928", "#ff5a1f"].map((c) => new Color(c));
/** m the water it throws up covers, from the middle of the ship. */
const AREA = { behind: 8, ahead: 4, side: 4 };
const ON_WATER = 0.14;
/** Where a ram hits: rings shown at once, s they last, and m they grow to per damage. */
const SHOCK = { most: 6, time: 0.45, size: 2.2, perDamage: 1.3 };

/** What a ram looks like: a bow wave with streaks behind it, hotter the harder it hits, and a shock. */
export function createRamming(scene: Scene, match: PirateMatch) {
  const time = { value: 0 };
  const plane = new PlaneGeometry(AREA.behind + AREA.ahead, 2 * AREA.side)
    .rotateX(-Math.PI / 2)
    .translate((AREA.ahead - AREA.behind) / 2, 0, 0);
  const wakes = match.ships.map(() => {
    const uniforms = {
      uTime: time,
      uPower: { value: 0 },
      uHeat: { value: HEAT[0].clone() },
    };
    const material = new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uPower;
        uniform vec3 uHeat;
        varying vec2 vAt;
        ${NOISE}
        void main() {
          float side = abs(vAt.y);
          float ripple = 0.25 * (noise(vec2(vAt.y * 2.0, uTime * 9.0)) - 0.5);
          // m behind a shield that bends round the bow.
          float behind = 2.7 + 0.5 * uPower - vAt.x - 0.42 * side * side + ripple;
          float ends = 1.0 - smoothstep(2.0, 3.4, side);
          float shield = smoothstep(-0.05, 0.08, behind) * (1.0 - smoothstep(0.55, 1.05, behind));
          float second = smoothstep(1.4, 1.5, behind) * (1.0 - smoothstep(1.75, 2.1, behind));
          float glow = smoothstep(0.0, 0.2, behind) * (1.0 - smoothstep(0.8, 4.5, behind));
          float lines = smoothstep(0.48, 0.6, noise(vec2(vAt.y * 3.2, vAt.x * 0.45 + uTime * 8.0)));
          float tail = smoothstep(${(-AREA.behind).toFixed(1)}, -0.5, vAt.x) * step(vAt.x, 1.2)
            * (1.0 - smoothstep(1.3, 2.4, side));
          float alpha = max(ends * max(shield, max(0.85 * second, 0.55 * glow)), 0.85 * lines * tail);
          gl_FragColor = vec4(mix(uHeat, vec3(1.0), 0.8 * shield * (1.0 - smoothstep(0.0, 0.3, behind))), alpha * uPower);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(plane, material);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, material, uniforms };
  });

  const ring = new RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2);
  const shocks = Array.from({ length: SHOCK.most }, () => {
    const material = new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    });
    const mesh = new Mesh(ring, material);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, material, age: SHOCK.time, size: 1 };
  });
  let next = 0;

  const at = { x: 0, y: 0, heading: 0, height: 0 };
  return {
    update(events: Array<PirateEvent>, dt: number) {
      time.value += dt;
      const ease = 1 - Math.exp(-12 * dt);
      match.ships.forEach((ship, i) => {
        const { mesh, uniforms } = wakes[i];
        const { uPower, uHeat } = uniforms;
        const speed = Math.hypot(ship.vel.x, ship.vel.y);
        const want = ship.ramming ? 0.6 + 0.4 * Math.min(1, speed / PIRATES.ram.speed) : 0;
        uPower.value += (want - uPower.value) * ease;
        uHeat.value.lerp(HEAT[ship.ramming ? ramDamage(speed) - 1 : 0], ease);
        mesh.visible = uPower.value > 0.02 && ship.sunk === 0;
        if (mesh.visible) {
          drawnAt(match, ship, at);
          mesh.position.set(at.x, ON_WATER + at.height, at.y);
          mesh.rotation.y = -at.heading;
        }
      });

      for (const e of events) {
        if (e.type === "hit" && e.kind === "ram") {
          const shock = shocks[next];
          next = (next + 1) % SHOCK.most;
          shock.age = 0;
          shock.size = SHOCK.size + SHOCK.perDamage * e.damage;
          shock.material.color.copy(HEAT[e.damage - 1]);
          shock.mesh.position.set(e.pos.x, 0.6, e.pos.y);
        }
      }
      for (const shock of shocks) {
        shock.age += dt;
        const k = Math.min(1, shock.age / SHOCK.time);
        shock.mesh.visible = k < 1;
        shock.mesh.scale.setScalar(0.4 + (shock.size - 0.4) * Math.sqrt(k));
        shock.material.opacity = 1 - k * k;
      }
    },
    dispose() {
      [plane, ring].forEach((g) => g.dispose());
      [...wakes, ...shocks].forEach(({ material }) => material.dispose());
    },
  };
}
