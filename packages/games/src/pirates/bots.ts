import { NO_COLOR, PLAYER_COLORS } from "../colors.ts";
import type { Player } from "../types.ts";
import { CHESTS } from "./chests.ts";
import type { PirateMatch } from "./match.ts";
import { BATH, SEA } from "./sea.ts";
import type { Island } from "./sea.ts";
import { PIRATES, angleDelta } from "./ship.ts";
import type { Ship, Vec2 } from "./ship.ts";

const NAMES = [
  "Barnacle",
  "Biscuit",
  "Driftwood",
  "Kipper",
  "Periwinkle",
  "Pickles",
  "Rumcake",
  "Seaweed",
  "Teapot",
  "Walnut",
];

type Range = readonly [number, number];

const BOT = {
  /** Seconds between looks; between them it keeps doing what it decided. */
  reaction: [0.4, 0.7] as Range,
  /** How far it pushes the stick: people can sail faster. */
  speed: 0.75,
  /** Seconds it waits with a loaded cannon, and between two rams. */
  rest: { fire: [0.5, 2] as Range, ram: [4, 8] as Range },
  /** m within which it fires, and how far off (rad) it aims, either way. */
  range: 11,
  error: 0.5,
  /** It rams what is this close to its bow (rad) and this near (m), with this much in the bar. */
  ram: { angle: 0.25, near: 9, bar: 0.5 },
  /** m it keeps from an island's shore, beyond its own size. */
  clear: 0.9,
  /** Chests from which it runs instead of hunting for more, and how far it looks ahead then, m. */
  rich: 2,
  flight: 10,
  /** m it stays off the edge when it picks a place to go. */
  edge: 3,
};

/** Bots with names and colours that are not `taken`. */
export function botPlayers(count: number, taken: ReadonlyArray<string>): Array<Player> {
  const names = NAMES.filter((n) => !taken.includes(n));
  const colors = PLAYER_COLORS.filter((c) => !taken.includes(c));
  return Array.from({ length: count }, (_, index) => ({
    id: `bot-${index + 1}`,
    name: names[index],
    index,
    color: colors[index] ?? NO_COLOR,
  }));
}

const apart = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);
const angleTo = (a: Vec2, b: Vec2): number => Math.atan2(b.y - a.y, b.x - a.x);

/** The first island closer than `clear` to the straight way from `from` to `to`. */
function inTheWay(from: Vec2, to: Vec2, islands: ReadonlyArray<Island>, clear: number) {
  const way = apart(from, to) || 1;
  const x = (to.x - from.x) / way;
  const y = (to.y - from.y) / way;
  return islands
    .filter(({ pos, radius }) => {
      const along = (pos.x - from.x) * x + (pos.y - from.y) * y;
      const off = Math.abs((pos.x - from.x) * y - (pos.y - from.y) * x);
      return along > 0 && along < way + radius && off < radius + clear;
    })
    .sort((a, b) => apart(from, a.pos) - apart(from, b.pos))
    .at(0);
}

/** The angle to sail at from `from` to `to`, round the islands. */
export function course(from: Vec2, to: Vec2, islands: ReadonlyArray<Island>): number {
  const straight = angleTo(from, to);
  const clear = PIRATES.radius + BOT.clear;
  const island = inTheWay(from, to, islands, clear);
  if (!island) {
    return straight;
  }
  const middle = angleTo(from, island.pos);
  const side = angleDelta(middle, straight) < 0 ? -1 : 1;
  const reach = (island.radius + clear) / apart(from, island.pos);
  return middle + side * (reach < 1 ? Math.asin(reach) : Math.PI / 2 + 0.2);
}

/**
 * Sails the ships `ids` through the same input as people; call the result before each update.
 */
export function createBots(
  match: PirateMatch,
  ids: ReadonlyArray<string>,
  random: () => number = Math.random,
): (dt: number) => void {
  const { islands } = BATH;
  const between = ([from, to]: Range) => from + random() * (to - from);
  const bots = ids.map((id) => ({
    ship: match.ships.find((s) => s.id === id)!,
    wait: between(BOT.reaction),
    /** When it fires and rams again. */
    fires: between(BOT.rest.fire),
    rams: 0,
  }));

  const worth = (id: string) =>
    match.chests.reduce((sum, c) => sum + (c.holder === id ? CHESTS[c.kind].points : 0), 0);

  /** The chest or loaded ship that brings the most for the way there. */
  function pickTarget(me: Ship): { pos: Vec2; ship: Ship | null } | null {
    const loose = match.chests
      .filter((c) => c.holder === null)
      .map((c) => ({
        pos: c.pos,
        ship: null,
        value: CHESTS[c.kind].points / (1 + apart(me.pos, c.pos)),
      }));
    const loaded = match.ships
      .filter((s) => s !== me && worth(s.id) > 0)
      .map((ship) => ({
        pos: ship.pos,
        ship,
        value: worth(ship.id) / (1 + apart(me.pos, ship.pos)),
      }));
    return [...loose, ...loaded].sort((a, b) => b.value - a.value).at(0) ?? null;
  }

  /** The place within reach that is furthest from everyone else. */
  function refuge(me: Ship): Vec2 {
    const others = match.ships.filter((s) => s !== me && s.sunk === 0);
    const x = SEA.width / 2 - BOT.edge;
    const y = SEA.height / 2 - BOT.edge;
    const room = (p: Vec2) => {
      const turn = Math.abs(angleDelta(me.heading, angleTo(me.pos, p)));
      return Math.min(...others.map((o) => apart(o.pos, p)), 2 * BOT.flight) - 2 * turn;
    };
    return Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * 2 * Math.PI;
      return {
        x: Math.max(-x, Math.min(x, me.pos.x + Math.cos(angle) * BOT.flight)),
        y: Math.max(-y, Math.min(y, me.pos.y + Math.sin(angle) * BOT.flight)),
      };
    })
      .filter((p) => apart(me.pos, p) > BOT.flight / 2) // a corner is no way out
      .reduce((best, p) => (room(p) > room(best) ? p : best));
  }

  function look(bot: (typeof bots)[number]): void {
    const me = bot.ship;
    const send = (data: unknown) => match.input(me.id, data);
    const rich = match.chests.filter((c) => c.holder === me.id).length >= BOT.rich;
    const target = rich ? null : pickTarget(me);
    const near = match.ships
      .filter((s) => s !== me && s.sunk === 0 && s.air === 0)
      .sort((a, b) => apart(me.pos, a.pos) - apart(me.pos, b.pos))
      .at(0);
    const foe = target?.ship ?? near;
    const clearShot =
      foe !== undefined &&
      apart(me.pos, foe.pos) < BOT.range &&
      !inTheWay(me.pos, foe.pos, islands, PIRATES.shot.radius);

    // Aims for one look, so that people see it coming, then fires.
    if (me.aiming) {
      if (foe) {
        const flight = apart(me.pos, foe.pos) / PIRATES.shot.speed;
        const there = { x: foe.pos.x + foe.vel.x * flight, y: foe.pos.y + foe.vel.y * flight };
        const angle = angleTo(me.pos, there) + (random() * 2 - 1) * BOT.error;
        send({ aim: { x: Math.cos(angle), y: Math.sin(angle) } });
      }
      send({ button: "a", down: false });
      bot.fires = match.time + PIRATES.shot.reload + between(BOT.rest.fire);
    }
    const ready = match.time >= bot.fires;
    let sideways = false;
    let angle = course(me.pos, target?.pos ?? refuge(me), islands);
    if (clearShot) {
      const off = angleDelta(me.heading, angleTo(me.pos, foe.pos));
      const beside = Math.abs(Math.abs(off) - Math.PI / 2) < PIRATES.shot.arc / 2;
      const rams =
        target?.ship === foe &&
        Math.abs(off) < BOT.ram.angle &&
        apart(me.pos, foe.pos) < BOT.ram.near;
      if (rams && !me.ramming && me.ram >= BOT.ram.bar && match.time >= bot.rams) {
        send({ button: "b", down: true });
        bot.rams = match.time + between(BOT.rest.ram);
      } else if (ready && beside) {
        send({ button: "a", down: true });
      } else if (ready && target?.ship === foe && !me.ramming) {
        sideways = true;
        const side = off < 0 ? 1 : -1; // the shorter turn that puts it on a side
        angle = me.heading + off + (side * Math.PI) / 2;
      }
      if (me.ramming && !rams) {
        send({ button: "b", down: false });
      }
    } else if (me.ramming) {
      send({ button: "b", down: false });
    }
    if (sideways) {
      const ahead = { x: me.pos.x + Math.cos(angle) * 5, y: me.pos.y + Math.sin(angle) * 5 };
      angle = course(me.pos, ahead, islands);
    }
    send({ stick: { x: Math.cos(angle) * BOT.speed, y: Math.sin(angle) * BOT.speed } });
  }

  return (dt) => {
    for (const bot of bots) {
      bot.wait -= dt;
      if (bot.wait <= 0) {
        bot.wait += between(BOT.reaction);
        if (match.phase === "sail" && bot.ship.sunk === 0) {
          look(bot);
        }
      }
    }
  };
}
