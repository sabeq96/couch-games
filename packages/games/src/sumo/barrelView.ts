import type { Group } from "three";
import { CircleGeometry, Mesh, MeshBasicMaterial } from "three";
import { BARREL } from "./barrels.ts";
import type { SumoMatch } from "./match.ts";
import { barrelGeometry, fishGeometry } from "./props.ts";
import type { Look } from "./settings.ts";
import type { Part } from "./stage.ts";
import { sceneryMaterial } from "./stageShaders.ts";
import type { Shared } from "./stageShaders.ts";

const HIGH = 1.3; // m the fish flies over the floor
const FISH_SHOWN = 4; // more than ever fly at once
// Drawn larger than they are, to be seen from the couch.
const SIZE = { barrel: 1.3, fish: 1.8 };

/** The barrels, and the fish that fly out of them. */
export function createBarrels(group: Group, match: SumoMatch, look: Look, shared: Shared): Part {
  const barrelShape = barrelGeometry();
  const barrelPaint = sceneryMaterial(look, shared);
  const barrels = Array.from({ length: BARREL.max }, () => {
    const mesh = new Mesh(barrelShape, barrelPaint);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, id: 0, grown: 0 };
  });

  const fishShape = fishGeometry();
  const fishPaint = sceneryMaterial(look, shared);
  // A shadow of its own, so anyone can see where it goes, and step aside.
  const shadowShape = new CircleGeometry(0.55, 20).rotateX(-Math.PI / 2);
  const shadowPaint = new MeshBasicMaterial({
    color: 0x00_00_00,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const fish = Array.from({ length: FISH_SHOWN }, () => {
    const body = new Mesh(fishShape, fishPaint);
    const shadow = new Mesh(shadowShape, shadowPaint);
    body.castShadow = true;
    body.scale.setScalar(SIZE.fish);
    body.visible = shadow.visible = false;
    group.add(body, shadow);
    return { body, shadow };
  });

  let clock = 0;

  return {
    update(_events, dt) {
      clock += dt;
      barrels.forEach((slot, i) => {
        const barrel = match.barrels.barrels[i];
        slot.mesh.visible = barrel !== undefined;
        if (!barrel) {
          slot.id = 0;
          return;
        }
        slot.grown = slot.id === barrel.id ? Math.min(1, slot.grown + dt / 0.35) : 0;
        slot.id = barrel.id;
        slot.mesh.position.set(barrel.pos.x, 0, barrel.pos.y);
        // Pops up, a little too far, and settles.
        const pop = slot.grown + 0.25 * Math.sin(Math.PI * slot.grown);
        slot.mesh.scale.setScalar(SIZE.barrel * Math.max(1e-3, pop));
      });
      fish.forEach(({ body, shadow }, i) => {
        const flying = match.barrels.fish[i];
        body.visible = shadow.visible = flying !== undefined;
        if (!flying) {
          return;
        }
        const { pos, vel } = flying;
        body.position.set(pos.x, HIGH, pos.y);
        // Head first, tail going.
        body.rotation.y = Math.atan2(vel.x, vel.y) + 0.3 * Math.sin(clock * 30);
        shadow.position.set(pos.x, 0.05, pos.y);
      });
    },
  };
}
