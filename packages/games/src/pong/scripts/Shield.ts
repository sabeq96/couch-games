import { Script } from "@couch/engine";
import { AdditiveBlending, BoxGeometry, Mesh, MeshBasicMaterial } from "three";
import { NO_COLOR } from "../../colors.ts";
import { glow, sideColor } from "../look.ts";
import type { Side } from "../rules.ts";
import { S, SHIELD } from "../rules.ts";
import { Match } from "./Match.ts";

type ShieldParams = { side: Side };

/** A side's shield bar on its goal line. It only shows and blocks while that side has the shield effect. */
export class Shield extends Script<ShieldParams> {
  static params = { side: { choice: ["left", "right"], value: "left" } };
  #material = new MeshBasicMaterial({
    color: glow(NO_COLOR, 1.6),
    transparent: true,
    opacity: 0.7,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  #mesh = new Mesh(new BoxGeometry(SHIELD.width * S, 0.24, SHIELD.height * S), this.#material);
  #time = 0;

  build() {
    this.#mesh.position.y = 0.12;
    this.node.add(this.#mesh);
  }

  ready() {
    this.#material.color.copy(glow(sideColor(this.world, this.params.side), 1.6));
  }

  update(dt: number) {
    this.#time += dt;
    this.#mesh.visible = this.world.first(Match).effects[this.params.side].shield !== undefined;
    this.#material.opacity = 0.55 + 0.2 * Math.sin(this.#time * 14);
  }
}
