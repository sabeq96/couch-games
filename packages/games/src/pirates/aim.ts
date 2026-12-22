import { Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Scene } from "three";
import { drawnAt } from "./drawn.ts";
import type { PirateMatch } from "./match.ts";
import { PIRATES, fireAngle } from "./ship.ts";

/** m: the arrow on the water, from the side of the ship; `room` = round it for its white edge. */
const ARROW = { length: 5.5, head: 1.7, wide: 1.05, edge: 0.16, room: 0.4 };
const ON_WATER = 0.16;

/**
 * While a ship aims: an arrow out of its side, the way its cork will go. It says nothing of what the
 * cork would hit, and fills up while the ship reloads.
 */
export function createAim(scene: Scene, match: PirateMatch, colors: Record<string, string>) {
  const { length, head, wide, edge, room } = ARROW;
  const plane = new PlaneGeometry(length + 2 * room, 2 * (wide + room))
    .rotateX(-Math.PI / 2)
    .translate(length / 2, 0, 0);
  const arrows = match.ships.map(({ id }) => {
    const uniforms = { uColor: { value: new Color(colors[id]) }, uReady: { value: 1 } };
    const material = new ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uReady;
        varying vec2 vAt;
        const float NECK = ${(length - head).toFixed(2)};
        // How much of this pixel is in the arrow, made \`more\` m thicker.
        float arrow(float more) {
          float side = abs(vAt.y);
          float soft = max(fwidth(vAt.x), fwidth(vAt.y));
          float shaft = min(mix(0.2, 0.42, vAt.x / NECK) + more - side, NECK + 0.1 - vAt.x);
          float slope = ${(wide / head).toFixed(3)};
          float tip = (slope * (${length.toFixed(2)} - vAt.x) - side) / sqrt(1.0 + slope * slope) + more;
          float point = min(tip, vAt.x - NECK + more);
          return smoothstep(-soft, soft, max(shaft, point));
        }
        void main() {
          float inner = arrow(0.0);
          float filled = step(vAt.x, uReady * ${length.toFixed(2)});
          vec3 color = mix(vec3(1.0), uColor, inner * filled);
          // Comes out of the ship softly; see-through where it is not filled yet.
          float alpha = arrow(${edge.toFixed(2)}) * smoothstep(0.0, 1.2, vAt.x);
          gl_FragColor = vec4(color, alpha * mix(0.95, 0.35, inner * (1.0 - filled)));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(plane, material);
    mesh.renderOrder = 9; // over the ships, under their health
    scene.add(mesh);
    return { mesh, material, uniforms };
  });

  const at = { x: 0, y: 0, heading: 0, height: 0 };
  return {
    update() {
      match.ships.forEach((ship, i) => {
        const { mesh, uniforms } = arrows[i];
        mesh.visible = ship.aiming;
        if (ship.aiming) {
          const angle = fireAngle(ship, match.nearest(ship));
          drawnAt(match, ship, at);
          mesh.position.set(
            at.x + Math.cos(angle) * PIRATES.radius,
            ON_WATER + at.height,
            at.y + Math.sin(angle) * PIRATES.radius,
          );
          mesh.rotation.y = -angle;
          uniforms.uReady.value = 1 - ship.reload / PIRATES.shot.reload;
        }
      });
    },
    dispose() {
      plane.dispose();
      arrows.forEach(({ material }) => material.dispose());
    },
  };
}
