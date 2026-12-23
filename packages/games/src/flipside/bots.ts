import { NO_COLOR, PLAYER_COLORS } from "../colors.ts";
import type { Player } from "../types.ts";
import { isHeld } from "./board.ts";
import type { Tile } from "./board.ts";
import type { Caravan } from "./caravan.ts";
import { FLIPSIDE, KINDS } from "./config.ts";
import { apart } from "./hex.ts";
import type { Vec2 } from "./hex.ts";
import type { Castle, FlipsideMatch, Wanderer } from "./match.ts";
import { findWay, wayCost } from "./path.ts";
import { BEATS } from "./units.ts";
import type { Unit } from "./units.ts";

const NAMES = [
  "Acorn",
  "Bramble",
  "Clover",
  "Dumpling",
  "Hazel",
  "Juniper",
  "Marmalade",
  "Nettle",
  "Pebble",
  "Thimble",
];

type Range = readonly [number, number];

const BOT = {
  /** Seconds between looks; between them it keeps doing what it decided. */
  reaction: [0.25, 0.45] as Range,
  /** How much each bot likes trade, fights and castles, from least to most. */
  taste: [0.6, 1.5] as Range,
  /** A new plan has to be this much better than the one it has. */
  loyal: 1.5,
  /** Hexes every plan is taken to be away at least. */
  start: 2,
  /** m round a place in which it counts friends and foes. */
  around: 7,
  /** It runs from this many times its own strength. */
  fear: 1.7,
  /** Units it wants to have for the walls. */
  siege: 4,
};

/** What each plan is worth, before the way there. */
const WORTH = {
  explore: 5,
  lost: 11,
  hire: 6,
  wanderer: 8,
  gem_mine: 14,
  gold_mine: 9,
  tradecamp: 6,
  barracks: 7,
  elves: 6,
  /** A gem in a caravan. */
  gem: 18,
  walls: 20,
  /** Added when the outer wall is down, and when both are. */
  breach: 14,
  open: 70,
  dragon: 45,
  defend: 90,
};

type Plan =
  | { type: "explore" | "take" | "hire" | "stay"; tile: Tile }
  | { type: "wanderer"; tile: Tile; who: Wanderer }
  | { type: "rob"; tile: Tile; wagon: Caravan }
  | { type: "siege"; tile: Tile; castle: Castle };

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

const strength = (units: ReadonlyArray<Unit>): number =>
  units.reduce((sum, u) => sum + 0.3 + (0.7 * u.health) / FLIPSIDE.unit.health, 0);

/**
 * Plays the kings `ids` through the same input as people; call the result before each update.
 */
export function createBots(
  match: FlipsideMatch,
  ids: ReadonlyArray<string>,
  random: () => number = Math.random,
): (dt: number) => void {
  const between = ([from, to]: Range) => from + random() * (to - from);
  const { board } = match;
  const bots = ids.map((id) => ({
    king: match.king(id)!,
    wait: between(BOT.reaction),
    plan: null as Plan | null,
    taste: { trade: between(BOT.taste), fight: between(BOT.taste), siege: between(BOT.taste) },
    /** Whether its units are away on an order. */
    sent: false,
  }));
  type Bot = (typeof bots)[0];

  const foesNear = (id: string, at: Vec2) =>
    match.units.filter((u) => u.owner !== id && apart(u.pos, at) < BOT.around);

  /** Everything the bot could do now, with what it is worth and how many hexes away it is. */
  function options({ king, taste }: Bot): Array<{ plan: Plan; worth: number; far: number }> {
    const { id } = king;
    const here = board.at(king.pos)!;
    const free = match.free(id);
    const far = new Map([[here, 0]]);
    const reached = [here];
    for (const tile of reached) {
      for (const n of tile.next) {
        if (n && !far.has(n) && (free(n) || !n.faceUp || n.place === "castle")) {
          far.set(n, far.get(tile)! + 1);
          if (free(n)) {
            reached.push(n);
          }
        }
      }
    }
    const party = match.party(id);
    const army = party.filter((u) => u.order.type !== "guard");
    const power = strength(army);
    const room = FLIPSIDE.party - party.length;
    const out: Array<{ plan: Plan; worth: number; far: number }> = [];
    const add = (plan: Plan, worth: number) => {
      const steps = far.get(plan.tile);
      if (steps !== undefined && worth > 0) {
        out.push({ plan, worth, far: steps });
      }
    };
    const safe = (tile: Tile) => strength(foesNear(id, tile.at)) < power * 1.1;

    const mines = board.tiles.filter((t) => t.place === "gem_mine" && t.owner === id).length;
    const knows = (place: string) => board.tiles.some((t) => t.faceUp && t.place === place);
    const lost = !knows("bank") || !knows("tavern");
    for (const tile of far.keys()) {
      if (!tile.faceUp) {
        add({ type: "explore", tile }, lost ? WORTH.lost : WORTH.explore);
      } else if (tile.place === "tavern" && king.gold >= FLIPSIDE.price.archer && room > 0) {
        add({ type: "hire", tile }, WORTH.hire * room);
      } else if (tile.place && isHeld(tile.place) && tile.owner !== id && safe(tile)) {
        const base = WORTH[tile.place];
        const like =
          tile.place === "gem_mine" ? taste.trade * (mines < 2 ? 1.4 : 0.7) : tile.owner ? 0.8 : 1;
        add({ type: "take", tile }, army.length > 0 ? base * like : 0);
      }
    }
    if (room > 0) {
      for (const who of match.wanderers) {
        const tile = board.at(who.pos)!;
        if (tile.faceUp) {
          add({ type: "wanderer", tile, who }, WORTH.wanderer);
        }
      }
    }
    for (const wagon of match.caravans) {
      const tile = board.at(wagon.pos)!;
      if (wagon.back === 0 && wagon.side !== id && wagon.gems > 0 && safe(tile)) {
        const nearly = match.king(wagon.side)!.gems + wagon.gems >= FLIPSIDE.goal ? 3 : 1;
        const mine = wagon.owner === id ? 1.5 : 1;
        add(
          { type: "rob", tile, wagon },
          army.length > 0 ? WORTH.gem * wagon.gems * taste.fight * nearly * mine : 0,
        );
      }
    }
    for (const castle of match.castles) {
      const { tile, walls, owner } = castle;
      const sieged = tile.taker !== null && tile.taker !== id;
      if (owner === id || sieged) {
        if (sieged) {
          add({ type: "stay", tile }, WORTH.defend * (owner === id ? 1.5 : 1));
        }
      }
      if (owner !== id && walls[1] === 0) {
        add({ type: "stay", tile }, army.length > 1 ? WORTH.open : 0);
      } else if (owner !== id && army.length >= BOT.siege && safe(tile)) {
        const worth = WORTH.walls * taste.siege + (walls[0] === 0 ? WORTH.breach : 0);
        add({ type: "siege", tile, castle }, worth);
      }
    }
    if (match.dragon && army.length > 0) {
      const { hoard } = board;
      const urgent = hoard.taker && hoard.taker !== id ? 1 + hoard.taking / 10 : 1;
      add({ type: "stay", tile: hoard }, WORTH.dragon * urgent * Math.min(1, power / 2));
    }
    return out;
  }

  const holds = (bot: Bot, plan: Plan): boolean => {
    const { id, gold } = bot.king;
    const army = match.party(id).filter((u) => u.order.type !== "guard").length;
    switch (plan.type) {
      case "explore":
        return !plan.tile.faceUp;
      case "take":
        return plan.tile.owner !== id && army > 0;
      case "hire":
        return gold >= FLIPSIDE.price.archer && match.party(id).length < FLIPSIDE.party;
      case "wanderer":
        return match.wanderers.includes(plan.who) && match.party(id).length < FLIPSIDE.party;
      case "rob":
        return plan.wagon.back === 0 && plan.wagon.side !== id && plan.wagon.gems > 0 && army > 0;
      case "siege":
        return plan.castle.walls[1] > 0 && army > 1;
      case "stay":
        return (
          army > 0 &&
          (plan.tile.place === "hoard" || plan.tile.taker !== null || plan.tile.owner !== id)
        );
    }
  };

  function decide(bot: Bot): void {
    const score = ({ worth, far }: { worth: number; far: number }) => worth / (BOT.start + far);
    const all = options(bot).sort((a, b) => score(b) - score(a));
    const best = all[0];
    if (bot.plan && holds(bot, bot.plan)) {
      const { plan } = bot;
      const now = all.find((o) => o.plan.type === plan.type && o.plan.tile === plan.tile);
      const as = now ? score(now) : plan.type === "rob" || plan.type === "wanderer" ? 1 : 0.5;
      if (!best || score(best) < as * BOT.loyal) {
        return;
      }
    }
    bot.plan = best?.plan ?? null;
  }

  function look(bot: Bot): void {
    const { king } = bot;
    const { id } = king;
    const send = (data: unknown) => match.input(id, data);
    const press = (button: string) => {
      send({ button, down: true });
      send({ button, down: false });
    };
    const steer = (to: Vec2, near = 0.4) => {
      const far = apart(king.pos, to);
      send({
        stick:
          far < near
            ? { x: 0, y: 0 }
            : { x: (to.x - king.pos.x) / far, y: (to.y - king.pos.y) / far },
      });
    };
    /** Sends everybody to `to`, at most as far as they can be sent. */
    const order = (to: Vec2) => {
      const k = Math.max(FLIPSIDE.send, apart(king.pos, to));
      send({ button: "a", down: true });
      send({ aim: { x: (to.x - king.pos.x) / k, y: (to.y - king.pos.y) / k } });
      send({ button: "a", down: false });
      bot.sent = true;
    };
    const callBack = () => {
      if (bot.sent) {
        press("a");
        bot.sent = false;
      }
    };
    const here = board.at(king.pos)!;
    /** A step on the way to `tile`; true once there. */
    const travel = (tile: Tile): boolean => {
      if (tile === here) {
        return true;
      }
      const way = findWay(board, here, tile, match.free(id), wayCost(false));
      if (way) {
        // Straight at the next hex, so that a face-down one is pushed against.
        steer(way[0].at);
      }
      return false;
    };

    const army = match.party(id).filter((u) => u.order.type !== "guard");
    const foes = foesNear(id, king.pos);
    decide(bot);
    const { plan } = bot;
    const brave = plan?.type === "stay" || plan?.type === "siege";
    if (!brave && foes.length > 0 && strength(foes) > BOT.fear * Math.max(0.5, strength(army))) {
      callBack();
      bot.plan = null;
      if (!travel(king.castle.tile)) {
        return;
      }
    }
    if (!plan) {
      callBack();
      send({ stick: { x: 0, y: 0 } });
      return;
    }
    if (plan.type !== "rob" && plan.type !== "siege") {
      callBack();
    }
    switch (plan.type) {
      case "explore":
        travel(plan.tile);
        break;
      case "take":
      case "stay":
        if (travel(plan.tile)) {
          steer({ x: plan.tile.at.x, y: plan.tile.at.y + 0.6 });
        }
        break;
      case "hire":
        if (travel(plan.tile)) {
          steer(plan.tile.at);
          if (apart(king.pos, plan.tile.at) < 1.5) {
            // The kind that beats most of what the others have.
            const rivals = match.units.filter((u) => u.owner !== id);
            const good = (kind: (typeof KINDS)[0]) =>
              rivals.filter((u) => u.kind === BEATS[kind]).length -
              2 * match.party(id).filter((u) => u.kind === kind).length;
            const want = [...KINDS].sort((a, b) => good(b) - good(a))[0];
            press("b");
            for (let i = 0; i < KINDS.length && king.menu && KINDS[king.menu.pick] !== want; i++) {
              send({ stick: { x: 1, y: 0 } });
              send({ stick: { x: 0, y: 0 } });
            }
            if (king.menu) {
              press("a");
              press("b");
            }
          }
        }
        break;
      case "wanderer":
        plan.tile = board.at(plan.who.pos)!;
        if (travel(plan.tile)) {
          steer(plan.who.pos);
        }
        if (match.wandererNear(king) === plan.who) {
          press("b");
        }
        break;
      case "rob": {
        const { pos } = plan.wagon;
        plan.tile = board.at(pos)!;
        if (travel(plan.tile)) {
          steer(pos, 2);
        }
        if (apart(king.pos, pos) < FLIPSIDE.send) {
          order(pos);
        }
        break;
      }
      case "siege": {
        const { at } = plan.castle.tile;
        if (apart(king.pos, at) < FLIPSIDE.send - 1) {
          send({ stick: { x: 0, y: 0 } });
          order(at);
        } else {
          travel(plan.castle.tile);
        }
        break;
      }
    }
    // A guard for a mine it has just taken, if it can spare one.
    if (here.place === "gem_mine" && here.owner === id && army.length >= 4) {
      const guarded = match.party(id).filter((u) => u.order.type === "guard").length;
      if (guarded === 0) {
        press("x");
      }
    }
  }

  return (dt) => {
    for (const bot of bots) {
      bot.wait -= dt;
      if (bot.wait <= 0) {
        bot.wait += between(BOT.reaction);
        if (match.phase === "play") {
          look(bot);
        }
      }
    }
  };
}
