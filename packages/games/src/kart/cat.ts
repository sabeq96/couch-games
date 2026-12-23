// The cat by the road: its shadow grows where it will land, then it jumps onto the road and on to
// the other side.
import { CircleGeometry, Mesh, MeshBasicMaterial } from "three";
import type { Scene } from "three";
import { mergeModel } from "../home/model.ts";
import { toyMaterial } from "../look.ts";
import { SHADOW } from "./mesh.ts";
import { MODELS } from "./models.ts";
import { CAT } from "./race.ts";
import type { Race } from "./race.ts";
import type { Air } from "./shader.ts";
import { RIM, shade } from "./shader.ts";
import { roadHeight } from "./terrain.ts";
import { FENCE, POUNCE, offset } from "./track.ts";

/** m from the middle of the road to where it sits, and to where it lands. */
const SITS = FENCE.offset + 9;
const LANDS = 3.5;
/** How big it is, and how high over the road its jumps go (m). */
const SIZE = 1.5;
const HIGH = 9;

export interface Cat {
  update(dt: number): void;
  dispose(): void;
}

/** A model turned so its front faces local +x, as heading 0. */
const pose = (name: "cat" | "cat_leap") => mergeModel(MODELS.get(name)).rotateY(Math.PI / 2);

export function createCat(scene: Scene, race: Race, air: Air): Cat {
  const fur = shade(toyMaterial({ vertexColors: true }), air, "cat", { light: RIM });
  const sitting = pose("cat");
  const leaping = pose("cat_leap");
  const cat = new Mesh(sitting, fur);
  cat.castShadow = true;
  cat.receiveShadow = true;
  cat.layers.enable(SHADOW.moving);

  const dark = new MeshBasicMaterial({
    color: "#2a1a14",
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  const disc = new CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  const shadow = new Mesh(disc, dark);
  scene.add(cat, shadow);

  const deck = roadHeight(POUNCE.along);
  const { heading } = offset(POUNCE.along, 0);
  /** Rule heading straight across the road, toward the side away from `side`. */
  const across = (side: number) => heading - (side * Math.PI) / 2;

  /** Puts it `lateral` m off the middle, `up` m over the road, looking along `facing`. */
  const put = (lateral: number, up: number, facing: number) => {
    const { pos } = offset(POUNCE.along, lateral);
    cat.position.set(pos.x, deck + up, pos.y);
    cat.rotation.y = -facing;
  };
  cat.scale.setScalar(SIZE);

  return {
    update() {
      const { phase, left, side } = race.cat;
      shadow.visible = phase === "warn";
      cat.geometry = sitting;
      cat.scale.y = SIZE;
      if (phase === "rest") {
        put(side * SITS, 0, across(side));
      } else if (phase === "warn") {
        // It crouches lower as it gets ready.
        const full = 1 - left / CAT.warn;
        cat.scale.y = SIZE * (1 - 0.25 * full);
        put(side * SITS, 0, across(side));
        const { pos } = offset(POUNCE.along, side * LANDS);
        shadow.position.set(pos.x, deck + 0.12, pos.y);
        shadow.scale.setScalar(5 * (0.25 + 0.75 * full));
      } else {
        const t = CAT.out - left;
        const onward = t > CAT.out - CAT.leap;
        if (t < CAT.leap || onward) {
          const q = onward ? (t - (CAT.out - CAT.leap)) / CAT.leap : t / CAT.leap;
          const [from, to] = onward ? [side * LANDS, -side * SITS] : [side * SITS, side * LANDS];
          cat.geometry = leaping;
          put(from + (to - from) * q, Math.sin(Math.PI * q) * HIGH, across(side));
        } else {
          put(side * LANDS, 0, across(side));
        }
      }
    },
    dispose() {
      scene.remove(cat, shadow);
      for (const x of [sitting, leaping, disc, fur, dark]) {
        x.dispose();
      }
    },
  };
}
