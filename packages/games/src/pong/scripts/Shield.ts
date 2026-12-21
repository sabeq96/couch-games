import { Script } from "@couch/engine";
import type { Side } from "../rules.ts";

type ShieldParams = { side: Side };

/** A side's shield bar on its goal line. It only blocks while that side has the shield effect. */
export class Shield extends Script<ShieldParams> {
  static params = { side: { choice: ["left", "right"], value: "left" } };
}
