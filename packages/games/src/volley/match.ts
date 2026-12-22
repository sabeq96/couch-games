import type { GameResult } from "../types.ts";
import { BALL, clearingTime, launch, stepBall } from "./ball.ts";
import type { Ball, Vec3 } from "./ball.ts";
import { isIn, serveSpot, sideOf, startSpot } from "./court.ts";
import type { Team } from "./court.ts";
import { jump, newPlayer, stepPlayer } from "./player.ts";
import type { Player } from "./player.ts";
import { aim, bump, bumper, crossed, noTouches, passTarget, touch } from "./touch.ts";

export type How = "spike" | "drop" | "block" | "super" | "serve" | "error";

export type VolleyEvent =
  | { type: "serve"; id: string }
  | { type: "bump"; id: string; clean: boolean }
  | { type: "net" }
  | { type: "sand"; x: number; z: number; in: boolean }
  | { type: "point"; team: Team; how: How; worth: number }
  | { type: "win"; team: Team }
  | { type: "end" };

/**
 * `length` s of play; the server has `serveWait` s before the ball serves itself. `touches` = the
 * most a side may take.
 */
export const MATCH = {
  step: 1 / 60,
  length: 240,
  serveWait: 3,
  pointPause: 1.5,
  endPause: 2,
  touches: 3,
};

/** A serve leaves `height` m up and flies `flight` s, longer if the net asks for it. */
/** Where the ball and the players (in their order) are. */
export interface Positions {
  ball: Vec3;
  players: Array<Vec3>;
}

const SERVE = { height: 2.2, flight: 1.6 };

const other = (team: Team): Team => (team === "left" ? "right" : "left");

export class VolleyMatch {
  readonly players: Array<Player>;
  readonly ball: Ball = {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    gravity: BALL.gravity,
    drift: 0,
  };
  readonly score: Record<Team, number> = { left: 0, right: 0 };
  touches = noTouches();
  phase: "serve" | "rally" | "point" | "over" = "serve";
  server = "";
  /** Seconds of the match. */
  time = 0;

  /** Drawing runs up to a step behind and blends the last two: 0 = the one before, 1 = now. */
  fraction = 1;
  /** A step ago. */
  readonly before: Positions = {
    ball: { x: 0, y: 0, z: 0 },
    players: [],
  };

  private events: Array<VolleyEvent> = [];
  /** Time not yet stepped. */
  private pending = 0;
  private phaseTime = 0;
  private winner: Team | null = null;
  /** Who lost the last point, and so serves. */
  private loser: Team = "left";
  /** How the ball scores if it lands in the other half. */
  private shot: How = "serve";
  /** Serves each team has had; its players take turns. */
  private serves: Record<Team, number> = { left: 0, right: 0 };

  // Nothing is left to chance yet: `random` is for the hooks to come.
  constructor(ids: Array<string>, _random: () => number = Math.random) {
    this.players = ids.map((id, i) => newPlayer(id, i % 2 === 0 ? "left" : "right"));
    this.toServe("left");
  }

  /** Takes what the stick layout sends: the stick walks and aims, B jumps, A serves. */
  input(id: string, data: unknown): void {
    const p = this.players.find((x) => x.id === id);
    if (!p || typeof data !== "object" || data === null) {
      return;
    }
    if ("stick" in data) {
      const s = data.stick;
      if (typeof s !== "object" || s === null || !("x" in s) || !("y" in s)) {
        return;
      }
      const { x, y } = s;
      if (typeof x === "number" && typeof y === "number" && Number.isFinite(x + y)) {
        const length = Math.max(1, Math.hypot(x, y));
        p.stick = { x: x / length, z: y / length };
      }
      return;
    }
    if (!("button" in data) || !("down" in data) || data.down !== true) {
      return;
    }
    const serving = this.phase === "serve";
    if (data.button === "a" && serving && id === this.server) {
      this.serve();
    } else if (data.button === "b" && !(serving && id === this.server)) {
      jump(p);
    }
  }

  update(dt: number): void {
    this.pending += dt;
    // The tolerance keeps rounding from pushing a step into the next frame.
    while (this.pending >= MATCH.step - 1e-9 && this.phase !== "over") {
      this.pending -= MATCH.step;
      this.step(MATCH.step);
    }
    this.fraction = Math.min(1, Math.max(0, this.pending / MATCH.step));
  }

  takeEvents(): Array<VolleyEvent> {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Every player's score is their team's points. */
  result(): GameResult {
    return {
      scores: this.players
        .map((p) => ({ playerId: p.id, score: this.score[p.team] }))
        .sort((a, b) => b.score - a.score),
    };
  }

  private step(dt: number): void {
    this.remember();
    this.time += dt;
    this.phaseTime += dt;
    for (const p of this.players) {
      // The server stays on the spot: their stick aims.
      if (this.phase !== "serve" || p.id !== this.server) {
        stepPlayer(p, dt);
      }
    }
    if (this.phase === "rally") {
      this.rally(dt);
    } else if (this.phase === "serve") {
      if (this.phaseTime >= MATCH.serveWait - 1e-9) {
        this.serve();
      }
    } else if (this.winner) {
      if (this.phaseTime >= MATCH.endPause - 1e-9) {
        this.phase = "over";
        this.events.push({ type: "end" });
      }
    } else if (this.phaseTime >= MATCH.pointPause - 1e-9 && !this.judge()) {
      this.toServe(this.loser);
    }
  }

  private rally(dt: number): void {
    const side = sideOf(this.ball.pos.x);
    const hit = stepBall(this.ball, dt);
    if (sideOf(this.ball.pos.x) !== side) {
      crossed(this.touches);
    }
    if (hit === "net") {
      this.events.push({ type: "net" });
    } else if (hit === "sand") {
      this.land();
      return;
    }
    const p = bumper(this.players, this.ball, this.touches);
    if (!p) {
      return;
    }
    if (this.touches.team === p.team && this.touches.count >= MATCH.touches) {
      this.point(other(p.team), "error");
      return;
    }
    touch(this.touches, p);
    const mate = this.players.find((x) => x.team === p.team && x !== p)!;
    const over = this.touches.count >= MATCH.touches;
    const clean = bump(this.ball, p, over ? aim(p.team, p.stick) : passTarget(p, mate));
    this.shot = "error";
    this.events.push({ type: "bump", id: p.id, clean });
  }

  private land(): void {
    const { x, z } = this.ball.pos;
    const inside = isIn(x, z);
    this.events.push({ type: "sand", x, z, in: inside });
    const by = this.touches.team!;
    // In: against the half it lands in. Out: against whoever touched it last.
    const team = other(inside ? sideOf(x) : by);
    this.point(team, inside && team === by ? this.shot : "error");
  }

  private point(team: Team, how: How): void {
    const worth = 1;
    this.score[team] += worth;
    this.loser = other(team);
    this.phase = "point";
    this.phaseTime = 0;
    this.events.push({ type: "point", team, how, worth });
    this.judge();
  }

  /** Ends the match once time is up and one side leads; level, it plays on. */
  private judge(): boolean {
    const { left, right } = this.score;
    if (this.time < MATCH.length - 1e-9 || left === right) {
      return false;
    }
    this.winner = left > right ? "left" : "right";
    this.phase = "point";
    this.phaseTime = 0;
    this.events.push({ type: "win", team: this.winner });
    return true;
  }

  /** Puts everyone on their spot and hands the ball to the team's next server. */
  private toServe(team: Team): void {
    const mates = this.players.filter((p) => p.team === team);
    const server = mates[this.serves[team]++ % mates.length];
    this.server = server.id;
    this.phase = "serve";
    this.phaseTime = 0;
    this.touches = noTouches();
    for (const side of ["left", "right"] as const) {
      this.players
        .filter((p) => p.team === side)
        .forEach((p, i) => {
          const spot = p === server ? serveSpot(side) : startSpot(side, i);
          Object.assign(p, { pos: spot, y: 0, vy: 0, mode: "stand", modeFor: 0, stillFor: 0 });
        });
    }
    Object.assign(this.ball.pos, { ...serveSpot(team), y: SERVE.height });
    Object.assign(this.ball.vel, { x: 0, y: 0, z: 0 });
    this.remember(); // nobody is drawn on the way there
  }

  private serve(): void {
    const p = this.players.find((x) => x.id === this.server)!;
    const { ball } = this;
    const to = aim(p.team, p.stick);
    const time = clearingTime(ball.pos, to, SERVE.flight, ball.gravity);
    ball.vel = launch(ball.pos, to, time, ball.gravity);
    this.touches = { team: p.team, count: 0, last: p.id };
    this.shot = "serve";
    this.phase = "rally";
    this.phaseTime = 0;
    this.events.push({ type: "serve", id: p.id });
  }

  private remember(): void {
    Object.assign(this.before.ball, this.ball.pos);
    this.before.players = this.players.map((p) => ({ x: p.pos.x, y: p.y, z: p.pos.z }));
  }
}
