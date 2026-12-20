import type { GameResult } from "../types.ts";
import type { ItemKind, Kart } from "./kart.ts";
import { KART, driveKart, newKart } from "./kart.ts";
import type { Vec2 } from "./track.ts";
import {
  CHECKPOINTS,
  SCENERY,
  TRACK,
  TRACK_LENGTH,
  checkpointOf,
  gridSlots,
  locate,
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
  | { type: "end" };

const SEGMENT = TRACK_LENGTH / CHECKPOINTS;
const WRONG_WAY_SPEED = 2; // m/s
const WRONG_WAY_DELAY = 1; // s
const BUMP_EVENT_GAP = 0.3; // s, per pair

/** Signed shortest difference b − a along the closed track, in (−L/2, L/2]. */
function alongDelta(a: number, b: number): number {
  const d = (((b - a) % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  return d > TRACK_LENGTH / 2 ? d - TRACK_LENGTH : d;
}

/** Pushes `k` at RACE.bump m/s along unit (nx, ny) and slows it. */
function bounce(k: Kart, nx: number, ny: number): void {
  k.push = { x: nx * RACE.bump, y: ny * RACE.bump };
  k.speed *= RACE.bumpKeep;
}

export class Race {
  phase: "countdown" | "racing" | "done" = "countdown";
  countdown: number = RACE.countdown;
  time = 0;
  karts: Array<Kart>;

  private random: () => number;
  private events: Array<RaceEvent> = [];
  private along = new Map<string, number>();
  private wrongTime = new Map<string, number>();
  private lastBump = new Map<string, number>();
  private firstFinish: number | null = null;

  constructor(ids: Array<string>, random: () => number = Math.random) {
    this.random = random;
    const slots = gridSlots(ids.length);
    this.karts = ids.map((id, i) => {
      const k = newKart(id, slots[i].pos, slots[i].heading);
      k.nextCheckpoint = 1;
      this.along.set(id, locate(k.pos).along);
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
    } else if (data.button === "item" && data.down) {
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
      const { along, lateral } = locate(k.pos);
      driveKart(k, dt, Math.abs(lateral) > TRACK.width / 2);
      this.track(k, along, dt);
    }
    this.collideKarts();
    for (const k of this.karts) {
      this.collideScenery(k);
    }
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

  private collideKarts(): void {
    const min = 2 * KART.radius;
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i];
        const b = this.karts[j];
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

  private collideScenery(k: Kart): void {
    for (const o of SCENERY) {
      const min = KART.radius + o.radius;
      const dx = k.pos.x - o.pos.x;
      const dy = k.pos.y - o.pos.y;
      const d = Math.hypot(dx, dy);
      if (d >= min) {
        continue;
      }
      // A kart exactly on the centre is pushed back the way it faces.
      const nx = d === 0 ? -Math.cos(k.heading) : dx / d;
      const ny = d === 0 ? -Math.sin(k.heading) : dy / d;
      k.pos = { x: o.pos.x + nx * min, y: o.pos.y + ny * min };
      bounce(k, nx, ny);
    }
  }

  /** Items are not in the race yet. */
  private useItem(_k: Kart): void {}
}
