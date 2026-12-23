import { NO_COLOR, PLAYER_COLORS } from "../colors.ts";
import { ATTACK, BLOCK } from "./attack.ts";
import { BALL, landing } from "./ball.ts";
import type { Ball } from "./ball.ts";
import { isIn, sideOf, startSpot } from "./court.ts";
import type { Spot } from "./court.ts";
import { MATCH } from "./match.ts";
import type { VolleyMatch } from "./match.ts";
import { DIVE, NET_GAP, PLAYER } from "./player.ts";
import type { Player } from "./player.ts";
import { across } from "./touch.ts";

const NAMES = [
  "Mango",
  "Pelican",
  "Snorkel",
  "Papaya",
  "Urchin",
  "Flipper",
  "Lagoon",
  "Sunhat",
  "Sandcastle",
  "Coconut",
];

type Range = readonly [number, number];

const BOT = {
  /** Seconds before it has seen where a new flight of the ball goes. */
  reaction: [0.3, 0.6] as Range,
  /** m it may be wrong by about where the ball lands. */
  error: 0.7,
  /** Seconds it waits before it serves. */
  serve: [0.8, 2] as Range,
  /** How far the stick goes, either way, to aim a serve: depth and across. */
  aim: { x: 0.5, z: 0.7 },
  /** Seconds a person stands still before it stops waiting for them to move. */
  idle: 0.5,
  /** m from its goal at which it stands still. */
  there: 0.15,
  /** m it keeps from where its own ball comes down: it may not touch it again. */
  aside: 1.3,
  /** Share of third balls it tries to spike; the others it just bumps over. */
  spikes: 0.75,
  /** Share of those it goes for off the first touch already, if the pass is high enough. */
  early: 0.25,
  /** How early it takes off, in rises of a jump: under 1 it is late. */
  takeOff: [0.5, 1.2] as Range,
  /** Share of its attacks that are drop shots. */
  drops: 0.45,
  /** Share of flights on which it will dive for a ball it cannot walk to. */
  dives: 0.5,
  /** Share of its spikes it holds back to the top of the jump. */
  patient: 0.05,
  /** How far the stick goes across to aim an attack. */
  aimAcross: 0.8,
  /** m from the meeting point at which it will still jump for it. */
  jumpFrom: 0.9,
  /** Share of attacks against its side that it goes to the net for. */
  blocks: 0.35,
  /** Seconds before a ball reaches the net at which a blocker takes off. */
  blockIn: 0.3,
};

/** Seconds from take-off to the top of a jump. */
const RISE = PLAYER.jump / BALL.gravity;
/** m above the sand of the hand a bot wants to meet the ball with. */
const HIT = PLAYER.height + PLAYER.jump ** 2 / (2 * BALL.gravity) - 0.2;

/** Where and in how many seconds a falling ball is `HIT` m up, if it gets that high. */
function meeting({ pos, vel, gravity, drift }: Ball): (Spot & { time: number }) | null {
  const square = vel.y ** 2 + 2 * gravity * (pos.y - HIT);
  const time = (vel.y + Math.sqrt(Math.max(0, square))) / gravity;
  if (square < 0 || time < 0) {
    return null;
  }
  return { x: pos.x + vel.x * time, z: pos.z + vel.z * time + (drift * time * time) / 2, time };
}

interface Bot {
  me: Player;
  /** Where it waits while the ball is not its business. */
  home: Spot;
  /** `vel.x` of the flight it has noticed: a serve, a bump or the net changes it. */
  flight: number;
  /** Seconds until it knows where that flight goes. */
  look: number;
  /** Where it thinks the ball lands. */
  spot: Spot | null;
  /** How far that guess is off; so is its idea of where to jump. */
  off: Spot;
  /** Whether it goes for a spike off this flight, and how early it takes off for it. */
  spikes: boolean;
  /** Whether it goes for it on the second touch. */
  early: boolean;
  /** Whether it holds that spike back to the best moment. */
  patient: boolean;
  /** Whether it dives for this flight if it has to. */
  dives: boolean;
  takeOff: number;
  /** Whether it goes to the net for the attack that is coming; null = none is. */
  blocks: boolean | null;
}

export interface GamePlayer {
  id: string;
  name: string;
  color: string;
}

/** `count` bots with names and palette colours not in `taken`. */
export function botPlayers(count: number, taken: Array<string>): Array<GamePlayer> {
  const names = NAMES.filter((n) => !taken.includes(n));
  const colors = PLAYER_COLORS.filter((c) => !taken.includes(c));
  return Array.from({ length: count }, (_, i) => ({
    id: `bot-${i + 1}`,
    name: names[i] ?? `Bot ${i + 1}`,
    color: colors[i] ?? NO_COLOR,
  }));
}

/** Plays the players `ids` through the same input as people; call the result before each update. */
export function createBots(
  match: VolleyMatch,
  ids: Array<string>,
  random: () => number = Math.random,
): (dt: number) => void {
  const between = ([from, to]: Range) => from + random() * (to - from);
  const bots = ids.map((id): Bot => {
    const me = match.players.find((p) => p.id === id)!;
    const index = match.players.filter((p) => p.team === me.team).indexOf(me);
    return {
      me,
      home: startSpot(me.team, index),
      flight: 0,
      look: 0,
      spot: null,
      off: { x: 0, z: 0 },
      spikes: false,
      early: false,
      patient: false,
      dives: false,
      takeOff: 1,
      blocks: null,
    };
  });
  /** Seconds left before the bot serves. */
  let serveIn: number | null = null;

  const either = (size: number) => (random() * 2 - 1) * size;

  const steer = (me: Player, x: number, y: number) => match.input(me.id, { stick: { x, y } });

  const serve = (b: Bot, dt: number): void => {
    serveIn = (serveIn ?? between(BOT.serve)) - dt;
    if (serveIn > 0) {
      steer(b.me, 0, 0);
      return;
    }
    // Aimed anywhere: the server does not walk.
    steer(b.me, either(BOT.aim.x), either(BOT.aim.z));
    match.input(b.me.id, { button: "a", down: true });
  };

  /** Once it has had time to react to a new flight, takes a guess at where it ends. */
  const watch = (b: Bot, dt: number): void => {
    if (match.ball.vel.x !== b.flight) {
      b.flight = match.ball.vel.x;
      b.look = between(BOT.reaction);
    }
    if (b.look <= 0) {
      return;
    }
    b.look -= dt;
    if (b.look <= 0) {
      const to = landing(match.ball);
      const angle = random() * 2 * Math.PI;
      const off = Math.sqrt(random()) * BOT.error;
      b.off = { x: Math.cos(angle) * off, z: Math.sin(angle) * off };
      b.spot = { x: to.x + b.off.x, z: to.z + b.off.z };
      b.spikes = random() < BOT.spikes;
      b.early = random() < BOT.early;
      b.patient = random() < BOT.patient;
      b.dives = random() < BOT.dives;
      b.takeOff = between(BOT.takeOff);
    }
  };

  const atNet = (p: Player) => bots.some((b) => b.me === p && b.blocks === true);

  /**
   * Whether the ball coming down at `spot` is this one's to take, not their team mate's. Who is the
   * nearer is judged by where it really lands, not by each one's own guess, so that two bots never
   * both leave it. A team mate who is down is not waited for, nor is a person who stands still out of
   * reach of it: they may have put their phone down.
   */
  const mine = (me: Player, spot: Spot): boolean => {
    if (sideOf(spot.x) !== me.team || !isIn(spot.x, spot.z) || match.touches.last === me.id) {
      return false;
    }
    const at = landing(match.ball);
    const away = (p: Player) => Math.hypot(p.pos.x - at.x, p.pos.z - at.z);
    const order = (p: Player) => match.players.indexOf(p);
    const idle = (p: Player) =>
      !ids.includes(p.id) && p.stillFor > BOT.idle && across(p, at) > PLAYER.reach;
    return match.players.every(
      (p) =>
        p === me ||
        p.team !== me.team ||
        p.id === match.touches.last ||
        p.mode === "down" ||
        idle(p) ||
        atNet(p) ||
        away(me) < away(p) ||
        (away(me) === away(p) && order(me) < order(p)),
    );
  };

  const go = (me: Player, goal: Spot): void => {
    const dx = goal.x - me.pos.x;
    const dz = goal.z - me.pos.z;
    const distance = Math.hypot(dx, dz);
    if (distance < BOT.there) {
      steer(me, 0, 0);
    } else {
      steer(me, dx / distance, dz / distance);
    }
  };

  /** Steps away from where the ball it has just played comes down, if that is on top of it. */
  const clear = (me: Player): void => {
    const at = landing(match.ball);
    const dx = me.pos.x - at.x;
    const dz = me.pos.z - at.z;
    const away = Math.hypot(dx, dz);
    if (away >= BOT.aside) {
      steer(me, 0, 0);
    } else if (away > 0) {
      steer(me, dx / away, dz / away);
    } else {
      // Right on the spot: back, away from the net.
      steer(me, me.team === "left" ? -1 : 1, 0);
    }
  };

  const press = (me: Player, button: "a" | "b") => match.input(me.id, { button, down: true });

  /** Aims short or anywhere deeper, and swings. */
  const swing = (me: Player): void => {
    const over = me.team === "left" ? 1 : -1;
    // Along the court: pulled right back, or anywhere short of a drop.
    const along = random() < BOT.drops ? -1 : 1 - random() * (1 + ATTACK.pulled * 0.9);
    const across = either(BOT.aimAcross);
    const length = Math.max(1, Math.hypot(along, across));
    steer(me, (along * over) / length, across / length);
    press(me, "a");
  };

  /** Whether the ball will still be in reach of its hand at the best moment of this jump. */
  const later = (me: Player): boolean => {
    const t = me.vy / BALL.gravity - ATTACK.perfect;
    if (t <= 0) {
      return false;
    }
    const { pos, vel, gravity, drift } = match.ball;
    const hand = me.y + me.vy * t - (BALL.gravity * t * t) / 2 + PLAYER.height;
    return (
      Math.hypot(
        pos.x + vel.x * t - me.pos.x - me.stick.x * PLAYER.speed * t,
        pos.y + vel.y * t - (gravity * t * t) / 2 - hand,
        pos.z + vel.z * t + (drift * t * t) / 2 - me.pos.z - me.stick.z * PLAYER.speed * t,
      ) <= ATTACK.reach
    );
  };

  /** Under a ball to attack, up to meet it: takes off early enough, or a bit late, and swings. */
  const attack = (b: Bot): boolean => {
    const { me, spot } = b;
    const { team, count } = match.touches;
    // With a dizzy team mate the second ball is the only one anyone can jump for.
    const forced = match.players.some((p) => p.team === me.team && p.dizzy);
    const due = count === MATCH.touches - 1 || (count === 1 && (b.early || forced));
    if (team !== me.team || !due || me.dizzy || !spot || !(b.spikes || forced) || !mine(me, spot)) {
      return false;
    }
    if (me.mode === "air") {
      const { x, y, z } = match.ball.pos;
      const reaches = Math.hypot(x - me.pos.x, y - me.y - PLAYER.height, z - me.pos.z);
      // Not just above the sand, where a late press would be a dive.
      const high = me.y > PLAYER.jump * MATCH.step;
      const ripe = !b.patient || !later(me);
      if (ripe && me.armed <= 0 && high && sideOf(x) === me.team && reaches <= ATTACK.reach) {
        swing(me);
      }
      return true; // the stick keeps aiming until the hit
    }
    const meet = meeting(match.ball);
    if (!meet || sideOf(meet.x) !== me.team) {
      return false;
    }
    const goal = { x: meet.x + b.off.x, z: meet.z + b.off.z };
    go(me, goal);
    const near = Math.hypot(goal.x - me.pos.x, goal.z - me.pos.z) <= BOT.jumpFrom;
    if (near && meet.time <= RISE * b.takeOff) {
      press(me, "b");
    }
    return true;
  };

  /** Whether it goes up at the net against the other side's attack; one bot of a side does. */
  const block = (b: Bot): boolean => {
    const { me } = b;
    const { touches, ball } = match;
    // Only while the ball is still theirs: once it is over, it is played like any other.
    const coming = touches.team !== me.team && sideOf(ball.pos.x) !== me.team;
    // A second ball attack shows only once someone on that side is in the air.
    const early =
      touches.count === 1 && match.players.some((p) => p.team !== me.team && p.mode === "air");
    if (!coming || (touches.count < MATCH.touches - 1 && !early)) {
      b.blocks = null;
      return false;
    }
    const first = bots.find((x) => x.me.team === me.team) === b;
    b.blocks ??= first && random() < BOT.blocks;
    if (!b.blocks) {
      return false;
    }
    const side = me.team === "left" ? -1 : 1;
    const time = -ball.pos.x / ball.vel.x; // until it is at the net
    const z =
      time > 0 ? ball.pos.z + ball.vel.z * time + (ball.drift * time * time) / 2 : ball.pos.z;
    go(me, { x: side * NET_GAP, z });
    const hitter = match.players.some((p) => p.team !== me.team && p.mode === "air");
    // A ball lobbed high over its head is not worth a jump.
    const height = ball.pos.y + ball.vel.y * time - (ball.gravity * time * time) / 2;
    const soon = time > 0 && time < BOT.blockIn && height <= HIT + BLOCK.above;
    if (Math.abs(me.pos.x) <= BLOCK.near && (hitter || soon)) {
      press(me, "b");
    }
    return true;
  };

  /** Dives for a ball about to land that it cannot walk to; says whether it did. */
  const lunge = (me: Player, spot: Spot): boolean => {
    const { time } = landing(match.ball);
    const dx = spot.x - me.pos.x;
    const dz = spot.z - me.pos.z;
    const away = Math.hypot(dx, dz);
    const walks = PLAYER.reach + PLAYER.speed * time;
    const dives = DIVE.front + DIVE.speed * time;
    if (me.mode !== "stand" || time > DIVE.time || away <= walks || away > dives) {
      return false;
    }
    steer(me, dx / away, dz / away);
    press(me, "a");
    return true;
  };

  const walk = (b: Bot): void => {
    const { me, spot } = b;
    if (block(b) || attack(b)) {
      return;
    }
    // On its own side it goes for its ball, and otherwise holds still for the pass.
    if (spot && sideOf(spot.x) === me.team) {
      if (match.touches.last === me.id) {
        clear(me);
      } else if (mine(me, spot)) {
        if (!b.dives || !lunge(me, spot)) {
          go(me, spot);
        }
      } else {
        steer(me, 0, 0);
      }
    } else {
      go(me, b.home);
    }
  };

  return (dt) => {
    if (match.phase !== "serve") {
      serveIn = null;
    }
    for (const b of bots) {
      if (match.phase === "rally") {
        watch(b, dt);
        walk(b);
        continue;
      }
      b.spot = null;
      b.flight = 0;
      b.blocks = null;
      if (match.phase === "serve" && match.server === b.me.id) {
        serve(b, dt);
      } else {
        steer(b.me, 0, 0);
      }
    }
  };
}
