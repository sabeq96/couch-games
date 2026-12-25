import { describe, expect, it } from "vite-plus/test";
import { BALL } from "./ball.ts";
import { COURT } from "./court.ts";
import type { Team } from "./court.ts";
import { jump, NET_GAP, newPlayer, PLAYER, STILL_STICK, stepPlayer } from "./player.ts";
import type { Player } from "./player.ts";

const DT = 1 / 120;

function run(p: Player, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    stepPlayer(p, DT);
  }
}

describe("player", () => {
  it.each(["left", "right"] as Array<Team>)("starts on the %s side", (team) => {
    const p = newPlayer("a", team);
    expect(Math.sign(p.pos.x)).toBe(team === "left" ? -1 : 1);
    expect(p.mode).toBe("stand");
    expect(p.y).toBe(0);
  });

  it("walks where the stick points", () => {
    const p = newPlayer("a", "left");
    const x = p.pos.x;
    p.stick = { x: 0, z: 1 };
    run(p, 0.5);
    expect(p.pos.z).toBeCloseTo(PLAYER.speed * 0.5, 6);
    expect(p.pos.x).toBe(x);
  });

  it.each([
    ["left", -1],
    ["right", 1],
  ] as Array<[Team, number]>)("keeps the %s team on its side and near the court", (team, side) => {
    const p = newPlayer("a", team);
    p.stick = { x: -side, z: 1 };
    run(p, 10);
    expect(p.pos.x).toBeCloseTo(side * NET_GAP, 6);
    expect(p.pos.z).toBe(COURT.halfWidth + COURT.chase);
    p.stick = { x: side, z: -1 };
    run(p, 10);
    expect(p.pos.x).toBe(side * (COURT.halfLength + COURT.chase));
    expect(p.pos.z).toBe(-COURT.halfWidth - COURT.chase);
  });

  it("jumps and comes down again", () => {
    const p = newPlayer("a", "left");
    const air = (2 * PLAYER.jump) / BALL.gravity;
    expect(jump(p)).toBe(true);
    expect(p.mode).toBe("air");
    run(p, air / 2);
    expect(p.y).toBeCloseTo(PLAYER.jump ** 2 / (2 * BALL.gravity), 2);
    run(p, air / 2 - 2 * DT);
    expect(p.mode).toBe("air");
    run(p, 3 * DT);
    expect(p.mode).toBe("stand");
    expect(p.y).toBe(0);
    expect(p.vy).toBe(0);
    expect(p.modeFor).toBeLessThan(2 * DT);
  });

  it("jumps only from standing", () => {
    for (const mode of ["air", "dive", "down"] as const) {
      const p = newPlayer("a", "left");
      p.mode = mode;
      expect(jump(p)).toBe(false);
      expect(p.vy).toBe(0);
    }
  });

  it("can be steered in the air, only slower", () => {
    const p = newPlayer("a", "left");
    jump(p);
    p.stick = { x: 0, z: -1 };
    run(p, 0.2);
    expect(p.pos.z).toBeCloseTo(-PLAYER.airSpeed * 0.2, 6);
  });

  it.each(["dive", "down"] as const)("does not walk while %s", (mode) => {
    const p = newPlayer("a", "left");
    const before = { ...p.pos };
    p.mode = mode;
    p.stick = { x: 1, z: 1 };
    run(p, 0.2);
    expect(p.pos).toEqual(before);
    expect(p.modeFor).toBeCloseTo(0.2, 6);
  });

  it("counts standing still only with the stick all but at rest", () => {
    const p = newPlayer("a", "left");
    p.stick = { x: STILL_STICK * 0.7, z: STILL_STICK * 0.7 };
    run(p, 0.5);
    expect(p.stillFor).toBeCloseTo(0.5, 6);
    p.stick = { x: STILL_STICK, z: 0 };
    run(p, DT);
    expect(p.stillFor).toBe(0);
  });

  it("is not standing still in the air", () => {
    const p = newPlayer("a", "left");
    run(p, 0.5);
    jump(p);
    run(p, 0.2);
    expect(p.stillFor).toBe(0);
  });
});
