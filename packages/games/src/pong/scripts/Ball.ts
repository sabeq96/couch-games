import { Script } from "@couch/engine";
import type { World } from "@couch/engine";
import type { Side } from "../rules.ts";
import { FIELD, fromWorldX, fromWorldZ, toWorldX, toWorldZ } from "../rules.ts";

type BallParams = { bonus: boolean };

/** A ball, in field units over the node's world x/z. The bonus ball (multiball) waits inactive. */
export class Ball extends Script<BallParams> {
  static params = { bonus: false };
  vx = 0; // field units/s
  vy = 0;
  hitter: Side | null = null; // side whose paddle last touched it; null after a serve
  boosted = false; // left a paddle under the speed power-up
  owner: Side | null = null; // bonus ball: who picked up multiball; scores past the opponent
  hits = 0; // bonus ball: paddle hits so far
  active = true;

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

  ready() {
    this.reset();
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
