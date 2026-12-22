import type { Group } from "three";
import { CircleGeometry, Mesh, MeshBasicMaterial } from "three";
import { toyMaterial } from "../look.ts";
import { mergeModel } from "../yard/model.ts";
import { TIN } from "./tins.ts";
import { onFloor } from "./floor.ts";
import type { SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import type { Part, Pull } from "./stage.ts";

const HIGH = 1.3; // m the anchovy flies over the floor
const ANCHOVIES_SHOWN = 4; // more than ever fly at once
// Drawn larger than they are, to be seen from the couch.
const SIZE = { tin: 1.6, anchovy: 2 };

/** The anchovy tins, and the anchovies that fly out of them. */
export function createTins(group: Group, match: SumoMatch, pull: Pull): Part {
  const tinShape = mergeModel(MODELS.get("anchovy_tin"));
  const tinPaint = toyMaterial({ vertexColors: true });
  const tins = Array.from({ length: TIN.max }, () => {
    const mesh = new Mesh(tinShape, tinPaint);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    group.add(mesh);
    return { mesh, id: 0, grown: 0, x: 0, z: 0 };
  });

  const anchovyShape = mergeModel(MODELS.get("anchovy"));
  const anchovyPaint = toyMaterial({ vertexColors: true });
  // A shadow of its own, so anyone can see where it goes, and step aside.
  const shadowShape = new CircleGeometry(0.55, 20).rotateX(-Math.PI / 2);
  const shadowPaint = new MeshBasicMaterial({
    color: 0x00_00_00,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const anchovies = Array.from({ length: ANCHOVIES_SHOWN }, () => {
    const body = new Mesh(anchovyShape, anchovyPaint);
    const shadow = new Mesh(shadowShape, shadowPaint);
    body.castShadow = true;
    body.scale.setScalar(SIZE.anchovy);
    body.visible = shadow.visible = false;
    group.add(body, shadow);
    return { body, shadow };
  });

  let clock = 0;

  return {
    update(_events, dt) {
      clock += dt;
      for (const tin of match.tins.tins) {
        if (!tins.some((s) => s.id === tin.id)) {
          const free = tins.find((s) => s.id === 0);
          if (free) {
            Object.assign(free, { id: tin.id, grown: 0, x: tin.pos.x, z: tin.pos.y });
          }
        }
      }
      for (const slot of tins) {
        const tin = match.tins.tins.find((b) => b.id === slot.id);
        // One on the slice has left the match, and goes off with the slice.
        const taken =
          !tin && match.sliced && slot.id > 0 && !onFloor({ x: slot.x, y: slot.z }, true);
        if (taken && !pull.gone) {
          slot.mesh.position.set(slot.x + pull.x, pull.y, slot.z);
          continue;
        }
        slot.mesh.visible = tin !== undefined;
        if (!tin) {
          slot.id = 0;
          continue;
        }
        slot.grown = Math.min(1, slot.grown + dt / 0.35);
        slot.mesh.position.set(tin.pos.x, 0, tin.pos.y);
        // Pops up, a little too far, and settles.
        const pop = slot.grown + 0.25 * Math.sin(Math.PI * slot.grown);
        slot.mesh.scale.setScalar(SIZE.tin * Math.max(1e-3, pop));
      }
      anchovies.forEach(({ body, shadow }, i) => {
        const flying = match.tins.anchovies[i];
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
