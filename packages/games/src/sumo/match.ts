import type { GameResult } from "../types.ts";
import { mushroomsAt, pickLayout, startPose } from "./arena.ts";
import type { Mushroom, LayoutId } from "./arena.ts";
import { TIN, Tins, ANCHOVY } from "./tins.ts";
import { RADIUS, inSlice, onFloor, sliceGap } from "./floor.ts";
import { LID, Lid } from "./lid.ts";
import { breakGrab, startGrab, stepGrab, throwOff } from "./grab.ts";
import { addMeter, knockback, stun } from "./meter.ts";
import { slapTargets } from "./slap.ts";
import { aimed } from "./aim.ts";
import {
  SUMO,
  canCharge,
  capSpeed,
  drive,
  fall,
  guards,
  holdInside,
  launch,
  launchSpeed,
  massOf,
  newWrestler,
  radiusOf,
  remember,
  setMode,
  shove,
} from "./sumo.ts";
import type { Limit, Vec2, Wrestler } from "./sumo.ts";

export type StunCause = "meter" | "charge" | "guard" | "slap" | "anchovy";

export type SumoEvent =
  | { type: "fight" }
  | { type: "launch"; id: string; power: number }
  | { type: "slap"; id: string }
  /** `force` 0…1. */
  | { type: "hit"; by: string; to: string; pos: Vec2; force: number; blocked: boolean }
  /** `mushroom` = its index in `mushrooms` at that moment. */
  | { type: "mushroom"; id: string; mushroom: number; pos: Vec2 }
  | { type: "stun"; id: string; cause: StunCause }
  /** `by` takes hold of `to`, lets fly, or loses them again. */
  | { type: "grab" | "throw" | "break"; by: string; to: string }
  | { type: "lidUp"; pos: Vec2 }
  /** `by` struck the lid: the side toward `dir` is about to go down. */
  | { type: "lid"; by: string; pos: Vec2; dir: number }
  | { type: "tip"; dir: number }
  | { type: "level" }
  /** A roll burst a tin, an anchovy flew at `target`, and it got `id`. */
  | { type: "tin"; id: string; pos: Vec2 }
  | { type: "anchovy"; by: string; target: string }
  | { type: "splat"; id: string; pos: Vec2 }
  /** The slice is about to go, and then has. */
  | { type: "crack" }
  | { type: "drop" }
  | { type: "out"; id: string; by: string | null; pos: Vec2 }
  /** A fallen wrestler is on the platform again. */
  | { type: "back"; id: string }
  /** Time is up with `ids` level at the top; the next point of one of them wins. */
  | { type: "sudden"; ids: Array<string> }
  /** `id` null = a tie. */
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

const SEPARATE_PASSES = 12;
const PUSHING = 0.01; // m/s into someone; anything slower is rounding

/** In someone's arms or in the air: nothing can touch him. */
const carried = (w: Wrestler): boolean => w.mode === "held" || w.mode === "thrown";

/** Out of control and fast: his contacts shove instead of push. */
const loose = (w: Wrestler): boolean => w.mode === "roll" || w.knocked > 0;

export class SumoMatch {
  readonly wrestlers: Array<Wrestler>;
  readonly points: Map<string, number>;
  phase: "countdown" | "fight" | "final" | "over" = "countdown";
  /** Seconds spent in the phase. */
  phaseTime = 0;
  layout: LayoutId;
  /** Seconds of fight. */
  time = 0;
  /** The quarter of the platform to the right is gone. */
  sliced = false;
  /** It is about to go. */
  cracking = false;
  mushrooms: Array<Mushroom> = [];
  readonly lid = new Lid();
  readonly tins = new Tins();

  /** Drawing runs up to a step behind and blends the last two: 0 = the one before, 1 = now. */
  fraction = 1;
  private timeBefore = 0;

  private random: () => number;
  private events: Array<SumoEvent> = [];
  /** Time not yet stepped. */
  private pending = 0;
  /** Who is level at the top in sudden death; empty before it. */
  private tied: Array<string> = [];
  private tiedAt = 0;

  constructor(ids: Array<string>, random: () => number = Math.random) {
    this.random = random;
    this.wrestlers = ids.map(newWrestler);
    this.points = new Map(ids.map((id) => [id, 0]));
    this.layout = pickLayout(this.random, null);
    this.mushrooms = mushroomsAt(this.layout, 0);
    this.wrestlers.forEach((w, i) => {
      Object.assign(w, startPose(i, this.wrestlers.length));
      remember(w);
    });
  }

  get sudden(): boolean {
    return this.tied.length > 0;
  }

  /** Takes what the stick layout sends: the stick walks, A is Dash. */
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
    if (!("button" in data) || data.button !== "a") {
      return;
    }
    if (!("down" in data) || typeof data.down !== "boolean") {
      return;
    }
    // Acts at once, not in the next step, so a tap shorter than a step still launches.
    if (data.down) {
      if (!w.dash) {
        w.dash = true;
        w.dashTime = w.asked = 0;
      }
      this.charge(w);
    } else if (w.dash) {
      w.dash = false;
      if (w.mode === "charge") {
        this.letGo(w);
      } else if (this.phase === "fight" && w.mode !== "out") {
        w.asked = SUMO.patience;
      }
    }
  }

  /** A tap slaps, anything longer rolls; it is the thumb that counts, not how long he could charge. */
  private letGo(w: Wrestler): void {
    if (w.dashTime < SUMO.slap.tap) {
      this.slap(w);
      return;
    }
    w.heading = this.aim(w);
    launch(w);
    this.events.push({ type: "launch", id: w.id, power: w.power });
  }

  /** Catches up on a press that came while he was busy, as soon as he is free. */
  private catchUp(w: Wrestler): void {
    if (!canCharge(w)) {
      return;
    }
    w.asked = 0;
    if (w.stick.x !== 0 || w.stick.y !== 0) {
      w.heading = Math.atan2(w.stick.y, w.stick.x);
    }
    this.letGo(w);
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

  /** Scores are points: one for each knockout. */
  result(): GameResult {
    return {
      scores: this.wrestlers
        .map((w) => ({ playerId: w.id, score: this.points.get(w.id)! }))
        .sort((a, b) => b.score - a.score),
    };
  }

  private step(dt: number): void {
    this.timeBefore = this.time;
    this.wrestlers.forEach(remember);
    this.phaseTime += dt;
    if (this.phase === "countdown") {
      this.mushrooms = mushroomsAt(this.layout, 0);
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
      this.cut();
      this.ring(dt);
      this.restock(dt);
    }
    // Nobody walks past the rim limit; whoever was shoved past it may stay, but not go further.
    const limits = new Map(this.wrestlers.map((w) => [w, this.limitOf(w.pos)]));
    for (const w of this.wrestlers) {
      this.move(w, dt, fighting, limits.get(w)!);
    }
    this.slide(dt);
    this.carry();
    this.collide();
    this.burst();
    this.hitMushrooms();
    this.separate(limits);
    if (fighting) {
      this.pelt(dt);
      this.knockOut();
      this.respawn();
      this.judge();
    } else {
      this.knockOut();
      if (this.phase === "final" && this.phaseTime >= SUMO.match.final - 1e-9) {
        this.phase = "over";
        this.events.push({ type: "end" });
      }
    }
  }

  /** How far the rim and the cut let someone at `pos` go by himself. */
  private limitOf(pos: Vec2): Limit {
    return {
      reach: Math.max(Math.hypot(pos.x, pos.y), RADIUS - SUMO.rim),
      gap: this.sliced ? Math.min(sliceGap(pos), SUMO.rim) : -Infinity,
    };
  }

  /** Moves the lid's clock on. */
  private ring(dt: number): void {
    const taken = [
      ...this.mushrooms,
      ...this.tins.tins.map((b) => ({ pos: b.pos, radius: TIN.radius })),
      ...this.solid().map((w) => ({ pos: w.pos, radius: radiusOf(w) })),
    ];
    for (const change of this.lid.step(dt, this.sliced, this.random, taken)) {
      if (change === "up") {
        this.events.push({ type: "lidUp", pos: { ...this.lid.pos! } });
      } else if (change === "tip") {
        this.events.push({ type: "tip", dir: this.lid.tilt!.dir });
      } else {
        this.events.push({ type: "level" });
      }
    }
  }

  private restock(dt: number): void {
    const { pos } = this.lid;
    const taken = [...this.mushrooms, ...this.solid(), ...(pos ? [{ pos }] : [])];
    this.tins.step(dt, this.sliced, taken, this.random);
  }

  /** A roll runs through a tin, and out of it comes an anchovy. */
  private burst(): void {
    for (const w of this.solid().filter((x) => x.mode === "roll")) {
      for (const tin of this.tins.tins) {
        const gap = Math.hypot(w.pos.x - tin.pos.x, w.pos.y - tin.pos.y);
        if (gap >= radiusOf(w) + TIN.radius) {
          continue;
        }
        const anchovy = this.tins.open(tin, w.id, this.solid(), this.random);
        this.events.push({ type: "tin", id: w.id, pos: { ...tin.pos } });
        if (anchovy) {
          this.events.push({ type: "anchovy", by: w.id, target: anchovy.target });
        }
      }
    }
  }

  /** Flies the anchovy; whoever one reaches is stunned, guard or not. */
  private pelt(dt: number): void {
    for (const { anchovy, hit } of this.tins.fly(dt, this.solid())) {
      this.interrupt(hit);
      this.touch(
        hit,
        this.wrestlers.find((w) => w.id === anchovy.by)!,
      );
      this.events.push({ type: "splat", id: hit.id, pos: { ...hit.pos } });
      this.fill(hit, ANCHOVY.meter);
      this.stunned(hit, "anchovy");
    }
  }

  /** Carries everyone on a tipped platform downhill, for the point of whoever tipped it. */
  private slide(dt: number): void {
    const { x, y } = this.lid.push();
    if (x === 0 && y === 0) {
      return;
    }
    const { by } = this.lid.tilt!;
    for (const w of this.standing()) {
      if (w.mode === "thrown") {
        continue;
      }
      w.pos.x += x * dt;
      w.pos.y += y * dt;
      if (w.touchedBy === null && w.id !== by) {
        w.touchedBy = by;
        w.touchedLeft = SUMO.credit;
      }
    }
  }

  /** What stands in the way like a mushroom does: the mushrooms, and the lid. */
  private posts(): Array<Pick<Mushroom, "pos" | "radius">> {
    const { pos } = this.lid;
    return [
      ...this.mushrooms,
      ...(pos ? [{ pos, radius: LID.radius }] : []),
      ...this.tins.tins.map((b) => ({ pos: b.pos, radius: TIN.radius })),
    ];
  }

  /** Cracks and takes the slice on time; what stood on it goes. */
  private cut(): void {
    const { dropAt, warning } = SUMO.platform;
    if (!this.sliced) {
      if (!this.cracking && this.time >= dropAt - warning) {
        this.cracking = true;
        this.events.push({ type: "crack" });
      }
      if (this.time >= dropAt - 1e-9) {
        this.cracking = false;
        this.sliced = true;
        this.events.push({ type: "drop" });
      }
    }
    // The carousel stops where it is then: none of its mushrooms rides out over the gap.
    this.mushrooms = mushroomsAt(this.layout, Math.min(this.time, dropAt)).filter((d) =>
      onFloor(d.pos, this.sliced, d.radius),
    );
  }

  /** Runs one wrestler's timers and mode changes, then moves him. */
  private move(w: Wrestler, dt: number, fighting: boolean, limit: Limit): void {
    w.modeTime += dt;
    if (w.mode === "out") {
      fall(w, dt);
      return;
    }
    w.touchedLeft = Math.max(0, w.touchedLeft - dt);
    if (w.touchedLeft === 0) {
      w.touchedBy = null;
    }
    if (w.mode === "held") {
      return;
    }
    if (w.mode === "thrown") {
      this.fly(w, dt);
      return;
    }

    if (w.mode === "charge") {
      w.power = Math.min(1, w.modeTime / SUMO.charge.full);
      if (w.modeTime > SUMO.charge.dizzyAfter) {
        this.stunned(w, "charge");
      }
    } else if (
      (w.mode === "recover" && w.modeTime >= SUMO.recover) ||
      (w.mode === "slap" && w.modeTime >= SUMO.slap.time) ||
      (w.mode === "stunned" && w.modeTime >= w.stun)
    ) {
      setMode(w, "walk");
    }
    if (w.dash) {
      w.dashTime += dt;
      this.charge(w);
    } else if (w.asked > 0) {
      w.asked = fighting ? Math.max(0, w.asked - dt) : 0;
      this.catchUp(w);
    }

    // The winner cannot throw his round away by rolling off after it.
    drive(w, dt, limit, fighting, !fighting);
  }

  private fly(w: Wrestler, dt: number): void {
    w.pos.x += w.vel.x * dt;
    w.pos.y += w.vel.y * dt;
    if (w.modeTime >= SUMO.grab.flight - 1e-9) {
      w.vel = { x: 0, y: 0 };
      w.partner = null;
      setMode(w, "recover");
    }
  }

  /** Moves whoever is held, and throws or frees them. */
  private carry(): void {
    for (const to of this.wrestlers.filter((w) => w.mode === "held")) {
      const by = this.wrestlers.find((w) => w.id === to.partner)!;
      if (by.mode !== "grab" || this.off(by)) {
        this.release(by, to);
      } else if (stepGrab(by, to)) {
        throwOff(by, to);
        this.events.push({ type: "throw", by: by.id, to: to.id });
      }
    }
  }

  private release(by: Wrestler, to: Wrestler): void {
    breakGrab(by, to);
    // Only the swing took him past the edge, not the floor under the one who held him.
    if (!this.off(by)) {
      holdInside(to, { reach: RADIUS - SUMO.rim, gap: this.sliced ? SUMO.rim : -Infinity });
    }
    this.events.push({ type: "break", by: by.id, to: to.id });
  }

  /** A hit on someone holding another makes him let go. */
  private interrupt(w: Wrestler): void {
    if (w.mode === "grab") {
      this.release(
        w,
        this.wrestlers.find((x) => x.id === w.partner)!,
      );
    }
  }

  private off(w: Wrestler): boolean {
    return Math.hypot(w.pos.x, w.pos.y) >= RADIUS || (this.sliced && inSlice(w.pos));
  }

  /** Where `w` rolls if he lets go now: at someone, the lid or a tin when he nearly faces it. */
  private aim(w: Wrestler): number {
    const { pos } = this.lid;
    const marks = [
      ...this.solid().filter((o) => o !== w),
      ...(pos ? [{ pos }] : []),
      ...this.tins.tins,
    ];
    return aimed(w.pos, w.heading, launchSpeed(w), marks, this.mushrooms);
  }

  private charge(w: Wrestler): void {
    if (this.phase === "fight" && canCharge(w)) {
      setMode(w, "charge");
    }
  }

  /** A quick push at whoever is close in front; it catches anyone charging off balance. */
  private slap(by: Wrestler): void {
    setMode(by, "slap");
    this.events.push({ type: "slap", id: by.id });
    for (const w of slapTargets(by, this.solid())) {
      this.interrupt(w);
      const dx = w.pos.x - by.pos.x;
      const dy = w.pos.y - by.pos.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = SUMO.slap.speed * knockback(w.meter);
      const charging = w.mode === "charge";
      this.touch(w, by);
      shove(w, (dx / d) * speed, (dy / d) * speed, false);
      this.hit(by, w, { ...w.pos }, SUMO.slap.speed, false);
      if (charging) {
        this.stunned(w, "slap");
      }
      this.fill(w, SUMO.slap.meter);
    }
  }

  private standing(): Array<Wrestler> {
    return this.wrestlers.filter((w) => w.mode !== "out");
  }

  /** Those on the platform that can be touched. */
  private solid(): Array<Wrestler> {
    return this.standing().filter((w) => !carried(w));
  }

  /** A roll that runs into a stunned wrestler takes hold of him instead of shoving. */
  private grabs(): void {
    const contacts = this.contacts(SUMO.grab.reach)
      .filter((c) => c.approach > SUMO.shove.minSpeed)
      .sort((p, q) => q.approach - p.approach);
    for (const { a, b } of contacts) {
      const [by, to] = a.mode === "roll" ? [a, b] : [b, a];
      if (by.mode === "roll" && to.mode === "stunned") {
        this.touch(to, by);
        startGrab(by, to);
        this.events.push({ type: "grab", by: by.id, to: to.id });
      }
    }
  }

  /** Everyone touching someone, or less than `reach` m from it. */
  private contacts(reach = 0): Array<Contact> {
    const found: Array<Contact> = [];
    const all = this.solid();
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y);
        const depth = radiusOf(a) + radiusOf(b) - d;
        if (depth <= -reach) {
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
  private collide(): void {
    this.grabs();
    const plans = this.contacts()
      // The hardest contact last: it gets the credit when several touch him at once.
      .sort((p, q) => p.approach - q.approach)
      .map((c) => {
        const { a, b, nx, ny, approach } = c;
        const aGuards = guards(a, nx, ny);
        const bGuards = guards(b, -nx, -ny);
        const shoves = approach > SUMO.shove.minSpeed && (loose(a) || loose(b));
        const bounce = !shoves ? 0 : aGuards || bGuards ? SUMO.guard.bounce : SUMO.shove.bounce;
        const ma = massOf(a, aGuards);
        const mb = massOf(b, bGuards);
        const impulse = ((1 + bounce) * Math.max(0, approach)) / (1 / ma + 1 / mb);
        // The attacker is whoever ran into a guard, else whoever closed in faster.
        const aSpeed = a.vel.x * nx + a.vel.y * ny;
        const bSpeed = -(b.vel.x * nx + b.vel.y * ny);
        const byA = aGuards === bGuards ? aSpeed >= bSpeed : bGuards;
        const da = impulse / ma;
        const db = impulse / mb;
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
      this.interrupt(a);
      this.interrupt(b);
      const thrownBack = [a.mode === "roll" && bGuards, b.mode === "roll" && aGuards];
      const [by, to] = byA ? [a, b] : [b, a];
      const blocked = byA ? bGuards : aGuards;
      // Only the one hit flies further for what he has taken before; the other just recoils.
      const far = blocked ? 1 : knockback(to.meter);
      const forA = byA ? 1 : far;
      const forB = byA ? far : 1;
      shove(a, -nx * da * forA, -ny * da * forA, aGuards);
      shove(b, nx * db * forB, ny * db * forB, bGuards);
      // A roll into a guard is over, and leaves him reeling.
      [a, b].forEach((w, i) => {
        if (thrownBack[i]) {
          this.stunned(w, "guard");
        }
      });
      const reach = radiusOf(a);
      const pos = { x: a.pos.x + nx * reach, y: a.pos.y + ny * reach };
      this.hit(by, to, pos, approach, blocked);
      if (!blocked) {
        this.fill(to, SUMO.meter.hit * Math.min(1, approach / SUMO.launch.max));
      }
    }
  }

  private stunned(w: Wrestler, cause: StunCause): void {
    stun(w, cause === "charge" ? SUMO.charge.dizzy : SUMO.stun.time);
    this.events.push({ type: "stun", id: w.id, cause });
  }

  private fill(w: Wrestler, amount: number): void {
    if (addMeter(w, amount)) {
      this.stunned(w, "meter");
    }
  }

  private touch(w: Wrestler, by: Wrestler): void {
    w.touchedBy = by.id;
    w.touchedLeft = SUMO.credit;
  }

  private hit(by: Wrestler, to: Wrestler, pos: Vec2, speed: number, blocked: boolean): void {
    const force = Math.min(1, speed / SUMO.launch.max);
    this.events.push({ type: "hit", by: by.id, to: to.id, pos, force, blocked });
  }

  /** Mushrooms throw off whoever runs into them, rolling or not; the lid and tins only stop a walker. */
  private hitMushrooms(): void {
    for (const w of this.solid()) {
      this.posts().forEach((d, mushroom) => {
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
        const mushrooms = mushroom < this.mushrooms.length;
        // `inward` is negative: this much comes off the velocity along the way out.
        const back = rolls
          ? 2 * inward
          : mushrooms && inward < -0.01
            ? inward - SUMO.mushroom.kick
            : inward;
        w.vel.x -= back * nx;
        w.vel.y -= back * ny;
        const kicked = !rolls && mushrooms && inward < -0.01;
        if (kicked) {
          w.knocked = SUMO.mushroom.stagger;
          if (w.mode === "charge") {
            setMode(w, "walk");
          }
        }
        if (rolls) {
          w.vel.x *= SUMO.mushroom.bounce;
          w.vel.y *= SUMO.mushroom.bounce;
          capSpeed(w);
        }
        if (rolls || kicked) {
          const pos = { x: d.pos.x + nx * d.radius, y: d.pos.y + ny * d.radius };
          if (d.pos === this.lid.pos) {
            this.lid.strike(w.id);
            const { dir } = this.lid.tilt!;
            this.events.push({ type: "lid", by: w.id, pos, dir });
          } else {
            this.events.push({ type: "mushroom", id: w.id, mushroom, pos });
          }
        }
      });
    }
  }

  /**
   * Moves overlapping bodies apart, the lighter one more, and all of them out of the mushrooms. Only a
   * shove, or someone else moving into him, takes a wrestler past his limit.
   */
  private separate(limits: Map<Wrestler, Limit>): void {
    // Stays carried for the whole step, or a mushroom beside him would squeeze him into the pusher.
    const carried = new Set<Wrestler>();
    const push = (w: Wrestler, dx: number, dy: number): void => {
      const before = Math.hypot(w.pos.x, w.pos.y);
      w.pos.x += dx;
      w.pos.y += dy;
      // Also held: one sliding off a mushroom their own steps took them into.
      if (!carried.has(w) && (!loose(w) || (w.mode !== "roll" && w.touchedBy === null))) {
        const { reach, gap } = limits.get(w)!;
        holdInside(w, { reach: Math.max(before, reach), gap });
      }
    };
    for (let pass = 0; pass < SEPARATE_PASSES; pass++) {
      const contacts = this.contacts();
      for (const { a, b, nx, ny, depth } of contacts) {
        const ma = massOf(a, guards(a, nx, ny));
        const mb = massOf(b, guards(b, -nx, -ny));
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
      for (const w of this.solid()) {
        for (const d of this.posts()) {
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

  /** Takes out everyone whose floor is gone; in the fight that scores for who touched him. */
  private knockOut(): void {
    const outs = this.solid().filter((w) => this.off(w));
    for (const w of outs) {
      setMode(w, "out");
      // In sudden death only those who were level still play for points.
      const counts = !this.sudden || (w.touchedBy !== null && this.tied.includes(w.touchedBy));
      if (w.touchedBy !== null && this.phase === "fight" && counts) {
        this.points.set(w.touchedBy, this.points.get(w.touchedBy)! + 1);
      }
      this.events.push({ type: "out", id: w.id, by: w.touchedBy, pos: { ...w.pos } });
    }
  }

  /** Puts the fallen back after a while, each as far from the others as there is room. */
  private respawn(): void {
    for (const w of this.wrestlers) {
      if (w.mode !== "out" || w.modeTime < SUMO.match.respawn - 1e-9) {
        continue;
      }
      const { pos, heading } = this.freshSpot();
      // A knockout empties the meter; jumping off is no way to recover.
      const meter = w.touchedBy === null ? w.meter : 0;
      Object.assign(w, newWrestler(w.id), { pos, heading, meter, stick: w.stick, dash: w.dash });
      remember(w); // nobody is drawn on the way there
      this.events.push({ type: "back", id: w.id });
    }
  }

  private freshSpot() {
    const others = this.standing();
    const room = (p: Vec2) =>
      Math.min(...others.map((o) => Math.hypot(o.pos.x - p.x, o.pos.y - p.y)), 99);
    const spots = Array.from({ length: 8 }, (_, i) => startPose(i, 8, RADIUS / 2)).filter(
      ({ pos }) => onFloor(pos, this.sliced, SUMO.radius),
    );
    const clear = spots.filter(({ pos }) =>
      this.posts().every(
        (d) => Math.hypot(d.pos.x - pos.x, d.pos.y - pos.y) > d.radius + SUMO.radius,
      ),
    );
    // With something on every one, any will do: he is pushed off whatever is there.
    const poses = clear.length > 0 ? clear : spots;
    return poses.reduce((a, b) => (room(b.pos) > room(a.pos) ? b : a));
  }

  /** Ends the match when time is up and someone leads; a tie at the top plays on. */
  private judge(): void {
    const { time, suddenLimit } = SUMO.match;
    if (this.time < time - 1e-9) {
      return;
    }
    const best = Math.max(...this.points.values());
    const leaders = [...this.points].flatMap(([id, n]) => (n === best ? [id] : []));
    if (!this.sudden) {
      if (leaders.length === 1) {
        this.finish(leaders[0]);
      } else {
        this.tied = leaders;
        this.tiedAt = best;
        this.events.push({ type: "sudden", ids: leaders });
      }
      return;
    }
    // Someone who was level has scored: the others' points settle nothing.
    const scorers = this.tied.filter((id) => this.points.get(id)! > this.tiedAt);
    if (scorers.length > 0) {
      this.finish(scorers.length === 1 ? scorers[0] : null);
    } else if (this.time >= time + suddenLimit - 1e-9) {
      this.finish(null);
    }
  }

  private finish(winner: string | null): void {
    this.phase = "final";
    this.phaseTime = 0;
    this.cracking = false;
    this.lid.stop();
    this.tins.anchovies = [];
    for (const w of this.standing()) {
      if (w.mode === "charge") {
        setMode(w, "walk");
      }
    }
    this.events.push({ type: "win", id: winner });
  }
}
