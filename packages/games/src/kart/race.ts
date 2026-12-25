import type { GameResult } from "../types.ts";
import type { ItemKind, Kart } from "./kart.ts";
import {
  BLAST,
  HELP,
  JUMP,
  KART,
  driveKart,
  grounded,
  helpedTurn,
  newKart,
  straighten,
} from "./kart.ts";
import { ITEM, rollItem } from "./items.ts";
import type { Vec2 } from "./track.ts";
import {
  BOX_ROWS,
  CHECKPOINTS,
  CUT_LENGTH,
  FENCE,
  KICKERS,
  PAD,
  PADS,
  POUNCE,
  SEGMENT,
  SHORTCUT,
  TRACK,
  alongDelta,
  angleDelta,
  apart,
  checkpointOf,
  cutAlong,
  cutLocate,
  cutPointAt,
  gridSlots,
  locate,
  offset,
  pointAt,
} from "./track.ts";
import { RACE, CAT } from "./config.ts";

export { RACE, CAT };

export type Harm = "banana" | "bomb" | "rocket" | "cat";

export type RaceEvent =
  | { type: "go" }
  | { type: "lap"; kartId: string; lap: number }
  | { type: "finish"; kartId: string; place: number }
  | { type: "bump"; x: number; y: number }
  | { type: "pickup"; kartId: string; item: ItemKind }
  | { type: "use"; kartId: string; item: ItemKind }
  | { type: "hit"; kartId: string; by: Harm; blocked: boolean }
  | { type: "cat"; phase: "warn" | "out" }
  | { type: "jump"; kartId: string }
  | { type: "fall"; kartId: string }
  | { type: "respawn"; kartId: string }
  | { type: "end" };

export interface Box {
  along: number;
  pos: Vec2;
  /** Seconds until it is back; 0 = present. */
  respawn: number;
}

export interface Trap {
  id: number;
  kind: "banana" | "bomb";
  pos: Vec2;
  /** The track position it was dropped at. */
  along: number;
  cut: number | null;
  owner: string;
  age: number;
}

export interface Rocket {
  id: number;
  pos: Vec2;
  heading: number;
  /** Where it is along the lap. */
  along: number;
  owner: string;
  target: string | null;
  age: number;
}

const WRONG_WAY_SPEED = 2; // m/s
const WRONG_WAY_DELAY = 1; // s
const BUMP_EVENT_GAP = 0.3; // s, per pair of karts, or per kart at the fence

/** Pushes `k` at `push` m/s along unit (nx, ny) and slows it; an airborne kart keeps its speed. */
function bounce(k: Kart, nx: number, ny: number, push = RACE.bump, keep = RACE.bumpKeep): void {
  k.push = { x: nx * push, y: ny * push };
  if (k.air === 0) {
    k.speed *= keep;
  }
}

/** Unit vector from `p` to the kart; a kart exactly on `p` gets the way back from its facing. */
function awayFrom(k: Kart, p: Vec2): Vec2 {
  const dx = k.pos.x - p.x;
  const dy = k.pos.y - p.y;
  const d = Math.hypot(dx, dy);
  return d === 0 ? { x: -Math.cos(k.heading), y: -Math.sin(k.heading) } : { x: dx / d, y: dy / d };
}

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

function near(k: Kart, p: Vec2, radius: number): boolean {
  return distance(k.pos, p) < KART.radius + radius;
}

/** Distance raced: whole laps and checkpoints passed, plus the way into the current segment. */
export function progress(k: Kart): number {
  const passed = (k.nextCheckpoint - 1 + CHECKPOINTS) % CHECKPOINTS;
  return (k.lap * CHECKPOINTS + passed) * SEGMENT + alongDelta(passed * SEGMENT, k.along);
}

/** What the cat is doing, and the seconds left of it. */
export interface Cat {
  phase: "rest" | "warn" | "out";
  left: number;
  /** The side of the road it is on, as the lateral sign; it swaps with every jump. */
  side: number;
}

export class Race {
  phase: "countdown" | "racing" | "done" = "countdown";
  countdown: number = RACE.countdown;
  time = 0;
  /** Players first, in join order, then bots. */
  karts: Array<Kart>;
  readonly players: ReadonlyArray<Kart>;
  boxes: Array<Box> = BOX_ROWS.map(({ along, pos }) => ({ along, pos: { ...pos }, respawn: 0 }));
  traps: Array<Trap> = [];
  rockets: Array<Rocket> = [];
  cat: Cat = { phase: "rest", left: CAT.rest[1], side: POUNCE.side };

  private random: () => number;
  private events: Array<RaceEvent> = [];
  /** Seconds each kart (by id) has been driving the wrong way. */
  private wrongTime = new Map<string, number>();
  /** Time of the last bump event per source: a pair of karts, or a kart at the fence. */
  private lastBump = new Map<string, number>();
  private firstFinish: number | null = null;
  private nextId = 1;
  /** Karts the cat's current jump has already caught. */
  private pounced = new Set<string>();

  constructor(
    ids: Array<string>,
    random: () => number = Math.random,
    bots: ReadonlyArray<string> = [],
  ) {
    this.random = random;
    const all = [...ids, ...bots];
    const slots = gridSlots(all.length);
    this.karts = all.map((id, i) => {
      // Bots start in front, so players have karts to chase from the first metre.
      const slot = slots[(i + bots.length) % all.length];
      const k = newKart(id, slot.pos, slot.heading);
      Object.assign(k, locate(k.pos));
      this.wrongTime.set(id, 0);
      return k;
    });
    this.players = this.karts.slice(0, ids.length);
  }

  input(id: string, data: unknown): void {
    const k = this.karts.find((x) => x.id === id);
    if (!k || typeof data !== "object" || data === null) {
      return;
    }
    if ("stick" in data) {
      const s = data.stick;
      if (
        typeof s === "object" &&
        s &&
        "x" in s &&
        typeof s.x === "number" &&
        Number.isFinite(s.x)
      ) {
        k.controls.steer = Math.max(-1, Math.min(1, s.x));
      }
      return;
    }
    if (!("down" in data) || typeof data.down !== "boolean" || !("button" in data)) {
      return;
    }
    if (data.button === "a") {
      k.controls.gas = data.down;
    } else if (data.button === "b") {
      k.controls.brake = data.down;
    } else if (data.button === "x" && data.down) {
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
    this.standings().forEach((id, i) => {
      this.karts.find((k) => k.id === id)!.behind = i;
    });
    for (const k of this.karts) {
      if (k.fall > 0) {
        this.falling(k, dt);
        continue;
      }
      const before = { along: k.along, cut: k.cut };
      // Off-road from the previous substep's position, so each substep locates a kart once.
      const offRoad = k.cut === null && Math.abs(k.lateral) > TRACK.width / 2;
      if (this.players.includes(k)) {
        const way = this.wayOf(k);
        // Not while backing out of somewhere or going the wrong way on purpose.
        driveKart(k, dt, offRoad, k.speed > 0 ? helpedTurn(k, way) : 1);
        straighten(k, way, dt);
      } else {
        driveKart(k, dt, offRoad);
      }
      this.locateKart(k, dt);
      this.jumps(k, before);
      this.pads(k);
    }
    this.collideKarts();
    this.updateBoxes(dt);
    this.updateTraps(dt);
    this.updateRockets(dt);
    this.updateCat(dt);
    // Only players decide the end: nobody waits for a bot or is timed out by one.
    const finished = this.players.every((k) => k.finishedAt !== null);
    const timedOut =
      this.firstFinish !== null && this.time - this.firstFinish >= RACE.finishTimeout - 1e-9;
    if (finished || timedOut) {
      this.phase = "done";
      this.events.push({ type: "end" });
    }
  }

  /** The way ahead of a kart, rad: along the board to its middle, or along the road. */
  private wayOf(k: Kart): number {
    if (k.cut !== null) {
      return cutPointAt(k.cut).heading - k.lateral * HELP.centre;
    }
    const road = pointAt(k.along).heading;
    const past = alongDelta(SHORTCUT.from, k.along);
    const board = cutPointAt(Math.max(0, past)).heading;
    const off = (way: number) => Math.abs(angleDelta(k.heading, way));
    // Where the board leaves the road, one that heads for it is left to choose.
    return past > 0 && past < 40 && off(board) < off(road) ? k.heading : road;
  }

  /**
   * Finds where the kart now is, on the road or on the shortcut board, and keeps it inside the fence.
   * A kart that leaves the board on the ground falls.
   */
  private locateKart(k: Kart, dt: number): void {
    const hint = k.cut === null ? k.along : k.cut < CUT_LENGTH / 2 ? SHORTCUT.from : SHORTCUT.to;
    const road = locate(k.pos, hint);
    const fromRoad = distance(k.pos, pointAt(road.along).pos);
    // The board is only looked for near its ends, or by a kart already on it.
    const nearEnd = [SHORTCUT.from, SHORTCUT.to].some(
      (a) => Math.abs(alongDelta(a, road.along)) < 60,
    );
    const board = k.cut !== null || nearEnd ? cutLocate(k.pos) : null;
    const onBoard = board !== null && distance(k.pos, cutPointAt(board.along).pos) <= SHORTCUT.half;

    if (onBoard && fromRoad > TRACK.width / 2) {
      this.board(k, board.along, board.lateral, dt);
    } else if (board === null || k.cut === null || fromRoad <= FENCE.offset - KART.radius) {
      k.cut = null;
      k.lateral = this.fence(k, road.along, road.lateral);
      this.track(k, road.along, dt);
    } else {
      this.board(k, board.along, board.lateral, dt);
      if (grounded(k)) {
        this.fall(k);
      }
    }
  }

  private board(k: Kart, d: number, lateral: number, dt: number): void {
    k.cut = d;
    k.lateral = lateral;
    this.track(k, cutAlong(d), dt);
  }

  /** Moves the kart to `along`: checkpoints, laps, finish and wrong-way timing. */
  private track(k: Kart, along: number, dt: number): void {
    const delta = alongDelta(k.along, along);
    k.along = along;
    if (delta > 0) {
      this.wrongTime.set(k.id, 0);
    } else if (delta < 0 && k.speed > WRONG_WAY_SPEED) {
      this.wrongTime.set(k.id, this.wrongTime.get(k.id)! + dt);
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
      if (this.players.includes(k)) {
        this.firstFinish ??= this.time;
      }
      const place = this.karts.filter((x) => x.finishedAt !== null).length;
      this.events.push({ type: "finish", kartId: k.id, place });
    }
  }

  /** Launches a grounded kart that crossed a ramp lip forward; drops one in the board's hole. */
  private jumps(k: Kart, before: { along: number; cut: number | null }): void {
    if (!grounded(k) || k.speed <= 0) {
      if (grounded(k) && this.inHole(k)) {
        this.fall(k);
      }
      return;
    }
    const crossed =
      k.cut === null
        ? KICKERS.some((lip) => before.along < lip && lip <= k.along)
        : before.cut !== null && before.cut < SHORTCUT.jump.lip && SHORTCUT.jump.lip <= k.cut;
    if (crossed) {
      k.air = k.flight = k.speed * (k.cut === null ? JUMP.hopPerSpeed : JUMP.airPerSpeed);
      if (k.cut !== null) {
        // The ramp lines it up with the middle of the board where it comes down.
        const down = cutPointAt(k.cut + k.speed * k.flight).pos;
        k.heading = Math.atan2(down.y - k.pos.y, down.x - k.pos.x);
      }
      this.events.push({ type: "jump", kartId: k.id });
    } else if (this.inHole(k)) {
      this.fall(k);
    }
  }

  private inHole(k: Kart): boolean {
    const { lip, gap } = SHORTCUT.jump;
    return k.cut !== null && k.cut >= lip && k.cut < lip + gap;
  }

  private fall(k: Kart): void {
    k.fall = JUMP.fallTime;
    k.hop = 0;
    this.events.push({ type: "fall", kartId: k.id });
  }

  /** Boosts a grounded kart on a boost pad; a longer boost it already has is kept. */
  private pads(k: Kart): void {
    const on = PADS.some(
      (p) =>
        k.cut === null &&
        Math.abs(alongDelta(p.along, k.along)) < PAD.length / 2 &&
        Math.abs(k.lateral - p.lateral) < PAD.width / 2 + KART.radius,
    );
    if (on && grounded(k)) {
      k.boost = Math.max(k.boost, PAD.boost);
    }
  }

  /** Counts a fall down; at its end puts the kart back before the shortcut, stopped. */
  private falling(k: Kart, dt: number): void {
    k.fall = Math.max(0, k.fall - dt);
    if (k.fall > 0) {
      return;
    }
    const back = SHORTCUT.from - JUMP.respawnBack;
    const { pos, heading } = pointAt(back);
    k.pos = pos;
    k.heading = heading;
    k.speed = 0;
    k.push = { x: 0, y: 0 };
    k.spin = k.air = 0;
    k.cut = null;
    k.lateral = 0;
    this.events.push({ type: "respawn", kartId: k.id });
    this.track(k, back, dt);
  }

  private collideKarts(): void {
    const min = 2 * KART.radius;
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i];
        const b = this.karts[j];
        if (!grounded(a) || !grounded(b) || apart(a.along, b.along)) {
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
        this.bumpEvent(`${a.id}\n${b.id}`, mid);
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
    // Inward: toward the centre line, which is `limit` m away.
    const centre = offset(along, 0).pos;
    // How squarely it ran into the fence, 0…1; going along the road it is also turned back along it.
    const off = angleDelta(k.heading, heading);
    const square = Math.abs(Math.sin(off));
    const [graze, headOn] = RACE.fenceKeep;
    const push = RACE.bump * (0.4 + 0.6 * square);
    bounce(
      k,
      (centre.x - k.pos.x) / limit,
      (centre.y - k.pos.y) / limit,
      push,
      graze + (headOn - graze) * square,
    );
    if (k.air === 0 && Math.cos(off) > 0) {
      k.heading += Math.max(-RACE.fenceTurn, Math.min(RACE.fenceTurn, off));
    }
    this.bumpEvent(`fence\n${k.id}`, offset(along, side * FENCE.offset).pos);
    return side * limit;
  }

  /** Emits a bump at `at`, at most once per BUMP_EVENT_GAP for the same `source`. */
  private bumpEvent(source: string, at: Vec2): void {
    const last = this.lastBump.get(source);
    if (last === undefined || this.time - last >= BUMP_EVENT_GAP) {
      this.lastBump.set(source, this.time);
      this.events.push({ type: "bump", x: at.x, y: at.y });
    }
  }

  private useItem(k: Kart): void {
    const item = k.item;
    if (this.phase !== "racing" || item === null || k.fall > 0) {
      return;
    }
    k.item = null;
    this.events.push({ type: "use", kartId: k.id, item });
    const fx = Math.cos(k.heading);
    const fy = Math.sin(k.heading);
    if (item === "banana" || item === "bomb") {
      const pos = { x: k.pos.x - fx * ITEM.trapBack, y: k.pos.y - fy * ITEM.trapBack };
      const { along, cut } = k;
      this.traps.push({ id: this.nextId++, kind: item, pos, along, cut, owner: k.id, age: 0 });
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
        along: k.along,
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
        // Not `grounded`: an airborne kart grabs a box it flies through.
        if (box.respawn > 0 || k.fall > 0 || !near(k, box.pos, ITEM.boxRadius)) {
          continue;
        }
        box.respawn = ITEM.boxRespawn;
        if (k.item === null) {
          k.item = rollItem(this.random);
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
          !apart(t.along, x.along) &&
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
      r.along = locate(r.pos, r.along).along;
      const k = this.karts.find(
        // Not `grounded`: a rocket hits an airborne kart too.
        (x) =>
          x.id !== r.owner &&
          x.fall === 0 &&
          !apart(r.along, x.along) &&
          near(x, r.pos, ITEM.rocketRadius),
      );
      if (!k) {
        return true;
      }
      this.hit(k, "rocket", r.pos);
      return false;
    });
  }

  /** The cat rests, warns, then jumps across the road, spinning what it lands on. */
  private updateCat(dt: number): void {
    const cat = this.cat;
    cat.left -= dt;
    if (cat.left <= 0) {
      if (cat.phase === "out") {
        const [from, to] = CAT.rest;
        cat.phase = "rest";
        cat.left = from + this.random() * (to - from);
        // It is across now, and jumps back the other way.
        cat.side = -cat.side;
        return;
      }
      cat.phase = cat.phase === "rest" ? "warn" : "out";
      cat.left = cat.phase === "warn" ? CAT.warn : CAT.out;
      this.pounced.clear();
      this.events.push({ type: "cat", phase: cat.phase });
    }
    const down = cat.phase === "out" && cat.left >= CAT.leap && cat.left <= CAT.out - CAT.leap;
    if (!down) {
      return;
    }
    for (const k of this.karts) {
      const under =
        grounded(k) &&
        k.cut === null &&
        Math.abs(alongDelta(POUNCE.along, k.along)) < POUNCE.length / 2 &&
        k.lateral * cat.side > -KART.radius;
      if (under && !this.pounced.has(k.id)) {
        this.pounced.add(k.id);
        this.hit(k, "cat", k.pos);
      }
    }
  }

  /** A trap, rocket or the cat at `from` reaches `k`: a shield absorbs it, else spin (bomb: thrown). */
  private hit(k: Kart, by: Harm, from: Vec2): void {
    const blocked = k.shield > 0;
    if (blocked) {
      k.shield = 0;
    } else if (by === "bomb") {
      const n = awayFrom(k, from);
      bounce(k, n.x, n.y, BLAST.push, BLAST.keep);
      k.hop = BLAST.hopTime;
    } else {
      k.spin = ITEM.spin;
    }
    this.events.push({ type: "hit", kartId: k.id, by, blocked });
  }
}
