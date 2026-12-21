import { Script } from "@couch/engine";
import { BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments, PointLight } from "three";
import type { Mesh, MeshStandardMaterial } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { NO_COLOR } from "../../colors.ts";
import { PADDLE_TALL, WHITE, glow, meshNamed, sideColor, standardMaterial } from "../look.ts";
import type { Side } from "../rules.ts";
import {
  FIELD,
  isMatchEvent,
  PADDLE,
  S,
  fromWorldZ,
  other,
  paddleHeight,
  toWorldZ,
} from "../rules.ts";
import { Match } from "./Match.ts";

type PaddleParams = { side: Side };

/** A player's paddle: a glowing bar with its own light. Field y is the node's world z. */
export class Paddle extends Script<PaddleParams> {
  static params = { side: { choice: ["left", "right"], value: "left" } };
  target = FIELD.height / 2; // field y the paddle eases toward

  // One geometry per paddle height (big / small power-ups).
  #geometries = new Map<number, RoundedBoxGeometry>();
  #mesh!: Mesh; // placed in the scene as a plain box; rounded in ready()
  #material!: MeshStandardMaterial;
  #light = new PointLight(NO_COLOR, 2.5, 3.5, 1.2);
  // White outline while a power-up changes this paddle or its hits.
  #auraMaterial = new LineBasicMaterial({ color: glow(WHITE, 1.6), transparent: true });
  #aura = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), this.#auraMaterial);
  #pulse = 0; // 1 right after a hit, fading
  #time = 0;

  get y(): number {
    return fromWorldZ(this.node.position.z);
  }
  set y(y: number) {
    this.node.position.z = toWorldZ(y);
  }

  build() {
    this.#mesh = meshNamed(this.node, "Paddle mesh");
    this.#material = standardMaterial(this.#mesh);
    this.#light.position.set(this.params.side === "left" ? 0.25 : -0.25, 0.35, 0);
    this.#aura.position.y = PADDLE_TALL / 2;
    this.#aura.visible = false;
    this.node.add(this.#light, this.#aura);
  }

  ready() {
    this.#mesh.geometry = this.#geometry(PADDLE.height);
    this.#paint(sideColor(this.world, this.params.side));
  }

  update(dt: number) {
    const { side } = this.params;
    for (const event of this.world.events().filter(isMatchEvent)) {
      if (event.type === "hit" && event.side === side) {
        this.#pulse = 1;
      }
    }
    this.#time += dt;
    const { effects } = this.world.first(Match);
    const h = paddleHeight(effects, side);
    this.#mesh.geometry = this.#geometry(h);
    this.#pulse = Math.max(0, this.#pulse - dt * 4);
    this.#material.emissiveIntensity = 2.2 + 3 * this.#pulse;
    this.#mesh.scale.x = 1 + 0.6 * this.#pulse;
    this.#light.intensity = 2.5 + 4 * this.#pulse;

    const own = effects[side];
    this.#aura.visible =
      own.big !== undefined || own.speed !== undefined || effects[other(side)].small !== undefined;
    this.#aura.scale.set(PADDLE.width * S + 0.08, PADDLE_TALL + 0.08, h * S + 0.08);
    this.#auraMaterial.opacity = 0.6 + 0.4 * Math.sin(this.#time * 8);
  }

  destroy() {
    for (const g of this.#geometries.values()) {
      g.dispose();
    }
  }

  #paint(color: string) {
    this.#material.color.set(color).multiplyScalar(0.3);
    this.#material.emissive.set(color);
    this.#light.color.set(color);
  }

  #geometry(height: number): RoundedBoxGeometry {
    let g = this.#geometries.get(height);
    if (!g) {
      g = new RoundedBoxGeometry(PADDLE.width * S, PADDLE_TALL, height * S, 3, 0.05);
      this.#geometries.set(height, g);
    }
    return g;
  }
}
