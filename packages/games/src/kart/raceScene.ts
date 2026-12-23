import { Scene } from "three";
import type { Conditions } from "../home/conditions.ts";
import type { Actors } from "./actors.ts";
import { createActors } from "./actors.ts";
import { createCatPaw } from "./cat.ts";
import { createEffects } from "./effects.ts";
import type { Picture } from "./picture.ts";
import { createPicture } from "./picture.ts";
import type { Race, RaceEvent } from "./race.ts";
import { createSkids } from "./skids.ts";
import type { World } from "./world.ts";
import { buildWorld } from "./world.ts";

export interface RaceScene {
  picture: Picture;
  world: World;
  /** Moves everything drawn on by `dt` seconds and returns how each kart stands. */
  update(events: Array<RaceEvent>, dt: number): ReturnType<Actors["sync"]>;
  dispose(): void;
}

/** Everything drawn of a race: the world, the karts and their effects. No cameras and no HUD. */
export function createRaceScene(
  container: HTMLElement,
  race: Race,
  colors: Array<string>,
  conditions: Conditions,
): RaceScene {
  const scene = new Scene();
  const picture = createPicture(container, scene);
  const world = buildWorld(scene, conditions);
  const actors = createActors(scene, race, colors, conditions.time, world.air);
  const effects = createEffects(scene, race, conditions, world.air);
  const skids = createSkids(scene, race);
  const paw = createCatPaw(scene, race, world.air);
  return {
    picture,
    world,
    update(events, dt) {
      const poses = actors.sync(dt);
      effects.update(events, poses, dt);
      skids.update(poses.map((p) => p.lift));
      paw.update(dt);
      world.update(dt);
      return poses;
    },
    dispose() {
      actors.dispose();
      effects.dispose();
      skids.dispose();
      paw.dispose();
      world.dispose();
      picture.dispose();
    },
  };
}
