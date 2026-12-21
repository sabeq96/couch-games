import { Script } from "@couch/engine";
import type { World } from "@couch/engine";
import { Mesh, MeshBasicMaterial, PointLight, SphereGeometry, TorusGeometry } from "three";
import { BALL_R, WHITE, glow, sideColor } from "../look.ts";
import type { Side } from "../rules.ts";
import { FIELD, fromWorldX, fromWorldZ, toWorldX, toWorldZ } from "../rules.ts";

type BallParams = { bonus: boolean };

/**
 * A ball, in field units over the node's world x/z. The bonus ball (multiball) waits inactive.
 * It glows in the colour of the side that last hit it.
 */
export class Ball extends Script<BallParams> {
  static params = { bonus: false };
  vx = 0; // field units/s
  vy = 0;
  hitter: Side | null = null; // side whose paddle last touched it; null after a serve
  boosted = false; // left a paddle under the speed power-up
  owner: Side | null = null; // bonus ball: who picked up multiball; scores past the opponent
  hits = 0; // bonus ball: paddle hits so far
  active = true;

  #material = new MeshBasicMaterial({ color: glow(WHITE, 2) });
  #mesh = new Mesh(undefined, this.#material);
  // Lights stay in the scene at zero intensity when unused: adding or removing one recompiles shaders.
  #light = new PointLight(WHITE);
  #colors: Record<Side, string> = { left: WHITE, right: WHITE };
  #time = 0;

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

  /** The ball's colour: its last hitter's, white after a serve. */
  get color(): string {
    return this.hitter ? this.#colors[this.hitter] : WHITE;
  }

  build() {
    const { bonus } = this.params;
    this.#mesh.geometry = bonus
      ? new TorusGeometry(BALL_R * 0.8, BALL_R * 0.35, 10, 24)
      : new SphereGeometry(BALL_R, 24, 16);
    this.#mesh.position.y = BALL_R;
    this.#light.intensity = bonus ? 0 : 2;
    this.#light.distance = bonus ? 2 : 2.5;
    this.#light.decay = 1.2;
    this.#light.position.y = 0.25;
    this.node.add(this.#mesh, this.#light);
  }

  ready() {
    this.#colors = { left: sideColor(this.world, "left"), right: sideColor(this.world, "right") };
    this.reset();
  }

  update(dt: number) {
    this.#time += dt;
    if (this.params.bonus) {
      this.#mesh.visible = this.active;
      this.#light.intensity = this.active ? 1.2 : 0;
      this.#mesh.rotation.set(this.#time * 6, this.#time * 4, 0);
    } else {
      // Pulses at the centre while waiting to serve.
      const waiting = this.vx === 0 && this.vy === 0;
      this.#mesh.scale.setScalar(waiting ? 1 + 0.35 * Math.sin(this.#time * 10) : 1);
    }
    this.#material.color.copy(glow(this.color, 2.2));
    this.#light.color.set(this.color);
  }

  /** Back to the centre, still; the bonus ball goes inactive. */
  reset(): void {
    this.x = FIELD.width / 2;
    this.y = FIELD.height / 2;
    this.vx = 0;
    this.vy = 0;
    this.hitter = null;
    this.boosted = false;
    this.owner = null;
    this.hits = 0;
    this.active = !this.params.bonus;
  }
}

export const mainBall = (world: World): Ball => {
  const ball = world.all(Ball).find((b) => !b.params.bonus);
  if (ball === undefined) {
    throw new Error("no main Ball in the world");
  }
  return ball;
};

export const bonusBall = (world: World): Ball => {
  const ball = world.all(Ball).find((b) => b.params.bonus);
  if (ball === undefined) {
    throw new Error("no bonus Ball in the world");
  }
  return ball;
};
