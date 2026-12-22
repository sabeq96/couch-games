import type { GameResult } from "../types.ts";
import { aimOf, blocker, diver, rebound, spike, spiker, ATTACK } from "./attack.ts";
import { BALL, clearingTime, launch, stepBall } from "./ball.ts";
import type { Ball, Vec3 } from "./ball.ts";
import { isIn, serveSpot, sideOf, startSpot } from "./court.ts";
import type { Team } from "./court.ts";
import { DIVE, STILL_STICK, dive, jump, newPlayer, stepPlayer } from "./player.ts";
import type { Player } from "./player.ts";
import { bump, bumper, crossed, noTouches, passTarget, touch } from "./touch.ts";

export type How = "spike" | "drop" | "block" | "super" | "serve" | "error";

export type VolleyEvent =
  | { type: "serve"; id: string }
  | { type: "bump"; id: string; clean: boolean }
  | { type: "spike"; id: string; power: number; drop: boolean }
  | { type: "block"; id: string }
  | { type: "dive"; id: string }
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

/** Where the ball and the players (in their order) are. */
export interface Positions {
  ball: Vec3;
  players: Array<Vec3>;
}

/** A serve leaves `height` m up and flies `flight` s, longer if the net asks for it. */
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
  /** Nobody has touched the serve yet. */
  private unreturned = false;
  /** How each side last attacked in this rally. */
  private attacks: Partial<Record<Team, How>> = {};
  /** Who pressed A since the last step; answered there, so that a B sent with it comes first. */
  private pressed = new Set<string>();
  /** Serves each team has had; its players take turns. */
  private serves: Record<Team, number> = { left: 0, right: 0 };

  // Nothing is left to chance yet: `random` is for the hooks to come.
  constructor(ids: Array<string>, _random: () => number = Math.random) {
    this.players = ids.map((id, i) => newPlayer(id, i % 2 === 0 ? "left" : "right"));
    this.toServe("left");
  }

  /** Takes what the stick layout sends: the stick walks and aims, B jumps, A serves, attacks or dives. */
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
    if (data.button === "a") {
      if (serving && id === this.server) {
        this.serve();
      } else if (this.phase === "rally") {
        this.pressed.add(id);
      }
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
    this.answer();
    if (this.phase === "rally") {
      this.rally(dt);
    } else if (this.phase === "serve") {
      // Time may run out while the server waits.
      if (!this.judge() && this.phaseTime >= MATCH.serveWait - 1e-9) {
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
    for (const p of this.players) {
      p.armed = Math.max(0, p.armed - dt);
    }
  }

  /** A in the air readies an attack; on the sand it is a dive. */
  private answer(): void {
    for (const p of this.players) {
      if (!this.pressed.has(p.id) || this.phase !== "rally") {
        continue;
      }
      if (p.mode === "air") {
        p.armed = ATTACK.armed;
        continue;
      }
      const resting = Math.hypot(p.stick.x, p.stick.z) < STILL_STICK;
      const { pos } = this.ball;
      const to = resting ? { x: pos.x - p.pos.x, z: pos.z - p.pos.z } : p.stick;
      if (dive(p, to)) {
        this.events.push({ type: "dive", id: p.id });
      }
    }
    this.pressed.clear();
  }

  private rally(dt: number): void {
    const side = sideOf(this.ball.pos.x);
    const hit = stepBall(this.ball, dt);
    const over = sideOf(this.ball.pos.x) !== side;
    if (over) {
      crossed(this.touches);
    }
    if (hit === "net") {
      this.events.push({ type: "net" });
    } else if (hit === "sand") {
      this.land();
      return;
    }
    const wall = over ? blocker(this.players, this.ball) : undefined;
    if (wall) {
      this.block(wall);
      return;
    }
    const { players, ball, touches } = this;
    const attacker = spiker(players, ball, touches);
    if (attacker) {
      if (this.take(attacker)) {
        // One hit a press, and a team mate who reached for it too lets it go.
        for (const x of players.filter((x) => x.team === attacker.team)) {
          x.armed = 0;
        }
        const { power, drop } = spike(ball, attacker);
        this.attacks[attacker.team] = drop ? "drop" : "spike";
        this.events.push({ type: "spike", id: attacker.id, power, drop });
      }
      return;
    }
    const saver = diver(players, ball, touches);
    const p = saver ?? bumper(players, ball, touches);
    if (!p || !this.take(p)) {
      return;
    }
    const mate = players.find((x) => x.team === p.team && x !== p)!;
    const last = this.touches.count >= MATCH.touches;
    const to = last ? aimOf(p.team, p.stick) : passTarget(p, mate);
    let clean = false;
    if (saver) {
      const time = clearingTime(ball.pos, to, DIVE.lob, ball.gravity);
      ball.vel = launch(ball.pos, to, time, ball.gravity);
      p.downFor = DIVE.saved;
    } else {
      clean = bump(ball, p, to);
    }
    this.events.push({ type: "bump", id: p.id, clean });
  }

  /** Counts a touch; a fourth one loses the point and says no. */
  private take(p: Player): boolean {
    if (this.touches.team === p.team && this.touches.count >= MATCH.touches) {
      this.point(other(p.team), "error");
      return false;
    }
    touch(this.touches, p);
    this.unreturned = false;
    return true;
  }

  /** A block is nobody's touch: either side, and anyone, may play on. */
  private block(p: Player): void {
    rebound(this.ball, p);
    this.touches = { team: p.team, count: 0, last: null };
    this.unreturned = false;
    this.attacks[p.team] = "block";
    this.events.push({ type: "block", id: p.id });
  }

  private land(): void {
    const { x, z } = this.ball.pos;
    const inside = isIn(x, z);
    this.events.push({ type: "sand", x, z, in: inside });
    const by = this.touches.team!;
    // In: against the half it lands in. Out: against whoever touched it last.
    const team = other(inside ? sideOf(x) : by);
    this.point(team, inside && team === by && this.unreturned ? "serve" : "error");
  }

  /** `otherwise` = how it was won if the winners never attacked. */
  private point(team: Team, otherwise: How): void {
    const how = this.attacks[team] ?? otherwise;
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
          Object.assign(p, {
            pos: spot,
            y: 0,
            vy: 0,
            mode: "stand",
            modeFor: 0,
            stillFor: 0,
            armed: 0,
          });
        });
    }
    Object.assign(this.ball.pos, { ...serveSpot(team), y: SERVE.height });
    Object.assign(this.ball.vel, { x: 0, y: 0, z: 0 });
    this.remember(); // nobody is drawn on the way there
  }

  private serve(): void {
    const p = this.players.find((x) => x.id === this.server)!;
    const { ball } = this;
    const to = aimOf(p.team, p.stick);
    const time = clearingTime(ball.pos, to, SERVE.flight, ball.gravity);
    ball.vel = launch(ball.pos, to, time, ball.gravity);
    this.touches = { team: p.team, count: 0, last: p.id };
    this.unreturned = true;
    this.attacks = {};
    this.phase = "rally";
    this.phaseTime = 0;
    this.events.push({ type: "serve", id: p.id });
  }

  private remember(): void {
    Object.assign(this.before.ball, this.ball.pos);
    this.before.players = this.players.map((p) => ({ x: p.pos.x, y: p.y, z: p.pos.z }));
  }
}
