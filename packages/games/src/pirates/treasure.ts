import { Color, CylinderGeometry, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Scene } from "three";
import { CHESTS } from "./chests.ts";
import { drawnAt } from "./drawn.ts";
import type { PirateMatch } from "./match.ts";

/** m: the light round a loose chest, round a ship with treasure, and what each point adds to that. */
const HALO = { loose: 1.9, ship: 3.5, perPoint: 0.28 };
const BEAM = { radius: 1.5, height: 10 };
const ON_WATER = 0.1;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Light on whatever has treasure: golden rays turning on the water, and over ships a beam in their
 * colour, as chests hide the sails.
 */
export function createTreasureLight(
  scene: Scene,
  match: PirateMatch,
  colors: Record<string, string>,
) {
  const uniforms = { uTime: { value: 0 }, uGold: { value: new Color("#ffb300") } };
  const rays = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uGold;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float turn = atan(p.y, p.x);
        float star = smoothstep(-0.1, 0.25, sin(turn * 9.0 + uTime * 1.4));
        float reach = 0.86 + 0.1 * sin(uTime * 4.0);
        float fade = 1.0 - smoothstep(0.35, reach, r);
        float glow = 1.0 - smoothstep(0.1, 0.75, r);
        float alpha = max(0.85 * star * fade, 0.8 * glow);
        gl_FragColor = vec4(mix(uGold, vec3(1.0, 0.93, 0.55), glow * 0.7), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const lights = match.ships.map(
    ({ id }) =>
      new ShaderMaterial({
        uniforms: { uTime: uniforms.uTime, uColor: { value: new Color(colors[id]) } },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        vertexShader: VERTEX,
        fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float streak = 0.6 + 0.4 * sin(vUv.x * 37.7 + uTime * 1.7) * sin(vUv.x * 62.8 - uTime * 2.3);
        float up = 1.0 - vUv.y;
        // Starts over the sails, to leave the ship visible.
        gl_FragColor = vec4(uColor, 0.95 * streak * up * smoothstep(0.18, 0.4, vUv.y));
        #include <colorspace_fragment>
      }`,
      }),
  );
  const disc = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const tube = new CylinderGeometry(BEAM.radius * 1.3, BEAM.radius, BEAM.height, 28, 1, true);
  tube.translate(0, BEAM.height / 2, 0);
  const add = (geometry: PlaneGeometry | CylinderGeometry, material: ShaderMaterial) => {
    const mesh = new Mesh(geometry, material);
    scene.add(mesh);
    return mesh;
  };
  const ships = lights.map((light) => ({ halo: add(disc, rays), beam: add(tube, light) }));
  const loose = match.chests.map(() => add(disc, rays));

  const at = { x: 0, y: 0, heading: 0, height: 0 };
  return {
    update(dt: number) {
      uniforms.uTime.value += dt;
      match.ships.forEach((ship, i) => {
        const { halo, beam } = ships[i];
        const points = match.chests.reduce(
          (sum, c) => sum + (c.holder === ship.id ? CHESTS[c.kind].points : 0),
          0,
        );
        halo.visible = beam.visible = points > 0;
        if (points > 0) {
          drawnAt(match, ship, at);
          halo.position.set(at.x, ON_WATER + at.height, at.y);
          halo.scale.setScalar(HALO.ship + HALO.perPoint * points);
          beam.position.copy(halo.position);
        }
      });
      match.chests.forEach((chest, i) => {
        loose[i].visible = chest.holder === null;
        // While it still flies, where it will land.
        loose[i].position.set(chest.pos.x, ON_WATER, chest.pos.y);
        loose[i].scale.setScalar(HALO.loose);
      });
    },
    dispose() {
      [disc, tube].forEach((g) => g.dispose());
      [rays, ...lights].forEach((m) => m.dispose());
    },
  };
}
