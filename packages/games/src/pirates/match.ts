import { LAYOUTS, SEA, holdOut } from "./sea.ts";
import type { LayoutId } from "./sea.ts";
import { PIRATES, fireAngle, newShip, ramDamage, remember, sail, startRam } from "./ship.ts";
import type { Ship, Vec2 } from "./ship.ts";

export interface Shot {
  id: number;
  by: string;
  pos: Vec2;
  vel: Vec2;
  /** m it still flies. */
  left: number;
}

export type PirateEvent =
  | { type: "start" }
  | { type: "fire"; by: string; pos: Vec2; angle: number }
  | { type: "splash"; pos: Vec2 }
  | { type: "hit"; by: string; to: string; kind: "shot" | "ram"; damage: number; pos: Vec2 }
  | { type: "bounce"; id: string; pos: Vec2 }
  | { type: "sink"; id: string; by: string; pos: Vec2 }
  | { type: "return"; id: string };

/** Half axes of the ellipse the ships start on. */
const START = { x: 20, y: 10 };
/** Where a sunk ship may return: m from the middle, and how many places it tries there. */
const RETURN = { rings: [0, 2.6, 4.7], places: 24 };
const TOUCHING = 2 * PIRATES.radius;

const apart = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

/** `v` as a vector no longer than 1; null if it is not one. */
function vector(v: unknown): Vec2 | null {
  if (typeof v !== "object" || v === null || !("x" in v) || !("y" in v)) {
    return null;
  }
  const { x, y } = v;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x + y)) {
    return null;
  }
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

/** Makes `ship` move along unit direction (nx, ny) at `speed` at least. */
function knock(ship: Ship, nx: number, ny: number, speed: number): void {
  const more = Math.max(0, speed - (ship.vel.x * nx + ship.vel.y * ny));
  ship.vel.x += nx * more;
  ship.vel.y += ny * more;
}

export class PirateMatch {
  readonly ships: Array<Ship>;
  readonly layout: LayoutId;
  shots: Array<Shot> = [];
  phase: "countdown" | "sail" | "over" = "countdown";
  /** Seconds spent in the phase. */
  phaseTime = 0;
  /** Seconds of sailing. */
  time = 0;
  /** Drawing runs up to a step behind and blends the last two: 0 = the one before, 1 = now. */
  fraction = 1;

  private events: Array<PirateEvent> = [];
  /** Time not yet stepped. */
  private pending = 0;
  private nextId = 1;

  constructor(ids: Array<string>, layout: LayoutId, random: () => number = Math.random) {
    this.layout = layout;
    const first = random() * 2 * Math.PI;
    this.ships = ids.map((id, i) => {
      const ship = newShip(id);
      const angle = first + (i / ids.length) * 2 * Math.PI;
      ship.pos = { x: Math.cos(angle) * START.x, y: Math.sin(angle) * START.y };
      for (const { pos, radius } of LAYOUTS[layout].islands) {
        const d = apart(pos, ship.pos);
        const clear = radius + TOUCHING;
        if (d < clear) {
          ship.pos.x = pos.x + ((ship.pos.x - pos.x) / d) * clear;
          ship.pos.y = pos.y + ((ship.pos.y - pos.y) / d) * clear;
        }
      }
      ship.heading = Math.atan2(-ship.pos.y, -ship.pos.x);
      remember(ship);
      return ship;
    });
  }

  /** Takes what the stick-aim layout sends: the stick sails, A aims and fires, B rams. */
  input(id: string, data: unknown): void {
    const ship = this.ships.find((s) => s.id === id);
    if (!ship || typeof data !== "object" || data === null) {
      return;
    }
    const stick = vector("stick" in data ? data.stick : null);
    if (stick) {
      ship.stick = stick;
    }
    const aim = vector("aim" in data ? data.aim : null);
    if (aim && ship.aiming) {
      ship.aim = aim.x === 0 && aim.y === 0 ? null : aim;
    }
    if (!("button" in data) || !("down" in data) || typeof data.down !== "boolean") {
      return;
    }
    // Acts at once, not in the next step, so a tap shorter than a step still counts.
    const acts = this.phase === "sail" && ship.sunk === 0;
    if (data.button === "a") {
      if (!data.down && ship.aiming && acts && ship.reload === 0) {
        this.fire(ship);
      }
      ship.aiming = data.down && acts;
      ship.aim = null;
    } else if (data.button === "b") {
      if (!data.down) {
        ship.ramming = false;
      } else if (acts && !ship.ramming) {
        startRam(ship);
      }
    }
  }

  update(dt: number): void {
    this.pending += dt;
    // The tolerance keeps rounding from pushing a step into the next frame.
    while (this.pending >= PIRATES.step - 1e-9 && this.phase !== "over") {
      this.pending -= PIRATES.step;
      this.step(PIRATES.step);
    }
    this.fraction = Math.min(1, Math.max(0, this.pending / PIRATES.step));
  }

  takeEvents(): Array<PirateEvent> {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Where the nearest other ship is. */
  nearest(ship: Ship): Vec2 | null {
    let best: Vec2 | null = null;
    for (const { pos } of this.afloat().filter((s) => s !== ship)) {
      if (!best || apart(ship.pos, pos) < apart(ship.pos, best)) {
        best = pos;
      }
    }
    return best;
  }

  private afloat(): Array<Ship> {
    return this.ships.filter((s) => s.sunk === 0);
  }

  private step(dt: number): void {
    this.ships.forEach(remember);
    this.phaseTime += dt;
    if (this.phase === "countdown") {
      if (this.phaseTime >= PIRATES.countdown - 1e-9) {
        this.phase = "sail";
        this.phaseTime = 0;
        this.events.push({ type: "start" });
      }
      return;
    }
    this.time += dt;
    for (const ship of this.ships) {
      if (ship.sunk > 0) {
        ship.sunk = Math.max(0, ship.sunk - dt);
        if (ship.sunk === 0) {
          this.bringBack(ship);
        }
      } else {
        sail(ship, dt);
      }
    }
    this.collide();
    // Also those that just sank, so that what they leave is in open water.
    for (const ship of this.ships) {
      if (holdOut(ship, LAYOUTS[this.layout].islands)) {
        this.events.push({ type: "bounce", id: ship.id, pos: { ...ship.pos } });
      }
    }
    this.moveShots(dt);
  }

  private fire(ship: Ship): void {
    const { reload, speed, range } = PIRATES.shot;
    const angle = fireAngle(ship, this.nearest(ship));
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    const pos = { x: ship.pos.x + x * PIRATES.radius, y: ship.pos.y + y * PIRATES.radius };
    ship.reload = reload;
    this.shots.push({
      id: this.nextId++,
      by: ship.id,
      pos,
      vel: { x: x * speed, y: y * speed },
      left: range,
    });
    this.events.push({ type: "fire", by: ship.id, pos: { ...pos }, angle });
  }

  private moveShots(dt: number): void {
    const { speed, radius, damage, push, stun } = PIRATES.shot;
    const { islands } = LAYOUTS[this.layout];
    this.shots = this.shots.filter((shot) => {
      const { pos, vel } = shot;
      pos.x += vel.x * dt;
      pos.y += vel.y * dt;
      shot.left -= speed * dt;
      const target = this.afloat().find(
        (s) => s.id !== shot.by && apart(s.pos, pos) < PIRATES.radius + radius,
      );
      if (target) {
        target.vel.x += (vel.x / speed) * push;
        target.vel.y += (vel.y / speed) * push;
        const fast = Math.hypot(target.vel.x, target.vel.y) / PIRATES.maxSpeed;
        if (fast > 1) {
          target.vel.x /= fast;
          target.vel.y /= fast;
        }
        target.stunned = stun;
        this.damage(target, shot.by, "shot", damage, pos);
        return false;
      }
      const gone =
        shot.left <= 0 ||
        Math.abs(pos.x) > SEA.width / 2 ||
        Math.abs(pos.y) > SEA.height / 2 ||
        islands.some((i) => apart(i.pos, pos) < i.radius + radius);
      if (gone) {
        this.events.push({ type: "splash", pos: { ...pos } });
      }
      return !gone;
    });
  }

  /** Rams and pushes apart the ships that touch. */
  private collide(): void {
    const all = this.afloat();
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const d = apart(a.pos, b.pos);
        if (d >= TOUCHING || a.sunk > 0 || b.sunk > 0) {
          continue;
        }
        const nx = d > 0 ? (b.pos.x - a.pos.x) / d : 1;
        const ny = d > 0 ? (b.pos.y - a.pos.y) / d : 0;
        const over = (TOUCHING - d) / 2;
        a.pos.x -= nx * over;
        a.pos.y -= ny * over;
        b.pos.x += nx * over;
        b.pos.y += ny * over;
        // Both speeds are read before either hit changes them.
        const byA = ramSpeed(a, nx, ny);
        const byB = ramSpeed(b, -nx, -ny);
        if (byA > 0) {
          this.ram(a, b, nx, ny, byA);
        }
        if (byB > 0) {
          this.ram(b, a, -nx, -ny, byB);
        }
      }
    });
  }

  /** `by` rams `to`, who is at unit direction (nx, ny), at `speed`. */
  private ram(by: Ship, to: Ship, nx: number, ny: number, speed: number): void {
    const { hit, ram, sail: sailing } = PIRATES;
    const k = Math.min(1, Math.max(0, (speed - sailing.speed) / (ram.speed - sailing.speed)));
    by.ramming = false;
    knock(by, -nx, -ny, ram.bounce);
    knock(to, nx, ny, hit.push[0] + (hit.push[1] - hit.push[0]) * k);
    to.stunned = hit.stun[0] + (hit.stun[1] - hit.stun[0]) * k;
    const pos = { x: to.pos.x - nx * PIRATES.radius, y: to.pos.y - ny * PIRATES.radius };
    this.damage(to, by.id, "ram", ramDamage(speed), pos);
  }

  private damage(to: Ship, by: string, kind: "shot" | "ram", damage: number, pos: Vec2): void {
    to.health = Math.max(0, to.health - damage);
    this.events.push({ type: "hit", by, to: to.id, kind, damage, pos: { ...pos } });
    if (to.health === 0) {
      to.sunk = PIRATES.return;
      to.vel = { x: 0, y: 0 };
      to.ramming = to.aiming = false;
      to.aim = null;
      this.events.push({ type: "sink", id: to.id, by, pos: { ...to.pos } });
    }
  }

  /** Puts a sunk ship at the middle, or the nearest free place around it. */
  private bringBack(ship: Ship): void {
    const others = this.afloat().filter((s) => s !== ship);
    const places = RETURN.rings.flatMap((r) =>
      Array.from({ length: RETURN.places }, (_, i) => {
        const a = (i / RETURN.places) * 2 * Math.PI;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
      }),
    );
    // Five others can never fill the outer ring.
    const pos = places.find((p) => others.every((o) => apart(o.pos, p) >= TOUCHING))!;
    const { id, stick, heading } = ship;
    Object.assign(ship, newShip(id), { pos, stick, heading });
    remember(ship); // it is not drawn on the way there
    this.events.push({ type: "return", id });
  }
}

/** How fast `ship` rams what is at unit direction (nx, ny); 0 = it does not. */
function ramSpeed(ship: Ship, nx: number, ny: number): number {
  const facing = Math.cos(ship.heading) * nx + Math.sin(ship.heading) * ny;
  return ship.ramming && facing >= Math.cos(PIRATES.ram.bow)
    ? Math.max(0, ship.vel.x * nx + ship.vel.y * ny)
    : 0;
}
