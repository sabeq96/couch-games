import { Script } from "@couch/engine";
import { Color, GridHelper } from "three";
import type { MeshBasicMaterial } from "three";
import { COURT, WHITE, basicMaterial, glow, meshNamed, sideColor } from "../look.ts";
import { FIELD, isMatchEvent } from "../rules.ts";
import { mainBall } from "./Ball.ts";
import type { Side } from "../rules.ts";

const WALL_COLOR = "#8B5CF6";

/**
 * The static court: dark floor, a grid fading into the fog, glowing walls, centre line and goal
 * lines. A wall flashes white when the main ball's vertical direction flips on its half (a wall
 * bounce, or a paddle hit that turns it), and both take the scorer's colour after a point.
 */
export class Arena extends Script {
  /** 1 right after a point, fading; the bloom follows it too. */
  pointGlow = 0;
  #pointColor = WHITE;
  #walls!: Record<"top" | "bottom", MeshBasicMaterial>;
  #wallPulse = { top: 0, bottom: 0 };
  #lastVy = 0; // the main ball's vy last frame
  #goals!: Record<Side, MeshBasicMaterial>; // goal-line strips in each player's colour
  #lines!: MeshBasicMaterial; // centre line and circle
  #tmp = new Color();

  build() {
    // Endless synthwave grid around the court.
    const grid = new GridHelper(80, 80, "#2A1E5C", "#16123A");
    grid.position.y = -0.02;
    this.node.add(grid);

    // Fine grid on the court itself.
    const courtGrid = new GridHelper(COURT.width, 20, "#1C1C3A", "#1C1C3A");
    courtGrid.scale.z = COURT.depth / COURT.width;
    courtGrid.position.y = 0.002;
    this.node.add(courtGrid);

    const material = (name: string) => basicMaterial(meshNamed(this.node, name));
    this.#lines = material("Centre circle");
    this.#walls = { top: material("Top wall"), bottom: material("Bottom wall") };
    this.#goals = { left: material("Left goal line"), right: material("Right goal line") };
  }

  ready() {
    this.#lines.color.multiplyScalar(0.6);
    for (const side of ["left", "right"] as const) {
      this.#goals[side].color.copy(glow(sideColor(this.world, side), 0.6));
    }
  }

  update(dt: number) {
    for (const event of this.world.events().filter(isMatchEvent)) {
      if (event.type === "point") {
        this.#pointColor = sideColor(this.world, event.side);
        this.pointGlow = 1;
      }
    }
    const ball = mainBall(this.world);
    const waiting = ball.vx === 0 && ball.vy === 0;
    if (!waiting && this.#lastVy !== 0 && Math.sign(ball.vy) !== Math.sign(this.#lastVy)) {
      this.#wallPulse[ball.y < FIELD.height / 2 ? "top" : "bottom"] = 1;
    }
    this.#lastVy = ball.vy;

    this.pointGlow = Math.max(0, this.pointGlow - dt * 1.5);
    for (const wall of ["top", "bottom"] as const) {
      this.#wallPulse[wall] = Math.max(0, this.#wallPulse[wall] - dt * 5);
      this.#tmp.copy(glow(WALL_COLOR, 1.4)).lerp(glow(this.#pointColor, 3), this.pointGlow);
      this.#walls[wall].color.copy(this.#tmp).lerp(glow(WHITE, 3), this.#wallPulse[wall]);
    }
  }
}
