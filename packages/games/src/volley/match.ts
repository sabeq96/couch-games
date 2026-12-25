import type { GameResult } from "../types.ts";
import { comes, shuffle, takerOf } from "./assist.ts";
import { aimOf, atBest, blocker, meets, diver, rebound, spike, spiker } from "./attack.ts";
import { BALL, clearingTime, hurry, landing, launch, stepBall, stretch } from "./ball.ts";
import type { Ball, Vec3 } from "./ball.ts";
import { isIn, serveSpot, sideOf, startSpot } from "./court.ts";
import type { Team } from "./court.ts";
import { CRAB, Crab } from "./crab.ts";
import { HOOKS, ODD, flightFactor, worthOf } from "./hooks.ts";
import type { Kind } from "./hooks.ts";
import { DIVE, dive, heads, jump, knockDown, newPlayer, stepPlayer } from "./player.ts";
import type { Player } from "./player.ts";
import { bump, bumper, crossed, noTouches, receive, straightUp, touch } from "./touch.ts";
import { MATCH, SERVE } from "./config.ts";

export { MATCH };

export type How = "spike" | "block" | "super" | "serve" | "error";

export type VolleyEvent =
  | { type: "serve"; id: string }
  | { type: "bump"; id: string; clean: boolean; save: boolean }
  | { type: "spike"; id: string; power: number; perfect: boolean; powered: boolean }
  | { type: "block"; id: string }
  | { type: "super"; id: string }
  | { type: "hot" }
  | { type: "odd"; kind: Exclude<Kind, "ball"> }
  | { type: "trip"; id: string }
  | { type: "dive"; id: string }
  | { type: "net" }
  | { type: "sand"; x: number; z: number; in: boolean }
  | { type: "point"; team: Team; how: How; worth: number }
  | { type: "win"; team: Team }
  | { type: "end" };

/** Where the ball and the players (in their order) are. */
export interface Positions {
  ball: Vec3;
  players: Array<Vec3>;
}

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
  /** Times the ball has crossed the net in this rally. */
  crossings = 0;
  /** The ball in flight is a super spike nobody has played yet. */
  superBall = false;
  /** The ball in flight was hit at the best moment, and nobody has played it yet. */
  fireBall = false;
  /** The ball in flight is a power or perfect spike or a block nobody has played yet: no help against it. */
  strongBall = false;
  /** Whose ball it is, by where it comes down; null = nobody's. */
  taker: Player | null = null;
  /** What is being played with in this rally. */
  kind: Kind = "ball";
  readonly crab = new Crab();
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
  /**
   * Who pressed A since the last step, and whether they were in the air then; answered there, so
   * that a B sent with it comes first.
   */
  private pressed = new Map<string, boolean>();
  /** Clean bumps in a row by the side that has the ball. */
  private clean = 0;
  /** Serves each team has had; its players take turns. */
  private serves: Record<Team, number> = { left: 0, right: 0 };
  /** Points to be played before the next odd ball. */
  private untilOdd: number;
  /** Which side a drifting ball is pulled to. */
  private driftWay = 1;
  private readonly random: () => number;

  constructor(ids: Array<string>, random: () => number = Math.random) {
    this.random = random;
    this.untilOdd = this.oddAfter();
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
        this.pressed.set(id, p.mode === "air" || this.pressed.get(id) === true);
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
    this.taker =
      this.phase === "rally"
        ? takerOf(this.players, landing(this.ball), this.touches, this.taker)
        : null;
    if (this.taker && !this.strongBall) {
      shuffle(this.taker, this.ball, dt);
    }
    // It only trips anyone once the serve has had its time to arrive.
    const trips = this.phase === "rally" && this.phaseTime >= CRAB.grace;
    for (const id of this.crab.step(dt, trips ? this.players : [])) {
      this.events.push({ type: "trip", id });
    }
    this.answer();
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
    } else if (this.phaseTime >= MATCH.pointPause - 1e-9) {
      this.toServe(this.loser);
    }
  }

  /**
   * A in the air readies an attack. On the sand it readies a jump for one's ball and is otherwise a dive;
   * nothing from a jump that has just ended, nor from whoever played the ball last: they may not again.
   */
  private answer(): void {
    for (const p of this.players) {
      const inAir = this.pressed.get(p.id);
      if (inAir === undefined || this.phase !== "rally") {
        continue;
      }
      if (p.mode === "air") {
        p.armed = true;
        continue;
      }
      if (inAir || p.id === this.touches.last) {
        continue;
      }
      if (p === this.taker && comes(p, this.ball, !this.strongBall)) {
        p.ready = true;
        continue;
      }
      const at = landing(this.ball);
      const to = { x: at.x - p.pos.x, z: at.z - p.pos.z };
      if (dive(p, heads(p.stick, to) ? to : p.stick)) {
        this.events.push({ type: "dive", id: p.id });
      }
    }
    this.pressed.clear();
    for (const p of this.players) {
      if (p.ready && meets(p, this.ball) && jump(p)) {
        p.armed = true;
      }
    }
  }

  private rally(dt: number): void {
    const side = sideOf(this.ball.pos.x);
    const hit = stepBall(this.ball, dt);
    const over = sideOf(this.ball.pos.x) !== side;
    if (over) {
      this.cross();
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
          x.armed = false;
        }
        this.steady();
        const third = touches.count === MATCH.touches;
        const timed = atBest(attacker);
        const strength = !timed ? null : third ? "super" : touches.count === 2 ? "power" : null;
        const charged = timed && third && this.clean === MATCH.touches - 1;
        const { power, big, powered } = spike(
          ball,
          attacker,
          flightFactor(this.crossings),
          strength,
        );
        const floors = big && charged;
        this.attacks[attacker.team] = floors ? "super" : "spike";
        this.superBall = floors;
        this.fireBall = big;
        this.strongBall = strength !== null;
        this.clean = 0;
        this.events.push(
          floors
            ? { type: "super", id: attacker.id }
            : { type: "spike", id: attacker.id, power, perfect: big, powered },
        );
      }
      return;
    }
    // The side of the net a super spike comes from, for whoever it floors.
    const way = { x: Math.sign(ball.vel.x), z: 0 };
    const floored = this.superBall;
    const saver = diver(players, ball, touches);
    const p = saver ?? bumper(players, ball, touches);
    if (!p || !this.take(p)) {
      return;
    }
    const mate = players.find((x) => x.team === p.team && x !== p)!;
    const last = this.touches.count >= MATCH.touches;
    if (last) {
      // The ball going back over is no attack: the point is not called by an earlier one.
      delete this.attacks[p.team];
    }
    const pass = last || saver ? null : receive(p, mate, ball, floored);
    // Out of a dive it goes straight up, unless it has to go over.
    const up = saver && !last ? straightUp(p.team, ball.pos) : null;
    const to = up ?? pass?.to ?? aimOf(p.team, p.stick);
    // Only a ball going over is sped up: a pass needs its height for the attack.
    const quicker = last ? flightFactor(this.crossings) : 1;
    this.steady();
    const clean = pass?.clean ?? false;
    if (saver) {
      const time = clearingTime(ball.pos, to, DIVE.lob * stretch(ball), ball.gravity);
      ball.vel = launch(ball.pos, to, time, ball.gravity, ball.drift);
      p.downFor = DIVE.saved;
      p.dizzy = true;
    } else {
      bump(ball, to, pass?.flight);
    }
    hurry(ball, quicker);
    if (floored) {
      knockDown(p, HOOKS.knockDown, way);
    }
    this.superBall = false;
    this.fireBall = false;
    this.strongBall = false;
    this.clean = clean ? this.clean + 1 : 0;
    this.events.push({ type: "bump", id: p.id, clean, save: saver !== undefined });
  }

  /** The ball has gone over the net. */
  private cross(): void {
    crossed(this.touches);
    this.steadyPlayers();
    this.clean = 0;
    this.crossings++;
    if (this.crossings === HOOKS.hotAt) {
      this.events.push({ type: "hot" });
    }
  }

  /**
   * Counts a touch and says whether the ball is theirs to play. After a third touch it is not while
   * it is on its way over; coming back off the net, a fourth touch loses the point.
   */
  private take(p: Player): boolean {
    if (this.touches.team === p.team && this.touches.count >= MATCH.touches) {
      const over = p.team === "left" ? 1 : -1;
      if (this.ball.vel.x * over <= 0) {
        this.point(other(p.team), "error");
      }
      return false;
    }
    touch(this.touches, p);
    this.unreturned = false;
    return true;
  }

  /** A block is nobody's touch: either side, and anyone, may play on. */
  private block(p: Player): void {
    this.cross(); // and back
    this.steady();
    rebound(this.ball, p, flightFactor(this.crossings));
    this.superBall = false;
    this.fireBall = false;
    this.strongBall = true;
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
    const worth = worthOf(this.crossings);
    this.score[team] += worth;
    this.untilOdd--;
    this.loser = other(team);
    this.phase = "point";
    this.phaseTime = 0;
    this.events.push({ type: "point", team, how, worth });
    this.judge();
  }

  /** Ends the match once a side has the points for it. */
  private judge(): void {
    const { left, right } = this.score;
    if (Math.max(left, right) < MATCH.points) {
      return;
    }
    this.winner = left > right ? "left" : "right";
    this.events.push({ type: "win", team: this.winner });
  }

  /** Puts everyone on their spot and hands the ball to the team's next server. */
  private toServe(team: Team): void {
    const mates = this.players.filter((p) => p.team === team);
    const server = mates[this.serves[team]++ % mates.length];
    this.server = server.id;
    this.phase = "serve";
    this.phaseTime = 0;
    this.touches = noTouches();
    this.pickBall();
    this.newBall();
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
            armed: false,
            ready: false,
            dizzy: false,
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
    const time = clearingTime(ball.pos, to, SERVE.flight * stretch(ball), ball.gravity);
    ball.vel = launch(ball.pos, to, time, ball.gravity, ball.drift);
    this.touches = { team: p.team, count: 0, last: p.id };
    this.unreturned = true;
    this.attacks = {};
    this.newBall();
    this.phase = "rally";
    this.phaseTime = 0;
    this.events.push({ type: "serve", id: p.id });
  }

  /** An odd ball when it is due, announced; otherwise the usual one. */
  private pickBall(): void {
    this.kind = "ball";
    if (this.untilOdd > 0) {
      return;
    }
    this.untilOdd = this.oddAfter();
    this.kind = this.random() < 0.5 ? "balloon" : "potato";
    this.driftWay = this.random() < 0.5 ? -1 : 1;
    this.events.push({ type: "odd", kind: this.kind });
  }

  private oddAfter(): number {
    const [from, to] = ODD.every;
    return from + Math.floor(this.random() * (to - from + 1));
  }

  /** Nobody is dizzy any more. */
  private steadyPlayers(): void {
    for (const p of this.players) {
      p.dizzy = false;
    }
  }

  /** Takes the hurry off the ball, before it is launched again; an odd one stays odd. */
  private steady(): void {
    const odd = this.kind === "ball" ? null : ODD[this.kind];
    this.ball.gravity = BALL.gravity * (odd?.gravity ?? 1);
    this.ball.drift = odd ? odd.drift * this.driftWay : 0;
    for (const p of this.players) {
      p.ready = false;
    }
  }

  /** Forgets what the last ball had been through. */
  private newBall(): void {
    this.steady();
    this.crossings = 0;
    this.superBall = false;
    this.fireBall = false;
    this.strongBall = false;
    this.clean = 0;
  }

  private remember(): void {
    Object.assign(this.before.ball, this.ball.pos);
    this.before.players = this.players.map((p) => ({ x: p.pos.x, y: p.y, z: p.pos.z }));
  }
}
