import { describe, expect, it } from "vite-plus/test";
import { drawnBall, drawnPlayer } from "./drawn.ts";
import { MATCH, VolleyMatch } from "./match.ts";

describe("drawing between steps", () => {
  it("blends the last two steps", () => {
    const match = new VolleyMatch(["a", "b"]);
    match.input("b", { stick: { x: 1, y: 0 } });
    match.update(MATCH.step * 1.5);
    const [from, to] = [match.before.players[1].x, match.players[1].pos.x];
    expect(to).toBeGreaterThan(from);
    expect(drawnPlayer(match, 1, { x: 0, y: 0, z: 0 }).x).toBeCloseTo((from + to) / 2);
    expect(drawnBall(match, { x: 0, y: 0, z: 0 })).toEqual(match.ball.pos);
  });
});
