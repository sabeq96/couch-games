import { Script } from "@couch/engine";
import type { Mesh, MeshBasicMaterial } from "three";
import { basicMaterial, glow, meshNamed, sideColor } from "../look.ts";
import type { Side } from "../rules.ts";
import { Match } from "./Match.ts";

type ShieldParams = { side: Side };

/** A side's shield bar on its goal line. It only shows and blocks while that side has the shield effect. */
export class Shield extends Script<ShieldParams> {
  static params = { side: { choice: ["left", "right"], value: "left" } };
  #mesh!: Mesh;
  #material!: MeshBasicMaterial;
  #time = 0;

  build() {
    this.#mesh = meshNamed(this.node, "Shield mesh");
    this.#material = basicMaterial(this.#mesh);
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
