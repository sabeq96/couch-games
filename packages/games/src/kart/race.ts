import type { GameResult } from "../types.ts";
import type { ItemKind, Kart } from "./kart.ts";
import { JUMP, KART, driveKart, newKart } from "./kart.ts";
import { ITEM, rollItem } from "./items.ts";
import type { Vec2 } from "./track.ts";
import {
  BOX_ROWS,
  CHECKPOINTS,
  FENCE,
  JUMPS,
  TRACK,
  TRACK_LENGTH,
  checkpointOf,
  gridSlots,
  inGap,
  locate,
  offset,
  pointAt,
} from "./track.ts";

export const RACE = {
  laps: 3,
  countdown: 3,
  finishTimeout: 30,
  step: 1 / 120,
  bump: 8,
  bumpKeep: 0.6,
};

export type RaceEvent =
  | { type: "go" }
  | { type: "lap"; kartId: string; lap: number }
  | { type: "finish"; kartId: string; place: number }
  | { type: "bump"; x: number; y: number }
  | { type: "pickup"; kartId: string; item: ItemKind }
  | { type: "use"; kartId: string; item: ItemKind }
  | { type: "hit"; kartId: string; by: "banana" | "bomb" | "rocket"; blocked: boolean }
  | { type: "jump"; kartId: string }
  | { type: "fall"; kartId: string }
  | { type: "respawn"; kartId: string }
  | { type: "end" };

export interface Box {
  pos: Vec2;
  /** Seconds until it is back; 0 = present. */
  respawn: number;
}

export interface Trap {
  id: number;
  kind: "banana" | "bomb";
  pos: Vec2;
  owner: string;
  age: number;
}

export interface Rocket {
  id: number;
  pos: Vec2;
  heading: number;
  owner: string;
  target: string | null;
  age: number;
}

const SEGMENT = TRACK_LENGTH / CHECKPOINTS;
const WRONG_WAY_SPEED = 2; // m/s
const WRONG_WAY_DELAY = 1; // s
const BUMP_EVENT_GAP = 0.3; // s, per pair of karts, or per kart at the fence

/** Signed shortest difference b − a along the closed track, in (−L/2, L/2]. */
function alongDelta(a: number, b: number): number {
  const d = (((b - a) % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  return d > TRACK_LENGTH / 2 ? d - TRACK_LENGTH : d;
}

/** Pushes `k` at RACE.bump m/s along unit (nx, ny) and slows it; an airborne kart keeps its speed. */
function bounce(k: Kart, nx: number, ny: number): void {
  k.push = { x: nx * RACE.bump, y: ny * RACE.bump };
  if (k.air === 0) {
    k.speed *= RACE.bumpKeep;
  }
}

/** Unit vector from `p` to the kart; a kart exactly on `p` gets the way back from its facing. */
function awayFrom(k: Kart, p: Vec2): Vec2 {
  const dx = k.pos.x - p.x;
  const dy = k.pos.y - p.y;
  const d = Math.hypot(dx, dy);
  return d === 0 ? { x: -Math.cos(k.heading), y: -Math.sin(k.heading) } : { x: dx / d, y: dy / d };
}

function grounded(k: Kart): boolean {
  return k.air === 0 && k.fall === 0;
}

function near(k: Kart, p: Vec2, radius: number): boolean {
  return Math.hypot(k.pos.x - p.x, k.pos.y - p.y) < KART.radius + radius;
}

/** Angle difference b − a wrapped into (−π, π]. */
function angleDelta(a: number, b: number): number {
  const d = (((b - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d;
}

export class Race {
  phase: "countdown" | "racing" | "done" = "countdown";
  countdown: number = RACE.countdown;
  time = 0;
  karts: Array<Kart>;
  boxes: Array<Box> = BOX_ROWS.map((p) => ({ pos: { x: p.x, y: p.y }, respawn: 0 }));
  traps: Array<Trap> = [];
  rockets: Array<Rocket> = [];

  private random: () => number;
  private events: Array<RaceEvent> = [];
  private along = new Map<string, number>();
  private lateral = new Map<string, number>();
  private wrongTime = new Map<string, number>();
  private lastBump = new Map<string, number>();
  private lastFence = new Map<string, number>();
  private firstFinish: number | null = null;
  private nextId = 1;

  constructor(ids: Array<string>, random: () => number = Math.random) {
    this.random = random;
    const slots = gridSlots(ids.length);
    this.karts = ids.map((id, i) => {
      const k = newKart(id, slots[i].pos, slots[i].heading);
      k.nextCheckpoint = 1;
      const { along, lateral } = locate(k.pos);
      this.along.set(id, along);
      this.lateral.set(id, lateral);
      this.wrongTime.set(id, 0);
      return k;
    });
  }

  input(id: string, data: unknown): void {
    const k = this.karts.find((x) => x.id === id);
    if (!k || typeof data !== "object" || data === null) {
      return;
    }
    if ("tilt" in data && typeof data.tilt === "number" && Number.isFinite(data.tilt)) {
      k.controls.tilt = Math.max(-1, Math.min(1, data.tilt));
      return;
    }
    if (!("down" in data) || typeof data.down !== "boolean" || !("button" in data)) {
      return;
    }
    if (data.button === "gas") {
      k.controls.gas = data.down;
    } else if (data.button === "brake") {
      k.controls.brake = data.down;
    } else if (data.button === "item" && data.down && k.fall === 0) {
      this.useItem(k);
    }
  }

  update(dt: number): void {
    let left = dt;
    if (this.phase === "countdown") {
      this.countdown -= dt;
      if (this.countdown > 0) {
        return;
      }
      left = -this.countdown;
      this.countdown = 0;
      this.phase = "racing";
      this.events.push({ type: "go" });
    }
    if (left <= 0) {
      return;
    }
    const n = Math.ceil(left / RACE.step);
    const h = left / n;
    for (let i = 0; i < n && this.phase === "racing"; i++) {
      this.step(h);
    }
  }

  standings(): Array<string> {
    const progress = (k: Kart) => {
      const passed = (k.nextCheckpoint - 1 + CHECKPOINTS) % CHECKPOINTS;
      const into = alongDelta(passed * SEGMENT, this.along.get(k.id) ?? 0);
      return (k.lap * CHECKPOINTS + passed) * SEGMENT + into;
    };
    return [...this.karts]
      .sort((a, b) => {
        if (a.finishedAt !== null || b.finishedAt !== null) {
          return (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity);
        }
        return progress(b) - progress(a);
      })
      .map((k) => k.id);
  }

  wrongWay(id: string): boolean {
    return (this.wrongTime.get(id) ?? 0) > WRONG_WAY_DELAY;
  }

  takeEvents(): Array<RaceEvent> {
    const out = this.events;
    this.events = [];
    return out;
  }

  result(): GameResult {
    return { scores: this.standings().map((playerId, i) => ({ playerId, score: i + 1 })) };
  }

  private step(dt: number): void {
    this.time += dt;
    for (const k of this.karts) {
      if (k.fall > 0) {
        this.falling(k, dt);
        continue;
      }
      const before = this.along.get(k.id) ?? 0;
      // Off-road from the previous substep's position, so each substep locates a kart once.
      driveKart(k, dt, Math.abs(this.lateral.get(k.id) ?? 0) > TRACK.width / 2);
      const { along, lateral } = locate(k.pos);
      this.lateral.set(k.id, this.fence(k, along, lateral));
      this.track(k, along, dt);
      this.jumps(k, before, along);
    }
    this.collideKarts();
    this.updateBoxes(dt);
    this.updateTraps(dt);
    this.updateRockets(dt);
    const finished = this.karts.filter((k) => k.finishedAt !== null).length;
    const timedOut =
      this.firstFinish !== null && this.time - this.firstFinish >= RACE.finishTimeout - 1e-9;
    if (finished === this.karts.length || timedOut) {
      this.phase = "done";
      this.events.push({ type: "end" });
    }
  }

  /** Checkpoints, laps, finish and wrong-way timing from the kart's track position. */
  private track(k: Kart, along: number, dt: number): void {
    const delta = alongDelta(this.along.get(k.id) ?? along, along);
    this.along.set(k.id, along);
    if (delta > 0) {
      this.wrongTime.set(k.id, 0);
    } else if (delta < 0 && k.speed > WRONG_WAY_SPEED) {
      this.wrongTime.set(k.id, (this.wrongTime.get(k.id) ?? 0) + dt);
    }

    if (k.finishedAt !== null || checkpointOf(along) !== k.nextCheckpoint) {
      return;
    }
    const enteredLine = k.nextCheckpoint === 0;
    k.nextCheckpoint = (k.nextCheckpoint + 1) % CHECKPOINTS;
    if (!enteredLine) {
      return;
    }
    k.lap++;
    this.events.push({ type: "lap", kartId: k.id, lap: k.lap });
    if (k.lap === RACE.laps) {
      k.finishedAt = this.time;
      this.firstFinish ??= this.time;
      const place = this.karts.filter((x) => x.finishedAt !== null).length;
      this.events.push({ type: "finish", kartId: k.id, place });
    }
  }

  /** Launches a grounded kart that crossed a ramp lip forward; drops a grounded kart in a hole. */
  private jumps(k: Kart, before: number, along: number): void {
    if (!grounded(k)) {
      return;
    }
    if (k.speed > 0 && JUMPS.some((j) => before < j.along && j.along <= along)) {
      k.air = k.airTotal = k.speed * JUMP.airPerSpeed;
      this.events.push({ type: "jump", kartId: k.id });
    } else if (inGap(along)) {
      k.fall = JUMP.fallTime;
      this.events.push({ type: "fall", kartId: k.id });
    }
  }

  /** Counts a fall down; at its end puts the kart on the road after the hole, stopped. */
  private falling(k: Kart, dt: number): void {
    k.fall = Math.max(0, k.fall - dt);
    const jump = inGap(this.along.get(k.id) ?? 0);
    if (k.fall > 0 || !jump) {
      return;
    }
    const { pos, heading } = pointAt(jump.along + jump.gap + JUMP.respawnAhead);
    k.pos = pos;
    k.heading = heading;
    k.speed = 0;
    k.push = { x: 0, y: 0 };
    k.spin = k.air = k.airTotal = 0;
    this.events.push({ type: "respawn", kartId: k.id });
    const { along, lateral } = locate(k.pos);
    this.lateral.set(k.id, lateral);
    this.track(k, along, dt);
  }

  private collideKarts(): void {
    const min = 2 * KART.radius;
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i];
        const b = this.karts[j];
        if (!grounded(a) || !grounded(b)) {
          continue;
        }
        let dx = b.pos.x - a.pos.x;
        let dy = b.pos.y - a.pos.y;
        const d = Math.hypot(dx, dy);
        if (d >= min) {
          continue;
        }
        if (d === 0) {
          const angle = this.random() * 2 * Math.PI;
          dx = Math.cos(angle);
          dy = Math.sin(angle);
        } else {
          dx /= d;
          dy /= d;
        }
        const mid: Vec2 = { x: (a.pos.x + b.pos.x) / 2, y: (a.pos.y + b.pos.y) / 2 };
        a.pos = { x: mid.x - (dx * min) / 2, y: mid.y - (dy * min) / 2 };
        b.pos = { x: mid.x + (dx * min) / 2, y: mid.y + (dy * min) / 2 };
        bounce(a, -dx, -dy);
        bounce(b, dx, dy);
        const pair = `${a.id}\n${b.id}`;
        const last = this.lastBump.get(pair);
        if (last === undefined || this.time - last >= BUMP_EVENT_GAP) {
          this.lastBump.set(pair, this.time);
          this.events.push({ type: "bump", x: mid.x, y: mid.y });
        }
      }
    }
  }

  /** Holds `k` inside the fence, bouncing it inward on contact; returns its lateral offset after. */
  private fence(k: Kart, along: number, lateral: number): number {
    const limit = FENCE.offset - KART.radius;
    if (Math.abs(lateral) <= limit) {
      return lateral;
    }
    const side = Math.sign(lateral);
    const { pos, heading } = offset(along, side * limit);
    k.pos = pos;
    // Right of travel is heading + π/2; inward is the other way on the right-hand fence.
    bounce(k, -side * Math.cos(heading + Math.PI / 2), -side * Math.sin(heading + Math.PI / 2));
    const last = this.lastFence.get(k.id);
    if (last === undefined || this.time - last >= BUMP_EVENT_GAP) {
      this.lastFence.set(k.id, this.time);
      const contact = offset(along, side * FENCE.offset).pos;
      this.events.push({ type: "bump", x: contact.x, y: contact.y });
    }
    return side * limit;
  }

  private useItem(k: Kart): void {
    const item = k.item;
    if (this.phase !== "racing" || item === null) {
      return;
    }
    k.item = null;
    this.events.push({ type: "use", kartId: k.id, item });
    const fx = Math.cos(k.heading);
    const fy = Math.sin(k.heading);
    if (item === "banana" || item === "bomb") {
      const pos = { x: k.pos.x - fx * ITEM.trapBack, y: k.pos.y - fy * ITEM.trapBack };
      this.traps.push({ id: this.nextId++, kind: item, pos, owner: k.id, age: 0 });
      if (this.traps.length > ITEM.maxTraps) {
        this.traps.shift();
      }
    } else if (item === "rocket") {
      const order = this.standings();
      const ahead = this.karts.find((x) => x.id === order[order.indexOf(k.id) - 1]);
      this.rockets.push({
        id: this.nextId++,
        pos: { x: k.pos.x, y: k.pos.y },
        heading: k.heading,
        owner: k.id,
        target: ahead && ahead.finishedAt === null ? ahead.id : null,
        age: 0,
      });
    } else if (item === "shield") {
      k.shield = ITEM.shield;
    } else {
      k.boost = ITEM.boost;
    }
  }

  private updateBoxes(dt: number): void {
    for (const box of this.boxes) {
      box.respawn = Math.max(0, box.respawn - dt);
      for (const k of this.karts) {
        if (box.respawn > 0 || k.fall > 0 || !near(k, box.pos, ITEM.boxRadius)) {
          continue;
        }
        box.respawn = ITEM.boxRespawn;
        if (k.item === null) {
          const order = this.standings();
          k.item = rollItem(order.indexOf(k.id), order.length, this.random);
          this.events.push({ type: "pickup", kartId: k.id, item: k.item });
        }
      }
    }
  }

  private updateTraps(dt: number): void {
    for (const t of this.traps) {
      t.age += dt;
    }
    this.traps = this.traps.filter((t) => {
      const k = this.karts.find(
        (x) =>
          grounded(x) &&
          (x.id !== t.owner || t.age >= ITEM.grace) &&
          near(x, t.pos, ITEM.trapRadius),
      );
      if (!k) {
        return true;
      }
      this.hit(k, t.kind, t.pos);
      return false;
    });
  }

  private updateRockets(dt: number): void {
    this.rockets = this.rockets.filter((r) => {
      r.age += dt;
      if (r.age >= ITEM.rocketLife) {
        return false;
      }
      const target = this.karts.find((x) => x.id === r.target);
      if (target) {
        const want = Math.atan2(target.pos.y - r.pos.y, target.pos.x - r.pos.x);
        const turn = ITEM.rocketTurn * dt;
        r.heading += Math.max(-turn, Math.min(turn, angleDelta(r.heading, want)));
      }
      r.pos.x += Math.cos(r.heading) * ITEM.rocketSpeed * dt;
      r.pos.y += Math.sin(r.heading) * ITEM.rocketSpeed * dt;
      const k = this.karts.find(
        (x) => x.id !== r.owner && x.fall === 0 && near(x, r.pos, ITEM.rocketRadius),
      );
      if (!k) {
        return true;
      }
      this.hit(k, "rocket", r.pos);
      return false;
    });
  }

  /** A trap or rocket at `from` reaches `k`: a shield absorbs it, else spin (bomb: bounce away). */
  private hit(k: Kart, by: "banana" | "bomb" | "rocket", from: Vec2): void {
    const blocked = k.shield > 0;
    if (blocked) {
      k.shield = 0;
    } else if (by === "bomb") {
      const n = awayFrom(k, from);
      bounce(k, n.x, n.y);
    } else {
      k.spin = ITEM.spin;
    }
    this.events.push({ type: "hit", kartId: k.id, by, blocked });
  }
}
