import { describe, expect, it } from "vite-plus/test";
import { BALL, landing } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { COURT, isIn, sideOf } from "./court.ts";
import { NET_GAP, PLAYER, newPlayer } from "./player.ts";
import type { Player } from "./player.ts";
import {
  TOUCH,
  bump,
  bumper,
  crossed,
  noTouches,
  passTarget,
  receive,
  straightUp,
  touch,
} from "./touch.ts";

function falling(x: number, z: number, y = PLAYER.bumpHeight - 0.1): Ball {
  return { pos: { x, y, z }, vel: { x: 0, y: -1, z: 0 }, gravity: BALL.gravity, drift: 0 };
}

function at(id: string, x: number, z: number, team: Player["team"] = "left"): Player {
  return { ...newPlayer(id, team), pos: { x, z } };
}

describe("bumper", () => {
  const p = at("a", -4, 0);

  it("is a standing player under a falling ball", () => {
    expect(bumper([p], falling(-4, PLAYER.reach - 0.01), noTouches())).toBe(p);
  });

  it.each([
    ["rising", { ...falling(-4, 0), vel: { x: 0, y: 1, z: 0 } }],
    ["too high", falling(-4, 0, PLAYER.bumpHeight + 0.1)],
    ["too far to the side", falling(-4 - PLAYER.reach - 0.01, 0)],
    ["too far in depth", falling(-4, PLAYER.reach * PLAYER.deep + 0.01)],
  ])("is nobody when the ball is %s", (_, ball) => {
    expect(bumper([p], ball, noTouches())).toBeUndefined();
  });

  it("reaches further in depth than to the side", () => {
    expect(bumper([p], falling(-4, PLAYER.reach * PLAYER.deep - 0.01), noTouches())).toBe(p);
  });

  it("is a jumping player once the ball is below their raised hand", () => {
    const up: Player = { ...p, mode: "air", y: 1 };
    const under = falling(-4, 0, up.y + PLAYER.jumpPass - 0.1);
    expect(bumper([up], under, noTouches())).toBe(up);
    const over = falling(-4, 0, up.y + PLAYER.jumpPass + 0.1);
    expect(bumper([up], over, noTouches())).toBeUndefined();
    expect(bumper([up], falling(-4, 0, up.y - 0.1), noTouches())).toBeUndefined();
  });

  it("does not reach over the net", () => {
    expect(bumper([at("a", -NET_GAP, 0)], falling(0.3, 0), noTouches())).toBeUndefined();
  });

  it("never lets the same player touch twice in a row", () => {
    const touches = noTouches();
    touch(touches, p);
    expect(bumper([p], falling(-4, 0), touches)).toBeUndefined();
  });

  it("is the nearer of two team mates, in either order", () => {
    const near = at("near", -4, 0.2);
    const far = at("far", -4, -0.6);
    expect(bumper([near, far], falling(-4, 0), noTouches())).toBe(near);
    expect(bumper([far, near], falling(-4, 0), noTouches())).toBe(near);
  });
});

describe("touch count", () => {
  it("counts a side's touches and starts again over the net", () => {
    const touches = noTouches();
    touch(touches, at("a", -4, 0));
    touch(touches, at("c", -4, 1));
    expect(touches).toEqual({ team: "left", count: 2, last: "c" });
    crossed(touches);
    expect(touches).toEqual({ team: "left", count: 0, last: "c" });
    touch(touches, at("b", 4, 0, "right"));
    expect(touches).toEqual({ team: "right", count: 1, last: "b" });
  });
});

describe("passTarget", () => {
  const mate = at("c", -4, 2);

  it("is the team mate, moved by the stick", () => {
    expect(passTarget(at("a", -4, -2), mate)).toEqual({ x: -4, z: 2 });
    const nudging = { ...at("a", -4, -2), stick: { x: -1, z: -1 } };
    expect(passTarget(nudging, mate)).toEqual({ x: -4 - TOUCH.nudge, z: 2 - TOUCH.nudge });
  });

  it("stays on their own side and inside the lines", () => {
    const to = passTarget({ ...at("a", -1, 0), stick: { x: 1, z: 1 } }, at("c", -0.5, 4));
    expect(sideOf(to.x)).toBe("left");
    expect(to.x).toBeLessThanOrEqual(-NET_GAP);
    expect(Math.abs(to.z)).toBeLessThan(COURT.halfWidth);
  });
});

describe("bump", () => {
  it("sends the ball onto the target", () => {
    const ball = falling(-4, 0);
    bump(ball, { x: 4, z: 1 });
    const { x, z, time } = landing(ball);
    expect(x).toBeCloseTo(4);
    expect(z).toBeCloseTo(1);
    expect(time).toBeGreaterThanOrEqual(TOUCH.flight - 1e-9);
  });
});

/** Coming down `x`, `z` m from the player receiving. */
const coming = (x: number, z: number) => falling(-4 + x, z);

describe("receive", () => {
  const mate = at("c", -5, 2);
  const still = at("a", -4, 0);

  it("is perfect from a player right under it: high, to the team mate's side by the net", () => {
    expect(receive(still, mate, coming(TOUCH.sweet - 0.05, 0))).toEqual({
      to: { x: -TOUCH.netSpot, z: 2 },
      flight: TOUCH.perfectFlight,
      clean: true,
    });
  });

  it("is a plain pass to the team mate from a shaken player", () => {
    expect(receive(still, mate, coming(0, 0), true)).toEqual({
      to: { x: -5, z: 2 },
      flight: TOUCH.flight,
      clean: false,
    });
  });

  it("drifts past a player who is off it, and flies lower the farther off", () => {
    const off = receive(still, mate, coming(0, -0.7));
    const further = receive(still, mate, coming(0, -0.9));
    expect(off.clean).toBe(false);
    expect(off.to.x).toBeCloseTo(-5);
    expect(off.to.z).toBeLessThan(2);
    expect(further.to.z).toBeLessThan(off.to.z);
    expect(further.flight).toBeLessThan(off.flight);
    expect(further.flight).toBeGreaterThanOrEqual(TOUCH.low);
  });

  it("never drifts out over a line", () => {
    const { to } = receive(still, at("c", -7.5, 3.5), coming(-1, 1));
    expect(isIn(to.x, to.z)).toBe(true);
  });

  it("never sends a pass over the net, however far off", () => {
    expect(receive(still, at("c", -0.5, 0), coming(3, 0)).to.x).toBeLessThanOrEqual(-NET_GAP);
  });
});

describe("straightUp", () => {
  it("comes down where it was played, but never over the net", () => {
    expect(straightUp("left", { x: -3, z: 1 })).toEqual({ x: -3, z: 1 });
    expect(straightUp("right", { x: 0.1, z: -2 })).toEqual({ x: NET_GAP, z: -2 });
  });
});
