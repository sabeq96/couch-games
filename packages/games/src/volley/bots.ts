import { NO_COLOR, PLAYER_COLORS } from "../colors.ts";
import { landing } from "./ball.ts";
import { isIn, sideOf, startSpot } from "./court.ts";
import type { Spot } from "./court.ts";
import type { VolleyMatch } from "./match.ts";
import { PLAYER } from "./player.ts";
import type { Player } from "./player.ts";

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
  reaction: [0.25, 0.45] as Range,
  /** m it may be wrong by about where the ball lands. */
  error: 0.5,
  /** Seconds it waits before it serves. */
  serve: [0.8, 2] as Range,
  /** How far the stick goes, either way, to aim a serve: depth and across. */
  aim: { x: 0.5, z: 0.7 },
  /** Seconds a person stands still before it stops waiting for them to move. */
  idle: 0.5,
  /** m from its goal at which it stands still. */
  there: 0.15,
};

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
    return { me, home: startSpot(me.team, index), flight: 0, look: 0, spot: null };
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
      b.spot = { x: to.x + Math.cos(angle) * off, z: to.z + Math.sin(angle) * off };
    }
  };

  /**
   * Whether the ball coming down at `spot` is this one's to take, not their team mate's. Each judges
   * by their own guess, so now and then both leave one that falls between them. A person who stands
   * still out of reach of it is not waited for: they may have put their phone down.
   */
  const mine = (me: Player, spot: Spot): boolean => {
    if (sideOf(spot.x) !== me.team || !isIn(spot.x, spot.z) || match.touches.last === me.id) {
      return false;
    }
    const away = (p: Player) => Math.hypot(p.pos.x - spot.x, p.pos.z - spot.z);
    const order = (p: Player) => match.players.indexOf(p);
    const idle = (p: Player) =>
      !ids.includes(p.id) && p.stillFor > BOT.idle && away(p) > PLAYER.reach;
    return match.players.every(
      (p) =>
        p === me ||
        p.team !== me.team ||
        p.id === match.touches.last ||
        idle(p) ||
        away(me) < away(p) ||
        (away(me) === away(p) && order(me) < order(p)),
    );
  };

  const walk = (b: Bot): void => {
    const { me, spot } = b;
    let goal: Spot | null = b.home;
    // On its own side it goes for its ball, and otherwise holds still for the pass.
    if (spot && sideOf(spot.x) === me.team) {
      goal = mine(me, spot) ? spot : null;
    }
    const dx = goal ? goal.x - me.pos.x : 0;
    const dz = goal ? goal.z - me.pos.z : 0;
    const distance = Math.hypot(dx, dz);
    if (distance < BOT.there) {
      steer(me, 0, 0);
    } else {
      steer(me, dx / distance, dz / distance);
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
      if (match.phase === "serve" && match.server === b.me.id) {
        serve(b, dt);
      } else {
        steer(b.me, 0, 0);
      }
    }
  };
}
