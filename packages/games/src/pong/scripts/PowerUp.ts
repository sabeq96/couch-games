import { Script } from "@couch/engine";
import type { PowerUpKind } from "../powerups.ts";
import { fromWorldX, fromWorldZ, toWorldX, toWorldZ } from "../rules.ts";

/** The court's one power-up, in field units over the node's world x/z. Inactive until spawned. */
export class PowerUp extends Script {
  kind: PowerUpKind = "speed";
  age = 0; // s since it appeared
  active = false;

  get x(): number {
    return fromWorldX(this.node.position.x);
  }
  set x(x: number) {
    this.node.position.x = toWorldX(x);
  }
  get y(): number {
    return fromWorldZ(this.node.position.z);
  }
  set y(y: number) {
    this.node.position.z = toWorldZ(y);
  }
}
