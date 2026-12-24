import type { GameResult } from "../types.ts";
import { beyond, isHeld, flip, makeBoard, open, slide, unfair } from "./board.ts";
import type { Board, PlaceKind, Tile } from "./board.ts";
import { newCaravan } from "./caravan.ts";
import type { Caravan } from "./caravan.ts";
import { FLIPSIDE, KINDS } from "./config.ts";
import type { Kind } from "./config.ts";
import { HEADINGS, SIDE, apart, distance } from "./hex.ts";
import type { Vec2 } from "./hex.ts";
import { findWay, wayCost } from "./path.ts";
import { damage, pace, pickFoe, reach } from "./units.ts";
import type { Unit } from "./units.ts";

export type How = "collect" | "conquer" | "capture";

export type FlipsideEvent =
  | { type: "start" }
  | { type: "flip"; tile: Tile }
  | { type: "shot"; from: Vec2; to: Vec2; castle: boolean }
  | { type: "hit"; pos: Vec2 }
  | { type: "die"; pos: Vec2; owner: string }
  | { type: "join"; id: string; pos: Vec2; how: "hired" | "found" | "free" }
  | { type: "send"; id: string; at: Vec2 }
  | { type: "recall"; id: string }
  | { type: "guard"; id: string; pos: Vec2; on: boolean }
  | { type: "capture"; id: string; tile: Tile }
  | { type: "gem"; tile: Tile }
  | { type: "load"; id: string; pos: Vec2 }
  | { type: "deliver"; id: string; gems: number; pos: Vec2 }
  | { type: "bank"; from: Tile; to: Tile }
  | { type: "robbed"; id: string; by: string; pos: Vec2 }
  | { type: "wall"; id: string; by: string; left: number }
  | { type: "siege"; id: string; by: string }
  | { type: "rumble"; pos: Vec2 }
  | { type: "tunnel"; from: Vec2; to: Vec2 }
  | { type: "boat"; id: string; pos: Vec2 }
  | { type: "no"; id: string }
  | { type: "dragon"; pos: Vec2 }
  | { type: "hoard"; id: string }
  | { type: "end"; winner: string; how: How };

export interface King {
  id: string;
  pos: Vec2;
  before: Vec2;
  heading: number;
  stick: Vec2;
  /** A is held; where it is dragged. */
  aiming: boolean;
  aim: Vec2 | null;
  gold: number;
  /** Gems it has in the bank. */
  gems: number;
  castle: Castle;
  /** The hiring menu: which of `KINDS` is picked, and whether the stick is still pushed over. */
  menu: { pick: number; held: boolean } | null;
  boat: boolean;
  /** s left until the tunnel takes it. */
  tunnel: number;
  /** The hex it is turning over, and for how long. */
  push: { tile: Tile; time: number } | null;
  /** s it has had no units. */
  alone: number;
}

export interface Castle {
  owner: string;
  tile: Tile;
  /** What the outer and the inner wall still take. */
  walls: [number, number];
  /** s until the next shot. */
  wait: number;
}

export interface Wanderer {
  id: number;
  kind: Kind;
  pos: Vec2;
  before: Vec2;
  to: Tile;
}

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

export class FlipsideMatch {
  readonly board: Board;
  readonly kings: Array<King>;
  readonly castles: Array<Castle>;
  readonly caravans: Array<Caravan>;
  units: Array<Unit> = [];
  wanderers: Array<Wanderer> = [];
  /** Whether the dragon has come. Who takes its gold is on the hex. */
  dragon = false;
  bank: Tile;
  winner: { id: string; how: How } | null = null;
  phase: "countdown" | "play" | "over" = "countdown";
  /** Seconds spent in the phase. */
  phaseTime = 0;
  /** Seconds of play. */
  time = 0;
  /** Drawing runs up to a step behind and blends the last two: 0 = the one before, 1 = now. */
  fraction = 1;

  private random: () => number;
  private events: Array<FlipsideEvent> = [];
  private pending = 0;
  private nextId = 1;
  private nextWanderer = 0;

  constructor(ids: ReadonlyArray<string>, random: () => number = Math.random) {
    this.random = random;
    this.board = makeBoard(ids, random);
    this.bank = this.board.tiles.find((t) => t.place === "bank")!;
    this.castles = this.board.castles.map((tile) => ({
      owner: tile.owner!,
      tile,
      walls: [FLIPSIDE.castle.walls[0], FLIPSIDE.castle.walls[1]],
      wait: 0,
    }));
    this.kings = ids.map((id) => {
      const castle = this.castles.find((c) => c.owner === id)!;
      const { x, y } = castle.tile.at;
      const pos = { x, y: y + 1.9 };
      return {
        id,
        pos,
        before: { ...pos },
        heading: Math.PI / 2,
        stick: { x: 0, y: 0 },
        aiming: false,
        aim: null,
        gold: FLIPSIDE.gold.start,
        gems: 0,
        castle,
        menu: null,
        boat: false,
        tunnel: 0,
        push: null,
        alone: 0,
      };
    });
    this.caravans = this.kings.map((k) =>
      newCaravan(k.id, FLIPSIDE.caravan.health, k.castle.tile.at),
    );
    for (const king of this.kings) {
      KINDS.forEach((kind, i) => this.join(king.id, kind, king.pos.x + (i - 1) * 0.9, king.pos.y));
    }
    for (let i = 0; i < FLIPSIDE.wanderers.count; i++) {
      this.wander();
    }
  }

  king(id: string): King | undefined {
    return this.kings.find((k) => k.id === id);
  }

  party(id: string): Array<Unit> {
    return this.units.filter((u) => u.owner === id);
  }

  /** Whether `id` holds a place of this kind. */
  holds(id: string, place: PlaceKind): boolean {
    return this.board.tiles.some((t) => t.place === place && t.owner === id);
  }

  /** Whether `id` can go on a hex: it lies open and is not behind another's walls. */
  free(id: string): (t: Tile) => boolean {
    return (t) => open(t) && !this.walled(t, id);
  }

  /** The one who wanders within a king's reach. */
  wandererNear({ pos }: King): Wanderer | null {
    const near = this.wanderers
      .filter((w) => this.board.at(w.pos)?.faceUp && apart(w.pos, pos) < FLIPSIDE.wanderers.reach)
      .sort((a, b) => apart(a.pos, pos) - apart(b.pos, pos));
    return near[0] ?? null;
  }

  /** The river hex beside a king on land, if there is one near enough to get in a boat. */
  shoreNear({ pos }: King): Tile | null {
    const tile = this.board.at(pos);
    let best: Tile | null = null;
    let nearest = 1.6;
    tile?.next.forEach((n, i) => {
      const { x, y } = HEADINGS[i];
      const far = SIDE - (pos.x - tile.at.x) * x - (pos.y - tile.at.y) * y;
      if (n?.ground === "river" && n.faceUp && far < nearest) {
        best = n;
        nearest = far;
      }
    });
    return best;
  }

  /** Takes what the stick-aim-bx layout sends. */
  input(id: string, data: unknown): void {
    const king = this.king(id);
    if (!king || typeof data !== "object" || data === null) {
      return;
    }
    const stick = vector("stick" in data ? data.stick : null);
    if (stick) {
      king.stick = stick;
      this.choose(king);
    }
    const aim = vector("aim" in data ? data.aim : null);
    if (aim && king.aiming) {
      king.aim = Math.hypot(aim.x, aim.y) < 0.15 ? null : aim;
    }
    if (!("button" in data) || !("down" in data) || typeof data.down !== "boolean") {
      return;
    }
    const plays = this.phase === "play";
    if (data.button === "a") {
      if (data.down) {
        if (plays && king.menu) {
          this.hire(king, KINDS[king.menu.pick]);
        } else {
          king.aiming = plays;
        }
      } else {
        if (king.aiming && plays) {
          this.order(king);
        }
        king.aiming = false;
        king.aim = null;
      }
    } else if (data.down && plays) {
      if (data.button === "b") {
        this.use(king);
      } else if (data.button === "x") {
        this.guard(king);
      }
    }
  }

  update(dt: number): void {
    this.pending += dt;
    // The tolerance keeps rounding from pushing a step into the next frame.
    while (this.pending >= FLIPSIDE.step - 1e-9 && this.phase !== "over") {
      this.pending -= FLIPSIDE.step;
      this.step(FLIPSIDE.step);
    }
    this.fraction = Math.min(1, Math.max(0, this.pending / FLIPSIDE.step));
  }

  takeEvents(): Array<FlipsideEvent> {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** How near a king is to a win, 0…1. */
  progress(id: string): number {
    const taking = [...this.castles.map((c) => c.tile), this.board.hoard].flatMap((t) =>
      t.taker === id
        ? [t.taking / (t.place === "castle" ? FLIPSIDE.castle.hold : FLIPSIDE.dragon.hold)]
        : [],
    );
    return Math.max(this.king(id)!.gems / FLIPSIDE.goal, ...taking);
  }

  /** Scores are how near each was to a win, in percent, best first. */
  result(): GameResult {
    return {
      scores: this.kings
        .map(({ id }) => ({
          playerId: id,
          score: this.winner?.id === id ? 100 : Math.min(95, Math.round(this.progress(id) * 100)),
        }))
        .sort((a, b) => b.score - a.score),
    };
  }

  /** Puts a unit on the map for `owner`. */
  join(owner: string, kind: Kind, x: number, y: number): Unit {
    const unit: Unit = {
      id: this.nextId++,
      owner,
      kind,
      pos: { x, y },
      before: { x, y },
      health: FLIPSIDE.unit.health,
      order: { type: "follow" },
      wait: 0,
      calm: 0,
      recall: 0,
      aboard: false,
      way: null,
    };
    this.units.push(unit);
    return unit;
  }

  private walled(t: Tile, id: string): boolean {
    return (
      t.place === "castle" &&
      t.owner !== id &&
      this.castles.some((c) => c.tile === t && c.walls[1] > 0)
    );
  }

  private step(dt: number): void {
    for (const thing of [...this.kings, ...this.units, ...this.caravans, ...this.wanderers]) {
      thing.before.x = thing.pos.x;
      thing.before.y = thing.pos.y;
    }
    this.phaseTime += dt;
    if (this.phase === "countdown") {
      if (this.phaseTime >= FLIPSIDE.countdown - 1e-9) {
        this.phase = "play";
        this.phaseTime = 0;
        this.events.push({ type: "start" });
      }
      return;
    }
    this.time += dt;
    for (const t of this.board.tiles) {
      if (t.faceUp && t.age < FLIPSIDE.flip) {
        t.age += dt;
        if (t.age >= FLIPSIDE.flip) {
          this.board.version++;
        }
      }
    }
    if (!this.dragon && this.time >= FLIPSIDE.dragon.at) {
      this.dragon = true;
      this.turn(this.board.hoard);
      this.events.push({ type: "dragon", pos: this.board.hoard.at });
    }
    this.kings.forEach((k) => this.moveKing(k, dt));
    this.units.forEach((u) => this.moveUnit(u, dt));
    this.spread();
    this.caravans.forEach((c) => this.moveCaravan(c, dt));
    this.moveWanderers(dt);
    this.castles.forEach((c) => this.defend(c, dt));
    for (const u of this.units.filter((unit) => unit.health <= 0)) {
      this.events.push({ type: "die", pos: { ...u.pos }, owner: u.owner });
    }
    this.units = this.units.filter((u) => u.health > 0);
    this.board.tiles.forEach((t) => this.work(t, dt));
  }

  private turn(tile: Tile): void {
    if (!tile.faceUp) {
      flip(this.board, tile);
      this.events.push({ type: "flip", tile });
    }
  }

  // ---- Kings

  private moveKing(king: King, dt: number): void {
    const { speed, size, push, boat } = FLIPSIDE.king;
    const mine = this.party(king.id);
    king.alone = mine.length === 0 ? king.alone + dt : 0;
    if (king.alone >= FLIPSIDE.free) {
      const { x, y } = king.castle.tile.at;
      const unit = this.join(king.id, "spearman", x, y + 1.9);
      this.events.push({ type: "join", id: king.id, pos: { ...unit.pos }, how: "free" });
    }
    const tile = this.board.at(king.pos)!;
    const strength = Math.hypot(king.stick.x, king.stick.y);
    if (king.tunnel > 0) {
      king.tunnel -= strength > 0.5 ? king.tunnel : dt;
      if (king.tunnel <= 0 && strength <= 0.5) {
        this.pass(king, tile);
      }
      king.tunnel = Math.max(0, king.tunnel);
      return;
    }
    if (king.menu || strength < 0.15) {
      king.push = null;
      return;
    }
    king.heading = Math.atan2(king.stick.y, king.stick.x);
    const pace_ = king.boat
      ? boat
      : speed * (tile.ground === "desert" ? FLIPSIDE.ground.desert : 1);
    const by = { x: king.stick.x * pace_ * dt, y: king.stick.y * pace_ * dt };
    const land = this.free(king.id);
    const free = king.boat
      ? (t: Tile) => t.ground === "river" && t.faceUp && t.age >= FLIPSIDE.flip
      : land;
    const hit = slide(this.board, king.pos, by, size, free, !king.boat);
    // The face-down hex it pushes against most straight on turns over.
    const here = this.board.at(king.pos)!;
    let dark: Tile | null = null;
    let most = 0.6 * strength;
    for (const i of hit) {
      const n = here.next[i];
      const into = king.stick.x * HEADINGS[i].x + king.stick.y * HEADINGS[i].y;
      if (n && !n.faceUp && into > most) {
        dark = n;
        most = into;
      }
    }
    if (!dark) {
      king.push = null;
    } else if (king.push?.tile !== dark) {
      king.push = { tile: dark, time: dt };
    } else {
      king.push.time += dt;
      if (king.push.time >= push) {
        this.turn(dark);
        king.push = null;
      }
    }
  }

  /** The stick picks in the open menu, a step for each push to a side. */
  private choose({ menu, stick }: King): void {
    if (!menu) {
      return;
    }
    const over = Math.abs(stick.x) > 0.5;
    if (over && !menu.held) {
      menu.pick = (menu.pick + (stick.x > 0 ? 1 : KINDS.length - 1)) % KINDS.length;
    }
    menu.held = over;
  }

  private hire(king: King, kind: Kind): void {
    const price = FLIPSIDE.price[kind];
    if (king.gold < price) {
      this.events.push({ type: "no", id: king.id });
      return;
    }
    king.gold -= price;
    const party = this.party(king.id);
    if (party.length >= FLIPSIDE.party) {
      const worst = party.reduce((a, b) => (b.health < a.health ? b : a));
      this.units = this.units.filter((u) => u !== worst);
    }
    this.join(king.id, kind, king.pos.x + 0.6, king.pos.y + 0.4);
    this.events.push({ type: "join", id: king.id, pos: { ...king.pos }, how: "hired" });
  }

  /** B: whatever the king stands at. */
  private use(king: King): void {
    const tile = this.board.at(king.pos)!;
    if (king.menu) {
      king.menu = null;
      return;
    }
    if (king.boat) {
      this.goAshore(king, tile);
      return;
    }
    const wanderer = this.wandererNear(king);
    if (wanderer && this.party(king.id).length < FLIPSIDE.party) {
      this.wanderers = this.wanderers.filter((w) => w !== wanderer);
      const { x, y } = wanderer.pos;
      this.join(king.id, wanderer.kind, x, y);
      this.events.push({ type: "join", id: king.id, pos: { x, y }, how: "found" });
      return;
    }
    if (tile.place === "tavern") {
      king.menu = { pick: 1, held: Math.abs(king.stick.x) > 0.5 };
      return;
    }
    if (tile.place === "tunnel") {
      if (king.tunnel === 0) {
        king.tunnel = FLIPSIDE.tunnel.wait;
        this.events.push({ type: "rumble", pos: this.farEnd(tile).at });
      }
      return;
    }
    const river = this.shoreNear(king);
    if (river) {
      for (const u of this.followers(king)) {
        u.aboard = apart(u.pos, king.pos) < FLIPSIDE.tunnel.near;
      }
      const i = tile.next.indexOf(river);
      king.pos.x = tile.at.x + HEADINGS[i].x * (SIDE + 1);
      king.pos.y = tile.at.y + HEADINGS[i].y * (SIDE + 1);
      king.boat = true;
      this.events.push({ type: "boat", id: king.id, pos: { ...king.pos } });
      return;
    }
    this.events.push({ type: "no", id: king.id });
  }

  /** Out of the boat, on the side the stick points to or else the nearest. */
  private goAshore(king: King, tile: Tile): void {
    const free = this.free(king.id);
    let best = -1;
    let most = -Infinity;
    tile.next.forEach((n, i) => {
      if (n && n.ground !== "river" && free(n)) {
        const { x, y } = HEADINGS[i];
        const near = ((king.pos.x - tile.at.x) * x + (king.pos.y - tile.at.y) * y) / SIDE;
        const wish = near + 2 * (king.stick.x * x + king.stick.y * y);
        if (wish > most) {
          best = i;
          most = wish;
        }
      }
    });
    if (best < 0) {
      this.events.push({ type: "no", id: king.id });
      return;
    }
    const { x, y } = HEADINGS[best];
    king.pos.x = tile.at.x + x * (SIDE + 1);
    king.pos.y = tile.at.y + y * (SIDE + 1);
    king.boat = false;
    this.party(king.id)
      .filter((u) => u.aboard)
      .forEach((u, i) => {
        u.aboard = false;
        u.pos.x = king.pos.x + Math.cos(i * 1.3) * 0.5;
        u.pos.y = king.pos.y + Math.sin(i * 1.3) * 0.5;
      });
    this.events.push({ type: "boat", id: king.id, pos: { ...king.pos } });
  }

  private farEnd(tile: Tile): Tile {
    return this.board.tiles.find((t) => t.place === "tunnel" && t !== tile)!;
  }

  private pass(king: King, tile: Tile): void {
    const end = this.farEnd(tile);
    this.turn(end);
    end.age = FLIPSIDE.flip; // nobody comes out under a turning hex
    this.board.version++;
    const from = { ...king.pos };
    const along = this.followers(king).filter((u) => apart(u.pos, from) < FLIPSIDE.tunnel.near);
    king.pos = { x: end.at.x, y: end.at.y + 0.9 };
    king.before = { ...king.pos };
    along.forEach((u, i) => {
      u.pos = { x: end.at.x + (i - (along.length - 1) / 2) * 0.8, y: end.at.y + 1.7 };
      u.before = { ...u.pos };
    });
    this.events.push({ type: "tunnel", from, to: { ...king.pos } });
  }

  private followers(king: King): Array<Unit> {
    return this.units.filter((u) => u.owner === king.id && u.order.type === "follow");
  }

  /** Lets go of A: sends everybody who is no guard, or calls them back. */
  private order(king: King): void {
    if (king.boat) {
      return;
    }
    const goes = this.units.filter((u) => u.owner === king.id && u.order.type !== "guard");
    if (king.aim) {
      const at = {
        x: king.pos.x + king.aim.x * FLIPSIDE.send,
        y: king.pos.y + king.aim.y * FLIPSIDE.send,
      };
      goes.forEach((u) => {
        u.order = { type: "sent", at };
        u.recall = 0;
      });
      this.events.push({ type: "send", id: king.id, at });
    } else {
      goes.forEach((u) => {
        u.order = { type: "follow" };
        u.recall = FLIPSIDE.unit.recall;
      });
      this.events.push({ type: "recall", id: king.id });
    }
  }

  /** X: leaves the nearest unit here, or takes the guard along again. */
  private guard(king: King): void {
    const tile = this.board.at(king.pos)!;
    const mine = this.party(king.id);
    const there = mine.find((u) => u.order.type === "guard" && u.order.tile === tile);
    if (there) {
      there.order = { type: "follow" };
      this.events.push({ type: "guard", id: king.id, pos: { ...there.pos }, on: false });
      return;
    }
    const next = mine
      .filter((u) => u.order.type !== "guard" && !u.aboard && apart(u.pos, king.pos) < 6)
      .sort((a, b) => apart(a.pos, king.pos) - apart(b.pos, king.pos))[0];
    if (!next || king.boat) {
      this.events.push({ type: "no", id: king.id });
      return;
    }
    next.order = { type: "guard", at: { ...king.pos }, tile };
    this.events.push({ type: "guard", id: king.id, pos: { ...king.pos }, on: true });
  }

  // ---- Units

  private moveUnit(unit: Unit, dt: number): void {
    const king = this.king(unit.owner)!;
    unit.wait = Math.max(0, unit.wait - dt);
    unit.recall = Math.max(0, unit.recall - dt);
    unit.calm += dt;
    const { every, calm } = FLIPSIDE.barracks;
    if (
      unit.calm > calm &&
      unit.health < FLIPSIDE.unit.health &&
      this.holds(unit.owner, "barracks")
    ) {
      unit.health = Math.min(FLIPSIDE.unit.health, unit.health + dt / every);
    }
    if (unit.aboard) {
      const i = unit.id % 5;
      unit.pos.x = king.pos.x + Math.cos(i * 1.26) * 0.45;
      unit.pos.y = king.pos.y + Math.sin(i * 1.26) * 0.45;
      return;
    }
    if (unit.order.type === "sent" && apart(unit.pos, king.pos) > FLIPSIDE.unit.lost) {
      unit.order = { type: "follow" };
      unit.recall = FLIPSIDE.unit.recall;
    }
    const { order } = unit;
    const post = order.type === "follow" ? this.beside(king, unit) : order.at;
    const ground = this.board.at(unit.pos)!.ground;
    if (unit.recall === 0) {
      const anchor = order.type === "follow" ? king.pos : order.at;
      const foes = this.units.filter((u) => u.owner !== unit.owner && u.health > 0);
      const foe = pickFoe(unit, foes, anchor, ground);
      if (foe) {
        if (this.close(unit, foe.pos, reach(unit.kind, ground), dt)) {
          this.strike(unit, foe);
        }
        return;
      }
      if (order.type === "sent" && this.raid(unit, order.at, dt)) {
        return;
      }
    }
    this.go(unit, post, order.type === "follow" ? 0.3 : 0.6, dt);
  }

  /** Where a unit walks round its king: spread out behind. */
  private beside(king: King, unit: Unit): Vec2 {
    const all = this.followers(king);
    const i = all.indexOf(unit) - (all.length - 1) / 2;
    const angle = king.heading + Math.PI + i * 0.75;
    const at = {
      x: king.pos.x + Math.cos(angle) * FLIPSIDE.beside,
      y: king.pos.y + Math.sin(angle) * FLIPSIDE.beside,
    };
    const tile = this.board.at(at);
    return tile && this.free(king.id)(tile) ? at : king.pos;
  }

  /** Goes near enough to hit `at`; true once it is and the next blow is ready. */
  private close(unit: Unit, at: Vec2, near: number, dt: number): boolean {
    unit.calm = 0;
    if (apart(unit.pos, at) > near) {
      this.go(unit, at, near * 0.9, dt);
      return false;
    }
    if (unit.wait > 0) {
      return false;
    }
    unit.wait = FLIPSIDE.unit.every;
    return true;
  }

  private strike(unit: Unit, foe: Unit): void {
    foe.health -= damage(unit.kind, foe.kind, this.board.at(foe.pos)!.ground);
    foe.calm = 0;
    this.land(unit, foe.pos);
  }

  private land(unit: Unit, at: Vec2): void {
    if (unit.kind === "archer") {
      this.events.push({ type: "shot", from: { ...unit.pos }, to: { ...at }, castle: false });
    }
    this.events.push({ type: "hit", pos: { ...at } });
  }

  /** Sent units with no foe in sight go for a caravan, then for the walls they were sent at. */
  private raid(unit: Unit, goal: Vec2, dt: number): boolean {
    const near = unit.kind === "archer" ? FLIPSIDE.arrow.range : 1.5;
    const wagon = this.caravans
      .filter(
        (c) =>
          c.back === 0 &&
          c.side !== unit.owner &&
          c.safe === 0 &&
          !this.walled(this.board.at(c.pos)!, unit.owner) &&
          Math.min(apart(c.pos, unit.pos), apart(c.pos, goal)) < FLIPSIDE.unit.sight,
      )
      .sort((a, b) => apart(a.pos, unit.pos) - apart(b.pos, unit.pos))[0];
    if (wagon) {
      if (this.close(unit, wagon.pos, near, dt)) {
        wagon.health -= FLIPSIDE.unit.blow;
        this.land(unit, wagon.pos);
        if (wagon.health <= 0) {
          this.rob(wagon, unit.owner);
        }
      }
      return true;
    }
    const castle = this.castles.find(
      (c) => c.owner !== unit.owner && c.walls[1] > 0 && apart(c.tile.at, goal) < 2 * SIDE,
    );
    if (!castle || apart(unit.pos, castle.tile.at) > 3 * SIDE) {
      return false;
    }
    if (this.close(unit, castle.tile.at, unit.kind === "archer" ? 5 : SIDE + 1.1, dt)) {
      const i = castle.walls[0] > 0 ? 0 : 1;
      const help = this.holds(unit.owner, "elves") ? FLIPSIDE.elves.wall : 1;
      castle.walls[i] = Math.max(0, castle.walls[i] - FLIPSIDE.unit.blow * help);
      this.land(unit, castle.tile.at);
      if (castle.walls[i] === 0) {
        this.board.version++;
        this.events.push({ type: "wall", id: castle.owner, by: unit.owner, left: 1 - i });
      }
    }
    return true;
  }

  /** Walks to within `near` of `to`, round what is in the way. */
  private go(unit: Unit, to: Vec2, near: number, dt: number): void {
    const from = this.board.at(unit.pos)!;
    const end = this.board.at(to);
    let aim = to;
    if (end && end !== from) {
      const free = this.free(unit.owner);
      if (!from.next.some((n, i) => n === end && beyond(from, i))) {
        const { way } = unit;
        if (way?.from !== from || way.to !== end || way.version !== this.board.version) {
          const found = findWay(from, end, free, wayCost(unit.kind === "cavalry"));
          unit.way = { from, to: end, version: this.board.version, next: found?.[0] ?? null };
        }
        const next = unit.way!.next;
        if (!next) {
          return;
        }
        aim = next.at;
      }
    }
    const far = apart(unit.pos, aim);
    if (aim === to && far <= near) {
      return;
    }
    const by = Math.min(far, pace(unit.kind, from.ground) * dt) / (far || 1);
    const move = { x: (aim.x - unit.pos.x) * by, y: (aim.y - unit.pos.y) * by };
    slide(this.board, unit.pos, move, FLIPSIDE.unit.size, this.free(unit.owner));
  }

  /** Keeps units from standing in each other. */
  private spread(): void {
    const room = 2 * FLIPSIDE.unit.size;
    const walks = this.units.filter((u) => !u.aboard);
    for (let i = 0; i < walks.length; i++) {
      for (let j = i + 1; j < walks.length; j++) {
        const [a, b] = [walks[i], walks[j]];
        const far = apart(a.pos, b.pos);
        if (far >= room) {
          continue;
        }
        const angle = far > 0.01 ? Math.atan2(b.pos.y - a.pos.y, b.pos.x - a.pos.x) : a.id;
        const half = (room - far) / 4;
        const by = { x: Math.cos(angle) * half, y: Math.sin(angle) * half };
        const { size } = FLIPSIDE.unit;
        slide(this.board, b.pos, by, size, this.free(b.owner));
        slide(this.board, a.pos, { x: -by.x, y: -by.y }, size, this.free(a.owner));
      }
    }
  }

  // ---- Caravans

  private rob(wagon: Caravan, by: string): void {
    this.events.push({ type: "robbed", id: wagon.side, by, pos: { ...wagon.pos } });
    if (wagon.gems === 0 && by !== wagon.owner) {
      wagon.back = FLIPSIDE.caravan.back;
      return;
    }
    wagon.side = by;
    wagon.health = FLIPSIDE.caravan.health * 0.7;
    wagon.safe = FLIPSIDE.caravan.safe;
    wagon.toBank = true;
    wagon.version = -1;
  }

  private moveCaravan(c: Caravan, dt: number): void {
    const { speed, road, camp, health } = FLIPSIDE.caravan;
    if (c.back > 0) {
      c.back = Math.max(0, c.back - dt);
      if (c.back === 0) {
        Object.assign(c, newCaravan(c.owner, health, this.king(c.owner)!.castle.tile.at));
      }
      return;
    }
    c.safe = Math.max(0, c.safe - dt);
    c.health = Math.min(health, c.health + 0.3 * dt);
    const here = this.board.at(c.pos)!;
    if (apart(c.pos, here.at) < 0.4 && this.stop(c, here)) {
      return;
    }
    c.look -= dt;
    if (c.version !== this.board.version || c.look <= 0) {
      c.version = this.board.version;
      c.look = 1;
      c.way = this.plan(c, here);
    }
    const next = c.way[0];
    const aim = next ? next.at : here.at;
    const far = apart(c.pos, aim);
    if (far < 0.1) {
      if (next) {
        c.way.shift();
      }
      return;
    }
    const by =
      speed *
      (here.ground === "desert" ? FLIPSIDE.ground.desert : 1) *
      (here.ground === "road" || here.bridge ? road : 1) *
      (this.holds(c.side, "tradecamp") ? camp : 1) *
      dt;
    const k = Math.min(1, by / far);
    c.heading = Math.atan2(aim.y - c.pos.y, aim.x - c.pos.x);
    c.pos.x += (aim.x - c.pos.x) * k;
    c.pos.y += (aim.y - c.pos.y) * k;
  }

  /** In the middle of a hex: loads or delivers. True if it did. */
  private stop(c: Caravan, tile: Tile): boolean {
    if (tile === this.bank && c.gems > 0 && c.toBank) {
      const king = this.king(c.side)!;
      king.gems += c.gems;
      this.events.push({ type: "deliver", id: c.side, gems: c.gems, pos: { ...c.pos } });
      c.gems = 0;
      c.toBank = false;
      if (c.side !== c.owner) {
        c.back = FLIPSIDE.caravan.back;
      }
      if (king.gems >= FLIPSIDE.goal) {
        this.win(king.id, "collect");
      } else {
        this.moveBank();
      }
      return true;
    }
    const room = FLIPSIDE.caravan.load - c.gems;
    if (c.side === c.owner && !c.toBank && tile.place === "gem_mine" && tile.owner === c.side) {
      const taken = Math.min(room, tile.gems);
      if (taken > 0) {
        tile.gems -= taken;
        c.gems += taken;
        c.look = 0;
        this.events.push({ type: "load", id: c.side, pos: { ...c.pos } });
        return true;
      }
    }
    return false;
  }

  /** The way to what it does next: fetch gems, bring them to the bank, or wait at the castle. */
  private plan(c: Caravan, here: Tile): Array<Tile> {
    const free = this.free(c.side);
    const cost = wayCost(true);
    const to = (tile: Tile) => (tile === here ? [] : findWay(here, tile, free, cost));
    if (!c.toBank && c.gems < FLIPSIDE.caravan.load) {
      const ways = this.board.tiles
        .filter((t) => t.place === "gem_mine" && t.owner === c.side && t.gems > 0)
        .map(to)
        .filter((way) => way !== null)
        .sort((a, b) => a.length - b.length);
      if (ways[0]) {
        return ways[0];
      }
    }
    c.toBank ||= c.gems > 0;
    const bank = c.toBank && this.bank.faceUp ? to(this.bank) : null;
    return bank ?? to(this.king(c.side)!.castle.tile) ?? [];
  }

  private moveBank(): void {
    const from = this.bank;
    const plain = this.board.tiles.filter(
      (t) => open(t) && t.place === null && t.ground !== "road" && !t.bridge && t !== from,
    );
    const far = plain.filter((t) => distance(t.hex, from.hex) >= 3);
    const fair = far.filter((t) => unfair(t, this.board.castles) <= 4);
    const all = fair.length > 0 ? fair : far.length > 0 ? far : plain;
    const to = all[Math.floor(this.random() * all.length)];
    if (!to) {
      return;
    }
    from.place = null;
    to.place = "bank";
    this.bank = to;
    this.board.version++;
    this.events.push({ type: "bank", from, to });
  }

  // ---- Wandering mercenaries

  private wander(): void {
    const ways = this.board.tiles.filter(
      (t) =>
        t.place === null &&
        t.ground !== "mountain" &&
        t.ground !== "river" &&
        this.castles.every((c) => distance(c.tile.hex, t.hex) >= 2),
    );
    const seen = ways.filter((t) => open(t));
    const from = this.time > 0 && seen.length > 0 ? seen : ways;
    const to = from[Math.floor(this.random() * from.length)];
    const kind = KINDS[Math.floor(this.random() * KINDS.length)];
    this.wanderers.push({
      id: this.nextId++,
      kind,
      pos: { ...to.at },
      before: { ...to.at },
      to,
    });
  }

  private moveWanderers(dt: number): void {
    const { count, every, speed } = FLIPSIDE.wanderers;
    if (this.wanderers.length < count) {
      this.nextWanderer += dt;
      if (this.nextWanderer >= every) {
        this.nextWanderer = 0;
        this.wander();
      }
    }
    for (const w of this.wanderers) {
      const far = apart(w.pos, w.to.at);
      if (far > 0.1) {
        const k = Math.min(1, (speed * dt) / far);
        w.pos.x += (w.to.at.x - w.pos.x) * k;
        w.pos.y += (w.to.at.y - w.pos.y) * k;
      } else if (w.to.faceUp) {
        const ways = w.to.next.filter(
          (n, i) => n && beyond(w.to, i) && open(n) && n.place !== "castle",
        );
        w.to = ways[Math.floor(this.random() * ways.length)] ?? w.to;
      }
    }
  }

  // ---- Places

  private defend(castle: Castle, dt: number): void {
    const { every, range, shot } = FLIPSIDE.castle;
    castle.wait = Math.max(0, castle.wait - dt);
    if (castle.wait > 0 || castle.walls[1] === 0) {
      return;
    }
    const { at } = castle.tile;
    const target = this.units
      .filter((u) => u.owner !== castle.owner && u.health > 0 && apart(u.pos, at) < range)
      .sort((a, b) => apart(a.pos, at) - apart(b.pos, at))[0];
    if (target) {
      castle.wait = every[castle.walls[0] > 0 ? 0 : 1];
      const less = this.holds(target.owner, "elves") ? FLIPSIDE.elves.hurt : 1;
      target.health -= shot * less;
      target.calm = 0;
      this.events.push({ type: "shot", from: { ...at }, to: { ...target.pos }, castle: true });
    }
  }

  /** What a place does in a step: digging, paying, and being taken. */
  private work(tile: Tile, dt: number): void {
    const { place, owner } = tile;
    if (!place) {
      tile.taker = null;
      tile.taking = 0;
      return;
    }
    if (owner && place === "gold_mine") {
      const king = this.king(owner)!;
      king.gold = Math.min(FLIPSIDE.gold.most, king.gold + dt / FLIPSIDE.gold.every);
    }
    if (owner && place === "gem_mine" && tile.gems < FLIPSIDE.gem.keep) {
      tile.digging += dt;
      if (tile.digging >= (tile.ground === "desert" ? FLIPSIDE.gem.desert : FLIPSIDE.gem.every)) {
        tile.digging = 0;
        tile.gems++;
        this.events.push({ type: "gem", tile });
      }
    }
    if (isHeld(place)) {
      const { elves, capture } = FLIPSIDE;
      const quick = tile.taker && this.holds(tile.taker, "elves") ? elves.capture : 1;
      if (this.take(tile, dt * quick, capture)) {
        const id = tile.taker!;
        tile.owner = id;
        tile.taker = null;
        tile.taking = 0;
        this.events.push({ type: "capture", id, tile });
      }
    } else if (place === "castle") {
      const castle = this.castles.find((c) => c.tile === tile)!;
      if (castle.walls[1] === 0 && this.take(tile, dt, FLIPSIDE.castle.hold)) {
        this.win(tile.taker!, "conquer");
      }
    } else if (place === "hoard" && this.dragon && this.take(tile, dt, FLIPSIDE.dragon.hold)) {
      this.win(tile.taker!, "capture");
    }
  }

  /** Whoever alone has units on a hex takes it; true after `time` seconds of that. */
  private take(tile: Tile, dt: number, time: number): boolean {
    const there = new Set(
      this.units.filter((u) => !u.aboard && this.board.at(u.pos) === tile).map((u) => u.owner),
    );
    if (tile.taker && !there.has(tile.taker)) {
      tile.taker = null;
      tile.taking = 0;
    }
    const [id] = there;
    if (there.size !== 1 || id === tile.owner) {
      return false;
    }
    if (tile.taker !== id) {
      tile.taker = id;
      tile.taking = 0;
      if (tile.place === "castle") {
        this.events.push({ type: "siege", id: tile.owner!, by: id });
      } else if (tile.place === "hoard") {
        this.events.push({ type: "hoard", id });
      }
    }
    tile.taking += dt;
    return tile.taking >= time;
  }

  private win(id: string, how: How): void {
    if (this.phase !== "over") {
      this.phase = "over";
      this.phaseTime = 0;
      this.winner = { id, how };
      this.events.push({ type: "end", winner: id, how });
    }
  }
}
