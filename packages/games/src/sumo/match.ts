import type { GameResult } from "../types.ts";
import { RINGS, drumsAt, pickLayout, startPose } from "./arena.ts";
import type { Drum, LayoutId } from "./arena.ts";
import { findSpot, rollKind, takerOf } from "./pickups.ts";
import type { IcePatch, Pickup, PickupKind } from "./pickups.ts";
import {
  SUMO,
  canCharge,
  capSpeed,
  drive,
  fall,
  guards,
  holdInside,
  launch,
  massOf,
  newWrestler,
  radiusOf,
  remember,
  setMode,
  shove,
} from "./sumo.ts";
import type { Stats, Vec2, Wrestler } from "./sumo.ts";

export type SumoEvent =
  | { type: "round"; round: number; layout: LayoutId }
  | { type: "fight" }
  | { type: "launch"; id: string; power: number }
  /** `force` 0…1. */
  | { type: "hit"; by: string; to: string; pos: Vec2; force: number; blocked: boolean }
  /** `drum` = its index in `drums` at that moment. */
  | { type: "drum"; id: string; drum: number; pos: Vec2 }
  | { type: "dizzy"; id: string }
  | { type: "crack"; ring: number }
  | { type: "drop"; ring: number }
  | { type: "spawn"; pickup: Pickup }
  | { type: "pickup"; id: string; kind: PickupKind; pos: Vec2 }
  /** `last` = this fall ended the round. */
  | { type: "out"; id: string; by: string | null; pos: Vec2; last: boolean }
  | { type: "win"; id: string | null }
  | { type: "end" };

/** Two touching wrestlers; (nx, ny) is the unit vector from `a` to `b`. */
interface Contact {
  a: Wrestler;
  b: Wrestler;
  nx: number;
  ny: number;
  depth: number;
  /** Speed at which they close in, m/s. */
  approach: number;
}

/** Everyone's velocity before this step's contacts changed it. */
type Speeds = ReadonlyMap<Wrestler, Vec2>;

const SEPARATE_PASSES = 12;
const PUSHING = 0.01; // m/s into someone; anything slower is rounding

/** Out of control and fast: his contacts shove instead of push. */
const loose = (w: Wrestler): boolean => w.mode === "roll" || w.knocked > 0;

/**
 * Whether `w` holds off `other`, who is at unit direction (nx, ny) from him. Spikes only protect:
 * they do nothing for him when he walks into someone who is not ramming him.
 */
function holdsOff(w: Wrestler, other: Wrestler, nx: number, ny: number, vel: Speeds): boolean {
  if (w.spikes === 0) {
    return guards(w, nx, ny);
  }
  const own = vel.get(w)!.x * nx + vel.get(w)!.y * ny;
  const others = -(vel.get(other)!.x * nx + vel.get(other)!.y * ny);
  return own <= PUSHING || (loose(other) && others > own);
}

export class SumoMatch {
  readonly wrestlers: Array<Wrestler>;
  readonly stats: Map<string, Stats>;
  readonly wins: Map<string, number>;
  phase: "countdown" | "fight" | "roundEnd" | "over" = "countdown";
  /** Seconds spent in the phase. */
  phaseTime = 0;
  round = 0;
  layout: LayoutId = "cross";
  /** Seconds of fight this round. */
  time = 0;
  /** Current platform radius. */
  radius: number = RINGS[0];
  /** Index of the ring about to drop. */
  cracking: number | null = null;
  drums: Array<Drum> = [];
  pickups: Array<Pickup> = [];
  ice: Array<IcePatch> = [];

  /** Drawing runs up to a step behind and blends the last two: 0 = the one before, 1 = now. */
  fraction = 1;
  private timeBefore = 0;

  private random: () => number;
  private events: Array<SumoEvent> = [];
  /** Time not yet stepped. */
  private pending = 0;
  private dropped = 0;
  private nextPickup = 0;
  private nextId = 1;

  constructor(ids: Array<string>, random: () => number = Math.random) {
    this.random = random;
    this.wrestlers = ids.map(newWrestler);
    this.stats = new Map(
      ids.map((id) => [id, { knockouts: 0, drums: 0, selfOuts: 0, pickups: 0, blocked: 0 }]),
    );
    this.wins = new Map(ids.map((id) => [id, 0]));
    this.startRound(null);
  }

  input(id: string, data: unknown): void {
    const w = this.wrestlers.find((x) => x.id === id);
    if (!w || typeof data !== "object" || data === null) {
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
        w.stick = { x: x / length, y: y / length };
      }
      return;
    }
    if (!("button" in data) || data.button !== "dash") {
      return;
    }
    if (!("down" in data) || typeof data.down !== "boolean") {
      return;
    }
    // Acts at once, not in the next step, so a tap shorter than a step still launches.
    w.dash = data.down;
    if (w.dash) {
      this.charge(w);
    } else if (w.mode === "charge") {
      launch(w);
      this.events.push({ type: "launch", id: w.id, power: w.power });
    }
  }

  update(dt: number): void {
    this.pending += dt;
    // The tolerance keeps rounding from pushing a step into the next frame.
    while (this.pending >= SUMO.step - 1e-9 && this.phase !== "over") {
      this.pending -= SUMO.step;
      this.step(SUMO.step);
    }
    this.fraction = Math.min(1, Math.max(0, this.pending / SUMO.step));
  }

  /** `time` as it is to be drawn. */
  get drawnTime(): number {
    return this.timeBefore + (this.time - this.timeBefore) * this.fraction;
  }

  takeEvents(): Array<SumoEvent> {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Scores are round wins; knockouts break ties. */
  result(): GameResult {
    const wins = (id: string) => this.wins.get(id)!;
    const knockouts = (id: string) => this.stats.get(id)!.knockouts;
    return {
      scores: this.wrestlers
        .map((w) => w.id)
        .sort((a, b) => wins(b) - wins(a) || knockouts(b) - knockouts(a))
        .map((playerId) => ({ playerId, score: wins(playerId) })),
    };
  }

  private startRound(last: LayoutId | null): void {
    this.round++;
    this.phase = "countdown";
    this.phaseTime = 0;
    this.time = this.timeBefore = 0;
    this.radius = RINGS[0];
    this.cracking = null;
    this.dropped = 0;
    this.nextPickup = SUMO.pickup.every;
    this.pickups = [];
    this.ice = [];
    this.layout = pickLayout(this.random, last);
    this.drums = drumsAt(this.layout, 0);
    const count = this.wrestlers.length;
    this.wrestlers.forEach((w, i) => {
      // Seats turn by one each round, so nobody keeps a good one. Held input carries over.
      const pose = startPose((i + this.round - 1) % count, count);
      Object.assign(w, newWrestler(w.id), pose, { stick: w.stick, dash: w.dash });
      remember(w); // nobody is drawn on the way to his seat
    });
    this.events.push({ type: "round", round: this.round, layout: this.layout });
  }

  private step(dt: number): void {
    this.timeBefore = this.time;
    this.wrestlers.forEach(remember);
    this.phaseTime += dt;
    if (this.phase === "countdown") {
      this.drums = drumsAt(this.layout, 0);
      if (this.phaseTime >= SUMO.countdown - 1e-9) {
        this.phase = "fight";
        this.phaseTime = 0;
        this.events.push({ type: "fight" });
      }
      return;
    }

    const fighting = this.phase === "fight";
    if (fighting) {
      this.time += dt;
      this.shrink();
    }
    // Nobody walks past the rim limit; whoever was shoved past it may stay, but not go further.
    const limits = new Map(
      this.wrestlers.map((w) => [
        w,
        Math.max(Math.hypot(w.pos.x, w.pos.y), this.radius - SUMO.rim),
      ]),
    );
    for (const w of this.wrestlers) {
      this.move(w, dt, fighting, limits.get(w)!);
    }
    const speeds = new Map(this.wrestlers.map((w) => [w, { ...w.vel }]));
    this.collide(speeds);
    this.hitDrums();
    if (fighting) {
      this.updatePickups(dt); // before making room: a new giant needs more of it
    }
    this.separate(limits, speeds);
    if (fighting) {
      this.knockOut();
    } else if (this.phaseTime >= SUMO.roundEnd - 1e-9) {
      this.nextRound();
    }
  }

  /** Cracks and drops rings on time, then crumbles the core; what stood on the lost floor goes. */
  private shrink(): void {
    const { drops, warning, crumble } = SUMO.platform;
    const ring = this.dropped;
    if (ring < drops.length) {
      if (this.cracking === null && this.time >= drops[ring] - warning) {
        this.cracking = ring;
        this.events.push({ type: "crack", ring });
      }
      if (this.time >= drops[ring]) {
        this.dropped++;
        this.cracking = null;
        this.radius = RINGS[this.dropped];
        this.events.push({ type: "drop", ring });
      }
    } else {
      const gone = (this.time - drops[ring - 1]) / crumble;
      this.radius = RINGS[ring] * Math.max(0, 1 - gone);
    }
    const stands = (p: Vec2, reach = 0) => Math.hypot(p.x, p.y) + reach <= this.radius;
    this.drums = drumsAt(this.layout, this.time).filter((d) => stands(d.pos, d.radius));
    this.pickups = this.pickups.filter((p) => stands(p.pos));
    this.ice = this.ice.filter((p) => stands(p.pos));
  }

  /** Runs one wrestler's timers and mode changes, then moves him. */
  private move(w: Wrestler, dt: number, fighting: boolean, limit: number): void {
    w.modeTime += dt;
    if (w.mode === "out") {
      fall(w, dt);
      return;
    }
    w.giant = Math.max(0, w.giant - dt);
    w.spikes = Math.max(0, w.spikes - dt);
    w.touchedLeft = Math.max(0, w.touchedLeft - dt);
    if (w.touchedLeft === 0) {
      w.touchedBy = null;
    }

    if (w.mode === "charge") {
      w.power = Math.min(1, w.modeTime / SUMO.charge.full);
      if (w.modeTime > SUMO.charge.dizzyAfter) {
        setMode(w, "dizzy");
        this.events.push({ type: "dizzy", id: w.id });
      }
    } else if (
      (w.mode === "recover" && w.modeTime >= SUMO.recover) ||
      (w.mode === "dizzy" && w.modeTime >= SUMO.dizzy)
    ) {
      setMode(w, "walk");
    }
    if (w.dash) {
      this.charge(w);
    }

    const onIce = this.ice.some((p) => Math.hypot(p.pos.x - w.pos.x, p.pos.y - w.pos.y) < p.radius);
    // The winner cannot throw his round away by rolling off after it.
    drive(w, dt, limit, onIce, fighting, !fighting);
  }

  private charge(w: Wrestler): void {
    if (this.phase === "fight" && canCharge(w)) {
      setMode(w, "charge");
    }
  }

  private standing(): Array<Wrestler> {
    return this.wrestlers.filter((w) => w.mode !== "out");
  }

  private contacts(): Array<Contact> {
    const found: Array<Contact> = [];
    const all = this.standing();
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y);
        const depth = radiusOf(a) + radiusOf(b) - d;
        if (depth <= 0) {
          continue;
        }
        const nx = d === 0 ? Math.cos(a.heading) : (b.pos.x - a.pos.x) / d;
        const ny = d === 0 ? Math.sin(a.heading) : (b.pos.y - a.pos.y) / d;
        const approach = (a.vel.x - b.vel.x) * nx + (a.vel.y - b.vel.y) * ny;
        found.push({ a, b, nx, ny, depth, approach });
      }
    });
    return found;
  }

  /**
   * Shoves touching wrestlers apart. Every contact is worked out before any is applied, so the
   * order of the wrestlers does not matter.
   */
  private collide(speeds: Speeds): void {
    const plans = this.contacts()
      // The hardest contact last: it gets the credit when several touch him at once.
      .sort((p, q) => p.approach - q.approach)
      .map((c) => {
        const { a, b, nx, ny, approach } = c;
        const aGuards = holdsOff(a, b, nx, ny, speeds);
        const bGuards = holdsOff(b, a, -nx, -ny, speeds);
        const shoves = approach > SUMO.shove.minSpeed && (loose(a) || loose(b));
        const spiked = (aGuards && a.spikes > 0) || (bGuards && b.spikes > 0);
        const bounce = !shoves
          ? 0
          : spiked
            ? SUMO.spikes.bounce
            : aGuards || bGuards
              ? SUMO.guard.bounce
              : SUMO.shove.bounce;
        const ma = massOf(a, aGuards);
        const mb = massOf(b, bGuards);
        const impulse = ((1 + bounce) * Math.max(0, approach)) / (1 / ma + 1 / mb);
        // The attacker is whoever ran into a guard, else whoever closed in faster.
        const aSpeed = a.vel.x * nx + a.vel.y * ny;
        const bSpeed = -(b.vel.x * nx + b.vel.y * ny);
        const byA = aGuards === bGuards ? aSpeed >= bSpeed : bGuards;
        let da = impulse / ma;
        let db = impulse / mb;
        // A push can stop a wrestler with spikes but not move him back: the other one yields.
        if (a.spikes > 0) {
          const extra = Math.max(0, da - Math.max(0, aSpeed));
          da -= extra;
          db += extra;
        }
        if (b.spikes > 0) {
          const extra = Math.max(0, db - Math.max(0, bSpeed));
          db -= extra;
          da += extra;
        }
        return { ...c, aGuards, bGuards, shoves, byA, da, db };
      });

    for (const { a, b, nx, ny, approach, aGuards, bGuards, shoves, byA, da, db } of plans) {
      this.touch(a, b);
      this.touch(b, a);
      if (!shoves) {
        a.vel.x -= nx * da;
        a.vel.y -= ny * da;
        b.vel.x += nx * db;
        b.vel.y += ny * db;
        continue;
      }
      // A roll that is thrown back is over.
      if (a.mode === "roll" && bGuards) {
        setMode(a, "recover");
      }
      if (b.mode === "roll" && aGuards) {
        setMode(b, "recover");
      }
      shove(a, -nx * da, -ny * da, aGuards);
      shove(b, nx * db, ny * db, bGuards);
      const [by, to] = byA ? [a, b] : [b, a];
      const reach = radiusOf(a);
      const pos = { x: a.pos.x + nx * reach, y: a.pos.y + ny * reach };
      this.hit(by, to, pos, approach, byA ? bGuards : aGuards);
    }
  }

  private touch(w: Wrestler, by: Wrestler): void {
    w.touchedBy = by.id;
    w.touchedLeft = SUMO.credit;
  }

  private hit(by: Wrestler, to: Wrestler, pos: Vec2, speed: number, blocked: boolean): void {
    if (blocked) {
      this.stats.get(to.id)!.blocked++;
    }
    const force = Math.min(1, speed / SUMO.launch.max);
    this.events.push({ type: "hit", by: by.id, to: to.id, pos, force, blocked });
  }

  /** Bounces rolling wrestlers off the drums; the others just stop. */
  private hitDrums(): void {
    for (const w of this.standing()) {
      this.drums.forEach((d, drum) => {
        const dx = w.pos.x - d.pos.x;
        const dy = w.pos.y - d.pos.y;
        const distance = Math.hypot(dx, dy);
        if (distance === 0 || distance >= radiusOf(w) + d.radius) {
          return;
        }
        const nx = dx / distance;
        const ny = dy / distance;
        const inward = w.vel.x * nx + w.vel.y * ny;
        if (inward >= 0) {
          return;
        }
        const rolls = w.mode === "roll";
        const back = rolls ? 2 * inward : inward;
        w.vel.x -= back * nx;
        w.vel.y -= back * ny;
        if (rolls) {
          w.vel.x *= SUMO.drum.bounce;
          w.vel.y *= SUMO.drum.bounce;
          capSpeed(w);
          this.stats.get(w.id)!.drums++;
          const pos = { x: d.pos.x + nx * d.radius, y: d.pos.y + ny * d.radius };
          this.events.push({ type: "drum", id: w.id, drum, pos });
        }
      });
    }
  }

  /**
   * Moves overlapping bodies apart, the lighter one more, and all of them out of the drums. Only a
   * shove, or someone else moving into him, takes a wrestler past his limit.
   */
  private separate(limits: Map<Wrestler, number>, speeds: Speeds): void {
    // Stays carried for the whole step, or a drum beside him would squeeze him into the pusher.
    const carried = new Set<Wrestler>();
    const push = (w: Wrestler, dx: number, dy: number): void => {
      const before = Math.hypot(w.pos.x, w.pos.y);
      w.pos.x += dx;
      w.pos.y += dy;
      if (!carried.has(w) && !loose(w)) {
        holdInside(w, Math.max(before, limits.get(w)!));
      }
    };
    for (let pass = 0; pass < SEPARATE_PASSES; pass++) {
      const contacts = this.contacts();
      for (const { a, b, nx, ny, depth } of contacts) {
        const ma = massOf(a, holdsOff(a, b, nx, ny, speeds));
        const mb = massOf(b, holdsOff(b, a, -nx, -ny, speeds));
        const da = (depth * mb) / (ma + mb);
        const db = depth - da;
        if (a.vel.x * nx + a.vel.y * ny > PUSHING) {
          carried.add(b);
        }
        if (b.vel.x * nx + b.vel.y * ny < -PUSHING) {
          carried.add(a);
        }
        push(a, -nx * da, -ny * da);
        push(b, nx * db, ny * db);
      }
      let moved = contacts.length > 0;
      for (const w of this.standing()) {
        for (const d of this.drums) {
          const dx = w.pos.x - d.pos.x;
          const dy = w.pos.y - d.pos.y;
          const distance = Math.hypot(dx, dy);
          const depth = radiusOf(w) + d.radius - distance;
          if (distance > 0 && depth > 0) {
            push(w, (dx / distance) * depth, (dy / distance) * depth);
            moved = true;
          }
        }
      }
      if (!moved) {
        return;
      }
    }
  }

  private updatePickups(dt: number): void {
    for (const p of this.ice) {
      p.left -= dt;
    }
    this.ice = this.ice.filter((p) => p.left > 0);

    if (this.time >= this.nextPickup) {
      this.nextPickup += SUMO.pickup.every;
      // Not on a ring that is about to go.
      const safe = this.cracking === null ? this.radius : RINGS[this.cracking + 1];
      const pos =
        this.pickups.length < SUMO.pickup.max
          ? findSpot(this.random, safe, this.drums, this.wrestlers)
          : null;
      if (pos) {
        const pickup = { id: this.nextId++, kind: rollKind(this.random), pos };
        this.pickups.push(pickup);
        this.events.push({ type: "spawn", pickup });
      }
    }

    this.pickups = this.pickups.filter((p) => {
      const w = takerOf(p, this.wrestlers);
      if (w) {
        this.take(w, p);
      }
      return !w;
    });
  }

  private take(w: Wrestler, { kind, pos }: Pickup): void {
    this.stats.get(w.id)!.pickups++;
    this.events.push({ type: "pickup", id: w.id, kind, pos });
    if (kind === "giant") {
      w.giant = SUMO.giant.time;
    } else if (kind === "ice") {
      this.ice.push({ pos, radius: SUMO.ice.radius, left: SUMO.ice.time });
    } else if (kind === "spikes") {
      w.spikes = SUMO.spikes.time;
      w.knocked = 0;
      if (w.mode === "charge" || w.mode === "roll") {
        setMode(w, "walk");
      }
      // Spikes stop him dead: that heavy, a roll's speed would sweep everyone away.
      w.vel = { x: 0, y: 0 };
    } else {
      this.blast(w);
    }
  }

  /** Throws everyone near `by` away from him, harder the nearer they are. */
  private blast(by: Wrestler): void {
    const { radius, near, far } = SUMO.shockwave;
    for (const w of this.standing()) {
      const dx = w.pos.x - by.pos.x;
      const dy = w.pos.y - by.pos.y;
      const d = Math.hypot(dx, dy);
      if (w === by || d === 0 || d > radius) {
        continue;
      }
      const nx = dx / d;
      const ny = dy / d;
      const guarding = guards(w, -nx, -ny);
      const speed = near + (far - near) * (d / radius);
      const push = speed / massOf(w, guarding);
      this.touch(w, by);
      shove(w, nx * push, ny * push, guarding);
      this.hit(by, w, { ...w.pos }, speed, guarding);
    }
  }

  /** Takes out everyone whose floor is gone, and ends the round when at most one is left. */
  private knockOut(): void {
    const outs = this.standing().filter((w) => Math.hypot(w.pos.x, w.pos.y) >= this.radius);
    if (outs.length === 0) {
      return;
    }
    for (const w of outs) {
      setMode(w, "out");
    }
    const left = this.standing();
    // Someone alone in the match plays on until he falls.
    const over = left.length === 0 || (left.length === 1 && this.wrestlers.length > 1);
    for (const w of outs) {
      if (w.touchedBy === null) {
        this.stats.get(w.id)!.selfOuts++;
      } else {
        this.stats.get(w.touchedBy)!.knockouts++;
      }
      this.events.push({ type: "out", id: w.id, by: w.touchedBy, pos: { ...w.pos }, last: over });
    }
    if (!over) {
      return;
    }
    this.phase = "roundEnd";
    this.phaseTime = 0;
    this.cracking = null;
    const winner = left[0] ?? null;
    if (winner) {
      this.wins.set(winner.id, this.wins.get(winner.id)! + 1);
      if (winner.mode === "charge") {
        setMode(winner, "walk");
      }
    }
    this.events.push({ type: "win", id: winner?.id ?? null });
  }

  private nextRound(): void {
    if ([...this.wins.values()].some((n) => n >= SUMO.wins)) {
      this.phase = "over";
      this.events.push({ type: "end" });
    } else {
      this.startRound(this.layout);
    }
  }
}
