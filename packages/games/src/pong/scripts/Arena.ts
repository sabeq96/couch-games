import { Script } from "@couch/engine";
import {
  BoxGeometry,
  Color,
  GridHelper,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
} from "three";
import { NO_COLOR } from "../../colors.ts";
import { COURT, WHITE, glow, sideColor } from "../look.ts";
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
  #walls = {
    top: new MeshBasicMaterial({ color: glow(WALL_COLOR, 1.4) }),
    bottom: new MeshBasicMaterial({ color: glow(WALL_COLOR, 1.4) }),
  };
  #wallPulse = { top: 0, bottom: 0 };
  #lastVy = 0; // the main ball's vy last frame
  // Goal-line strips in each player's colour.
  #goals: Record<Side, MeshBasicMaterial> = {
    left: new MeshBasicMaterial({ color: glow(NO_COLOR, 0.6) }),
    right: new MeshBasicMaterial({ color: glow(NO_COLOR, 0.6) }),
  };
  #tmp = new Color();

  build() {
    const floor = new Mesh(
      new PlaneGeometry(COURT.width, COURT.depth),
      new MeshStandardMaterial({ color: "#0B0B1A", roughness: 0.35, metalness: 0.7 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.node.add(floor);

    // Endless synthwave grid around the court.
    const grid = new GridHelper(80, 80, "#2A1E5C", "#16123A");
    grid.position.y = -0.02;
    this.node.add(grid);

    // Fine grid on the court itself.
    const courtGrid = new GridHelper(COURT.width, 20, "#1C1C3A", "#1C1C3A");
    courtGrid.scale.z = COURT.depth / COURT.width;
    courtGrid.position.y = 0.002;
    this.node.add(courtGrid);

    // Centre line, dashed, and the centre circle.
    const lineMaterial = new MeshBasicMaterial({ color: glow(WHITE, 0.6) });
    const dash = new BoxGeometry(0.04, 0.01, 0.16);
    for (let z = -COURT.depth / 2 + 0.12; z < COURT.depth / 2; z += 0.3) {
      const piece = new Mesh(dash, lineMaterial);
      piece.position.set(0, 0.005, z + 0.08);
      this.node.add(piece);
    }
    const circle = new Mesh(new RingGeometry(0.72, 0.76, 64), lineMaterial);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.005;
    this.node.add(circle);

    // Glowing walls along the top and bottom edges, slightly outside the field so the ball touches them.
    const wallGeometry = new BoxGeometry(COURT.width + 0.24, 0.14, 0.06);
    const top = new Mesh(wallGeometry, this.#walls.top);
    top.position.set(0, 0.07, -COURT.depth / 2 - 0.03);
    const bottom = new Mesh(wallGeometry, this.#walls.bottom);
    bottom.position.set(0, 0.07, COURT.depth / 2 + 0.03);
    this.node.add(top, bottom);

    const goalGeometry = new BoxGeometry(0.03, 0.01, COURT.depth);
    for (const side of ["left", "right"] as const) {
      const goal = new Mesh(goalGeometry, this.#goals[side]);
      goal.position.set(((side === "left" ? -1 : 1) * COURT.width) / 2, 0.005, 0);
      this.node.add(goal);
    }
  }

  ready() {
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
