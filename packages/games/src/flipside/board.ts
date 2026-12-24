import { BOARD, FLIPSIDE } from "./config.ts";
import { HEADINGS, SIDE, WAYS, centre, column, distance, hexAt } from "./hex.ts";
import type { Hex, Vec2 } from "./hex.ts";

export type Ground = "grass" | "road" | "hills" | "woods" | "desert" | "mountain" | "river";
/** Places a king can hold. */
export type Held = "gem_mine" | "gold_mine" | "tradecamp" | "barracks" | "elves";
export type PlaceKind = Held | "castle" | "tavern" | "bank" | "tunnel" | "hoard";
const HELD: ReadonlySet<string> = new Set<Held>([
  "gem_mine",
  "gold_mine",
  "tradecamp",
  "barracks",
  "elves",
]);
export const isHeld = (place: PlaceKind): place is Held => HELD.has(place);

export interface Tile {
  hex: Hex;
  at: Vec2;
  ground: Ground;
  bridge: boolean;
  /** The way (0…2) a bridge runs. */
  deck: number;
  place: PlaceKind | null;
  /** Who holds it, or whose castle it is. */
  owner: string | null;
  /** Who is taking it, and for how many seconds. */
  taker: string | null;
  taking: number;
  /** Gems waiting in a mine, and seconds spent on the next. */
  gems: number;
  digging: number;
  faceUp: boolean;
  /** Seconds since it was flipped. */
  age: number;
  /** 0…1, for picking how it looks. */
  look: number;
  /** Its neighbours in the order of `WAYS`; null is the sea. */
  next: Array<Tile | null>;
}

export interface Board {
  tiles: Array<Tile>;
  castles: Array<Tile>;
  hoard: Tile;
  /** Goes up whenever ways may have changed. */
  version: number;
  at(p: Vec2): Tile | null;
}

/** m from the middle of a bridge one can walk. */
const PLANKS = 0.8;

const slot = ({ q, r }: Hex): number => (r + 12) * 64 + q + 24;

/** The hex beside `tile` that way, unless it is over the side of a bridge. */
export function beyond(tile: Tile, way: number): Tile | null {
  const n = tile.next[way];
  const along = (t: Tile) => !t.bridge || t.deck === way % 3;
  return n && along(tile) && along(n) ? n : null;
}

/** Whether anyone could ever walk there. */
export const solid = (t: Tile): boolean =>
  t.ground === "mountain" || (t.ground === "river" && !t.bridge);

/** Whether it lies open: turned over, and nothing in the way but a castle's walls. */
export const open = (t: Tile): boolean => t.faceUp && t.age >= FLIPSIDE.flip && !solid(t);

export function flip(board: Board, tile: Tile): void {
  tile.faceUp = true;
  tile.age = 0;
  board.version++;
}

/** Hexes from `from` to every other over ground one can walk on, face down or not. */
export function steps(from: Tile): Map<Tile, number> {
  const far = new Map([[from, 0]]);
  const queue = [from];
  for (const tile of queue) {
    for (let i = 0; i < 6; i++) {
      const n = beyond(tile, i);
      if (n && !solid(n) && !far.has(n)) {
        far.set(n, far.get(tile)! + 1);
        queue.push(n);
      }
    }
  }
  return far;
}

/** How unequal the ways from the castles to `tile` are, in hexes. */
export function unfair(tile: Tile, castles: ReadonlyArray<Tile>): number {
  const far = steps(tile);
  const all = castles.map((c) => far.get(c) ?? 99);
  return Math.max(...all) - Math.min(...all);
}

/**
 * Moves from `pos` by `by`, sliding along hexes that are not `free`; `size` is kept from them.
 * Whoever is `afoot` keeps to the planks of a bridge. Gives the way (index in `WAYS`) of the ones it
 * ran into.
 */
export function slide(
  board: Board,
  pos: Vec2,
  by: Vec2,
  size: number,
  free: (t: Tile) => boolean,
  afoot = true,
): Array<number> {
  const from = board.at(pos);
  const p = { x: pos.x + by.x, y: pos.y + by.y };
  const next = (t: Tile, i: number) => (afoot ? beyond(t, i) : t.next[i]);
  let tile = board.at(p);
  if (tile !== from && (!tile || !free(tile) || (from && !next(from, from.next.indexOf(tile))))) {
    tile = from;
  }
  const hit: Array<number> = [];
  if (tile) {
    for (let i = 0; i < 6; i++) {
      const n = next(tile, i);
      if (n && free(n)) {
        continue;
      }
      const way = HEADINGS[i];
      const over = (p.x - tile.at.x) * way.x + (p.y - tile.at.y) * way.y - (SIDE - size);
      if (over > 0) {
        p.x -= way.x * over;
        p.y -= way.y * over;
        hit.push(i);
      }
    }
  }
  if (tile?.bridge && afoot) {
    const way = HEADINGS[tile.deck];
    const [x, y] = [p.x - tile.at.x, p.y - tile.at.y];
    const along = Math.abs(x * way.x + y * way.y);
    const aside = y * way.x - x * way.y;
    // Wider at the ends, to be led onto it.
    const room = PLANKS + 1.6 * Math.max(0, along - SIDE + PLANKS);
    const over = aside - Math.max(-room, Math.min(room, aside));
    p.x += way.y * over;
    p.y -= way.x * over;
    if (over !== 0) {
      hit.push(...tile.next.flatMap((_, i) => (i % 3 === tile.deck ? [] : [i])));
    }
  }
  pos.x = p.x;
  pos.y = p.y;
  return hit;
}

function lay(): Board {
  const slots: Array<Tile | undefined> = [];
  const tiles: Array<Tile> = [];
  const last = BOARD.rows.length - 1;
  for (let r = -last; r <= last; r++) {
    const count = BOARD.rows[Math.abs(r)];
    for (let i = 0; i < count; i++) {
      const hex = { q: i - (count - 1) / 2 - r / 2, r };
      const tile: Tile = {
        hex,
        at: centre(hex),
        ground: "grass",
        bridge: false,
        deck: 0,
        place: null,
        owner: null,
        taker: null,
        taking: 0,
        gems: 0,
        digging: 0,
        faceUp: false,
        age: 0,
        look: 0,
        next: [],
      };
      tiles.push(tile);
      slots[slot(hex)] = tile;
    }
  }
  const get = (h: Hex) => slots[slot(h)] ?? null;
  for (const t of tiles) {
    t.next = WAYS.map((w) => get({ q: t.hex.q + w.q, r: t.hex.r + w.r }));
  }
  return {
    tiles,
    castles: [],
    hoard: get({ q: 0, r: 0 })!,
    version: 0,
    at: (p) => get(hexAt(p)),
  };
}

/** The cheapest line of neighbours from one of `from` to one of `to`, where `cost` may be Infinity. */
function line(
  from: ReadonlyArray<Tile>,
  to: ReadonlySet<Tile>,
  cost: (t: Tile) => number,
): Array<Tile> | null {
  const best = new Map<Tile, { sum: number; back: Tile | null }>();
  const todo = new Set<Tile>();
  for (const t of from) {
    if (cost(t) < Infinity) {
      best.set(t, { sum: cost(t), back: null });
      todo.add(t);
    }
  }
  while (todo.size > 0) {
    let tile: Tile | null = null;
    for (const t of todo) {
      if (!tile || best.get(t)!.sum < best.get(tile)!.sum) {
        tile = t;
      }
    }
    todo.delete(tile!);
    if (to.has(tile!)) {
      const way: Array<Tile> = [];
      for (let t: Tile | null = tile; t; t = best.get(t)!.back) {
        way.unshift(t);
      }
      return way;
    }
    for (const n of tile!.next) {
      if (!n) {
        continue;
      }
      const sum = best.get(tile!)!.sum + cost(n);
      if (sum < (best.get(n)?.sum ?? Infinity)) {
        best.set(n, { sum, back: tile });
        todo.add(n);
      }
    }
  }
  return null;
}

/** Whether a road crosses the river without a bend, so that a bridge fits. */
const straight = (road: ReadonlyArray<Tile>): boolean =>
  road.every((t, i) => {
    return t.ground !== "river" || road[i - 1].next.indexOf(t) === t.next.indexOf(road[i + 1]);
  });

/** One try at a board; null if it did not work out. */
function attempt(kings: ReadonlyArray<string>, random: () => number) {
  const board = lay();
  const { tiles, hoard } = board;
  const pick = <T>(from: ReadonlyArray<T>): T | undefined =>
    from[Math.floor(random() * from.length)];
  const { column: cx, row: cy } = BOARD.castle;
  // Opposite corners first, so that two kings start far apart.
  const corners = [
    [-1, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
  ].map(([sx, sy]) => tiles.find((t) => t.hex.r === sy * cy && column(t.hex) === sx * cx)!);
  const near = (t: Tile, from: Tile) => distance(t.hex, from.hex);
  const home = (t: Tile) => Math.min(...corners.map((c) => near(t, c)));
  corners.forEach((c) => (c.place = "castle"));
  hoard.place = "hoard";
  const noise = new Map(tiles.map((t) => [t, random()]));

  // The river, from edge to edge between the castles, and two roads that cross it.
  const upright = random() < 0.5;
  const last = BOARD.rows.length - 1;
  const across = (t: Tile) => (upright ? column(t.hex) : t.hex.r);
  const along = (t: Tile) => (upright ? t.hex.r / last : column(t.hex) / (BOARD.rows[0] / 2));
  const edge = (side: number) =>
    tiles.filter((t) => t.next.includes(null) && Math.abs(across(t)) <= 1 && along(t) * side > 0.7);
  const bend = random() < 0.5 ? -1 : 1;
  const river = line(edge(-1), new Set(edge(1)), (t) =>
    home(t) < 2 || near(t, hoard) < 1 || Math.abs(across(t)) > 2
      ? Infinity
      : 1 + 3 * noise.get(t)! + (across(t) * bend * along(t) < 0 ? 1.5 : 0),
  );
  if (!river) {
    return null;
  }
  river.forEach((t) => (t.ground = "river"));
  const pairs = upright
    ? [
        [corners[0], corners[2]],
        [corners[3], corners[1]],
      ]
    : [
        [corners[0], corners[3]],
        [corners[2], corners[1]],
      ];
  for (const [a, b] of pairs) {
    const road = line([a], new Set([b]), (t) => {
      const twice = t.ground === "river" && t.next.some((n) => n?.bridge);
      return t === hoard || twice || (home(t) === 0 && t !== a && t !== b)
        ? Infinity
        : (t.ground === "river" ? 6 : 1) + noise.get(t)!;
    });
    if (!road || !straight(road)) {
      return null;
    }
    for (const [i, t] of road.entries()) {
      if (t.ground === "river") {
        t.bridge = true;
        t.deck = road[i - 1].next.indexOf(t) % 3;
      } else if (t.place === null) {
        t.ground = "road";
      }
    }
  }

  const plain = (t: Tile) => t.place === null && t.ground === "grass";
  const spread = (t: Tile, least: number) =>
    t.next.filter((n) => n && n.place !== null).length <= 1 - least;
  /** Puts a place on one of the plain hexes that `fits`. */
  const put = (kind: PlaceKind, fits: (t: Tile) => boolean): Tile | null => {
    const free = tiles.filter((t) => plain(t) && fits(t));
    const tile = pick(free.filter((t) => spread(t, 1))) ?? pick(free);
    if (tile) {
      tile.place = kind;
    }
    return tile ?? null;
  };

  // Deserts with a rich mine in each, one on each side of the river.
  const sides = [-1, 1];
  for (let i = 0; i < BOARD.deserts; i++) {
    const mine = put(
      "gem_mine",
      (t) => home(t) >= BOARD.wild && across(t) * sides[i % 2] > 0 && near(t, hoard) >= 2,
    );
    if (!mine) {
      return null;
    }
    mine.ground = "desert";
    for (const n of mine.next) {
      if (n && plain(n) && home(n) >= 2) {
        n.ground = "desert";
      }
    }
  }
  const placed: Array<Tile | null> = [];
  for (const c of corners) {
    placed.push(
      put("gold_mine", (t) => near(t, c) === 2 && home(t) === 2),
      put("gem_mine", (t) => near(t, c) >= 2 && near(t, c) <= 3 && home(t) >= 2),
    );
  }
  // A tavern on each side, about as far from both castles there.
  for (const [a, b] of [
    [corners[0], upright ? corners[3] : corners[2]],
    [corners[1], upright ? corners[2] : corners[3]],
  ]) {
    placed.push(put("tavern", (t) => Math.abs(near(t, a) - near(t, b)) <= 1 && near(t, a) <= 4));
  }
  for (const kind of ["tradecamp", "barracks", "elves", "bank"] as const) {
    placed.push(
      put(kind, (t) => home(t) >= BOARD.wild && near(t, hoard) >= 1 && unfair(t, corners) <= 4),
    );
  }
  for (const side of sides) {
    placed.push(put("gold_mine", (t) => home(t) >= BOARD.wild && across(t) * side >= 0));
  }
  const mouth = put("tunnel", (t) => home(t) >= BOARD.wild);
  placed.push(mouth, mouth && put("tunnel", (t) => home(t) >= BOARD.wild && near(t, mouth) >= 4));
  if (placed.includes(null)) {
    return null;
  }

  const whole = () => {
    const far = steps(corners[0]);
    return tiles.every((t) => t.place === null || far.has(t));
  };
  for (let i = 0; i < BOARD.mountains; i++) {
    const tile = pick(tiles.filter((t) => plain(t) && home(t) >= 2 && near(t, hoard) >= 2));
    if (tile) {
      tile.ground = "mountain";
      if (!whole()) {
        tile.ground = "grass";
      }
    }
  }
  for (const [ground, patches] of [
    ["woods", BOARD.woods],
    ["hills", BOARD.hills],
  ] as const) {
    for (let i = 0; i < patches; i++) {
      const tile = pick(tiles.filter((t) => plain(t) && home(t) >= 1));
      for (const t of tile ? [tile, ...tile.next.filter(() => random() < 0.45)] : []) {
        if (t && plain(t)) {
          t.ground = ground;
        }
      }
    }
  }

  board.castles = corners.slice(0, kings.length);
  corners.slice(kings.length).forEach((c) => (c.place = null));
  const fair = ["tradecamp", "barracks", "elves"].every(
    (kind) =>
      unfair(
        tiles.find((t) => t.place === kind)!,
        corners,
      ) <= 4,
  );
  return whole() && fair ? board : null;
}

/** A new board with a castle for each of `kings`, all face down but the castles and round them. */
export function makeBoard(kings: ReadonlyArray<string>, random: () => number): Board {
  for (;;) {
    const board = attempt(kings, random);
    if (!board) {
      continue;
    }
    board.tiles.forEach((t) => (t.look = random()));
    // Whose corner is whose changes from match to match.
    const seats = [...kings].sort(() => random() - 0.5);
    board.castles.forEach((castle, i) => {
      castle.owner = seats[i];
      for (const t of [castle, ...castle.next]) {
        if (t) {
          t.faceUp = true;
          t.age = FLIPSIDE.flip;
        }
      }
    });
    return board;
  }
}
