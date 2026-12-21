import { Script } from "@couch/engine";
import type { Side } from "../rules.ts";
import { FIELD, fromWorldZ, toWorldZ } from "../rules.ts";

type PaddleParams = { side: Side };

/** A player's paddle. Field y is the node's world z. */
export class Paddle extends Script<PaddleParams> {
  static params = { side: { choice: ["left", "right"], value: "left" } };
  target = FIELD.height / 2; // field y the paddle eases toward

  get y(): number {
    return fromWorldZ(this.node.position.z);
  }
  set y(y: number) {
    this.node.position.z = toWorldZ(y);
  }
}
