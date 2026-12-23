// The hexes: what each looks like, turning over, who holds it, and the walls of castles.
import { Color, Group, Mesh, MeshBasicMaterial } from "three";
import type { Scene, BufferGeometry } from "three";
import { mergeModel } from "../home/model.ts";
import { Shapes } from "../home/shapes.ts";
import type { Point } from "../home/shapes.ts";
import { toyMaterial } from "../look.ts";
import type { Ground, PlaceKind, Tile } from "./board.ts";
import { beyond, isHeld } from "./board.ts";
import { FLIPSIDE } from "./config.ts";
import { CORNER, HEADINGS, SIDE, apart } from "./hex.ts";
import type { Vec2 } from "./hex.ts";
import type { FlipsideEvent, FlipsideMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import type { Asset } from "./models.ts";
import { lineMaterial, outlined } from "./outline.ts";

/** m a tile is thick. Its top is at 0. */
const THICK = 0.6;
const FLAT = 0.12; // m, what is lower lies on the ground
const WATER = -0.25; // m, the river's
/** `tall`: hills are stretched, so that they read as hills from above. */
const HILL = { tall: 2, high: 0.45, top: 1.8, foot: 2.65 };
const BRIDGE = { low: 0.1, high: 0.3 };

const C = {
  rock: "#8d7a6c",
  grass: "#8cc152",
  road: "#e3c48d",
  kerb: "#c9a46a",
  water: "#4fb6cf",
  foam: "#e6f7f2",
  back: "#4a5488",
  line: "#7480b8",
  mark: "#f4ead0",
};

/** The line round a place that is nobody's. */
const FREE = "#fff3d6";
/** How far the colours of plain ground go toward one, so that it stays behind what can be used. */
const CALM_SHARE = 0.4;
/** How much of the light and dark of its faces it shows. */
const CALM_TONE = 0.4;
const CALM: Partial<Record<Ground, string>> = {
  grass: "#9cc76b",
  hills: "#a9cf78",
  woods: "#86b35c",
  desert: "#e8cf98",
  mountain: "#a5a99b",
};

const LOOKS: Record<"grass" | "hills" | "woods" | "desert" | "mountain", Array<Asset>> = {
  grass: [
    "tile_grass_flowers",
    "tile_grass_stones",
    "tile_grass_stump",
    "tile_grass_meadow",
    "tile_grass_circle",
  ],
  hills: ["tile_hills_round", "tile_hills_rocky", "tile_hills_terraced"],
  woods: ["tile_woods_firs", "tile_woods_oaks", "tile_woods_mixed"],
  desert: ["tile_desert_dunes", "tile_desert_cactus", "tile_desert_rocks"],
  mountain: ["tile_mountain_peaks", "tile_mountain_twin", "tile_mountain_waterfall"],
};
const PLACES: Partial<Record<PlaceKind, Asset>> = {
  gem_mine: "gem_mine",
  gold_mine: "gold_mine",
  tradecamp: "goblin_tradecamp",
  barracks: "barracks",
  elves: "elf_city",
  tavern: "tavern",
  bank: "dwarf_bank",
  tunnel: "tunnel_cave",
  hoard: "tile_grass_circle",
};

/** m above 0 of the ground at `p` on `tile`. */
export function groundAt(tile: Tile | null, p: Vec2): number {
  if (!tile || !tile.faceUp) {
    return 0;
  }
  const far = apart(tile.at, p);
  if (tile.ground === "hills" && tile.place === null) {
    return (
      HILL.tall * HILL.high * Math.min(1, Math.max(0, (HILL.foot - far) / (HILL.foot - HILL.top)))
    );
  }
  if (tile.bridge) {
    return BRIDGE.low + BRIDGE.high * Math.max(0, 1 - (far / SIDE) ** 2);
  }
  return 0;
}

const corner = (i: number, r: number, y: number): Point => {
  const angle = (i * Math.PI) / 3 - Math.PI / 6;
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
};

/** A flat hexagon at height `y` with sides down to the bottom of a tile. */
function slab(shapes: Shapes, y: number, top: string, side: string): void {
  for (let i = 0; i < 6; i++) {
    shapes.triangle([0, y, 0], corner(i, CORNER, y), corner(i + 1, CORNER, y), top);
    shapes.quad(
      corner(i, CORNER, y),
      corner(i + 1, CORNER, y),
      corner(i + 1, CORNER, -THICK),
      corner(i, CORNER, -THICK),
      side,
    );
  }
}

/** A band of a hexagon round the middle, `share` of the way round. */
function band(shapes: Shapes, from: number, to: number, y: number, color: string, share = 1) {
  const steps = 48;
  for (let n = 0; n < steps * share; n++) {
    const at = (k: number, r: number): Point => {
      const i = Math.floor(k / 8);
      const [a, b] = [corner(i, r, y), corner(i + 1, r, y)];
      const f = k / 8 - i;
      return [a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f];
    };
    shapes.quad(at(n, from), at(n + 1, from), at(n + 1, to), at(n, to), color);
  }
}

/** The side all hexes show face down: a card back with a compass star. */
function backGeometry(): BufferGeometry {
  const shapes = new Shapes();
  slab(shapes, 0, C.back, C.rock);
  band(shapes, CORNER * 0.78, CORNER * 0.84, 0.02, C.line);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const at = (turn: number, r: number): Point => [
      Math.cos(angle + turn) * r,
      0.03,
      Math.sin(angle + turn) * r,
    ];
    const long = i % 3 === 0 ? 1.35 : 0.95;
    shapes.triangle([0, 0.03, 0], at(-0.5, 0.42), at(0, long), C.mark);
    shapes.triangle([0, 0.03, 0], at(0.5, 0.42), at(0, long), C.line);
  }
  return shapes.build();
}

function riverGeometry(tile: Tile): BufferGeometry {
  const shapes = new Shapes();
  slab(shapes, WATER, C.water, C.rock);
  tile.next.forEach((n, i) => {
    if (n && n.ground !== "river") {
      // Corner i is just before way i, so the side of that way runs from it to the next.
      shapes.quad(
        corner(i, CORNER, WATER + 0.02),
        corner(i + 1, CORNER, WATER + 0.02),
        corner(i + 1, CORNER * 0.92, WATER + 0.02),
        corner(i, CORNER * 0.92, WATER + 0.02),
        C.foam,
      );
    }
  });
  // Long ripples, a few and quiet.
  for (const [x, z, w] of [
    [-0.9, -0.9, 1.1],
    [0.6, 0.2, 1.4],
    [-0.6, 1.2, 0.9],
  ]) {
    const y = WATER + 0.02;
    shapes.quad(
      [x - w, y, z],
      [x + w, y, z],
      [x + w * 0.8, y, z + 0.1],
      [x - w * 0.8, y, z + 0.1],
      "#83d0dd",
    );
  }
  return shapes.build();
}

const leads = (n: Tile | null): boolean =>
  n !== null && (n.ground === "road" || n.bridge || n.place === "castle");

function roadGeometry(tile: Tile): BufferGeometry {
  const shapes = new Shapes();
  slab(shapes, 0, C.grass, C.rock);
  for (const [half, y, color] of [
    [1.05, 0.02, C.kerb],
    [0.85, 0.04, C.road],
  ] as const) {
    for (let i = 0; i < 24; i++) {
      const at = (k: number): Point => [
        Math.cos((k * Math.PI) / 12) * half,
        y,
        Math.sin((k * Math.PI) / 12) * half,
      ];
      shapes.triangle([0, y, 0], at(i), at(i + 1), color);
    }
    tile.next.forEach((_, i) => {
      if (leads(beyond(tile, i))) {
        const { x, y: z } = HEADINGS[i];
        const [sx, sz] = [-z * half, x * half];
        shapes.quad(
          [sx, y, sz],
          [-sx, y, -sz],
          [x * SIDE - sx, y, z * SIDE - sz],
          [x * SIDE + sx, y, z * SIDE + sz],
          color,
        );
      }
    });
  }
  // A few tufts, so that it is not bare.
  for (let i = 0; i < 6; i++) {
    if (!leads(beyond(tile, i)) && (tile.look * 97 + i * 5) % 3 > 1) {
      const { x, y: z } = HEADINGS[i];
      for (const s of [-0.25, 0, 0.25]) {
        const [px, pz] = [x * 2 - z * s, z * 2 + x * s];
        shapes.triangle([px - 0.12, 0, pz], [px + 0.12, 0, pz], [px + s * 0.4, 0.5, pz], "#5c9c3c");
      }
    }
  }
  return shapes.build();
}

function plainGeometry(): BufferGeometry {
  const shapes = new Shapes();
  slab(shapes, 0, C.grass, C.rock);
  return shapes.build();
}

/** Takes the edge off a model's colours and shadows. */
function calm(g: BufferGeometry, ground: string): BufferGeometry {
  const color = g.getAttribute("color");
  const [c, to] = [new Color(), new Color(ground)];
  for (let i = 0; i < color.count; i++) {
    c.fromBufferAttribute(color, i).lerp(to, CALM_SHARE);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  g.getAttribute("corner").array.fill(CALM_TONE);
  return g;
}

/** Which model a tile shows; null for those made in code. */
function assetOf(tile: Tile): Asset | null {
  const place = tile.place && PLACES[tile.place];
  if (place) {
    return place;
  }
  if (tile.ground === "road" || tile.ground === "river" || tile.place === "castle") {
    return null;
  }
  const all = LOOKS[tile.ground];
  return all[Math.floor(tile.look * all.length)];
}

export interface Tiles {
  update(events: ReadonlyArray<FlipsideEvent>, dt: number): void;
  dispose(): void;
}

export function createTiles(
  scene: Scene,
  match: FlipsideMatch,
  colors: Record<string, string>,
): Tiles {
  const root = new Group();
  scene.add(root);
  const material = toyMaterial({ vertexColors: true, side: 2 });
  const shared = new Map<string, BufferGeometry>();
  const own: Array<BufferGeometry> = [];
  const get = (name: string, make: () => BufferGeometry): BufferGeometry => {
    let g = shared.get(name);
    if (!g) {
      g = make();
      shared.set(name, g);
    }
    return g;
  };
  const model = (asset: Asset, team?: string) =>
    get(asset + (team ?? ""), () => {
      const change: Record<string, string> = {};
      // Slabs of one board have one rock.
      if (MODELS.get(asset).has("ground") && asset !== "gem_mine") {
        change.rock = C.rock;
      }
      if (team) {
        change.team = team;
      }
      return mergeModel(MODELS.get(asset), change);
    });
  /** What stands on a place: not its ground, nor what lies flat on that, like rails and stones. */
  const standing = (asset: Asset) =>
    get(`${asset} standing`, () => {
      const whole = mergeModel(MODELS.get(asset), { ground: null, rock: null });
      const at = whole.getAttribute("position");
      const kept: Array<number> = [];
      for (let i = 0; i < at.count; i += 3) {
        if (Math.max(at.getY(i), at.getY(i + 1), at.getY(i + 2)) > THICK + FLAT) {
          kept.push(i, i + 1, i + 2);
        }
      }
      return whole.setIndex(kept);
    });
  const mesh = (geometry: BufferGeometry, cast = true): Mesh => {
    const m = new Mesh(geometry, material);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };
  const back = get("back", backGeometry);
  const plain = get("plain", plainGeometry);

  /** The lines round places, which take the colour of who holds them. */
  const lines = new Map<Tile, Mesh>();
  /** The face of a tile as it is now. */
  const face = (tile: Tile): Group => {
    const group = new Group();
    const asset = assetOf(tile);
    if (asset) {
      const quiet = tile.place === null ? CALM[tile.ground] : undefined;
      const m = mesh(
        quiet ? get(`${asset} calm`, () => calm(model(asset).clone(), quiet)) : model(asset),
      );
      if (tile.place !== null && tile.place !== "hoard") {
        lines.set(tile, outlined(m, FREE, "place", standing(asset)));
      }
      const tall = tile.ground === "hills" && tile.place === null ? HILL.tall : 1;
      m.scale.y = tall;
      m.position.y = -THICK * tall;
      if (tile.place === null && tile.look * 1000 - Math.floor(tile.look * 1000) < 0.5) {
        m.scale.x = -1;
      }
      group.add(m);
    } else if (tile.ground === "river") {
      const g = riverGeometry(tile);
      own.push(g);
      group.add(mesh(g, false));
      if (tile.bridge) {
        const b = mesh(model("wooden_bridge"));
        b.position.y = BRIDGE.low - THICK;
        const { x, y } = HEADINGS[tile.deck];
        b.rotation.y = -Math.atan2(y, x);
        b.scale.z = 1.55; // room for a king and his units
        group.add(b);
      }
    } else if (tile.ground === "road") {
      const g = roadGeometry(tile);
      own.push(g);
      group.add(mesh(g, false));
    } else {
      group.add(mesh(plain, false));
    }
    return group;
  };

  const ringMaterials = new Map(
    Object.entries(colors).map(([id, color]) => [id, new MeshBasicMaterial({ color, side: 2 })]),
  );
  const under = new MeshBasicMaterial({ color: "#3b2418", side: 2 });
  const ring = (() => {
    const shapes = new Shapes();
    band(shapes, CORNER * 0.86, CORNER * 0.97, 0, "#ffffff");
    return shapes.build();
  })();
  const dark = (() => {
    const shapes = new Shapes();
    band(shapes, CORNER * 0.84, CORNER * 0.99, 0, "#ffffff");
    return shapes.build();
  })();
  shared.set("ring", ring);
  shared.set("dark", dark);

  const views = match.board.tiles.map((tile) => {
    const group = new Group();
    group.position.set(tile.at.x, 0, tile.at.y);
    // Turns round the middle of its thickness.
    const turning = new Group();
    turning.position.y = -THICK / 2;
    const front = new Group();
    front.position.y = THICK / 2;
    front.add(face(tile));
    const reverse = mesh(back, false);
    reverse.rotation.x = Math.PI;
    reverse.position.y = -THICK / 2;
    turning.add(front, reverse);
    const holder = new Mesh(ring, under);
    holder.position.y = 0.07;
    const taker = new Mesh(ring.clone(), under);
    taker.position.y = 0.11;
    const track = new Mesh(dark, under);
    track.position.y = 0.09;
    own.push(taker.geometry);
    group.add(turning, holder, track, taker);
    root.add(group);
    return { tile, group, turning, front, reverse, holder, taker, track, turn: 1 };
  });

  const castles = match.castles.map((castle) => {
    const group = new Group();
    group.position.set(castle.tile.at.x, 0, castle.tile.at.y);
    const keep = mesh(model("toy_castle", colors[castle.owner]));
    const inner = mesh(model("castle_inner_wall"));
    const outer = mesh(model("castle_outer_wall"));
    group.add(keep, inner, outer);
    for (const part of [keep, inner, outer]) {
      outlined(part, colors[castle.owner], "place");
    }
    root.add(group);
    return { castle, walls: [outer, inner] };
  });

  return {
    update(events, dt) {
      for (const e of events) {
        if (e.type === "bank") {
          for (const view of views) {
            if (view.tile === e.from || view.tile === e.to) {
              view.front.clear();
              lines.delete(view.tile);
              view.front.add(face(view.tile));
              view.turn = 0;
            }
          }
        }
      }
      for (const v of views) {
        const { tile } = v;
        v.turn = Math.min(1, v.turn + dt / FLIPSIDE.flip);
        const k = tile.faceUp ? Math.min(v.turn, tile.age / FLIPSIDE.flip) : 0;
        const smooth = k * k * (3 - 2 * k);
        v.turning.rotation.x = Math.PI * (1 - smooth);
        v.turning.position.y = -THICK / 2 + Math.sin(Math.PI * smooth) * 2.6;
        v.front.visible = k > 0;
        v.reverse.visible = k < 1;
        const held = tile.place !== null && isHeld(tile.place) && k === 1;
        v.holder.visible = held && tile.owner !== null;
        const line = lines.get(tile);
        if (line) {
          line.material = lineMaterial(held && tile.owner ? colors[tile.owner] : FREE, "place");
        }
        if (tile.owner) {
          v.holder.material = ringMaterials.get(tile.owner)!;
        }
        const whole =
          tile.place === "castle"
            ? FLIPSIDE.castle.hold
            : tile.place === "hoard"
              ? FLIPSIDE.dragon.hold
              : FLIPSIDE.capture;
        const share = Math.min(1, tile.taking / whole);
        v.taker.visible = v.track.visible = tile.taker !== null && share > 0;
        if (tile.taker) {
          v.taker.material = ringMaterials.get(tile.taker)!;
          v.taker.geometry.setDrawRange(0, Math.ceil(share * 48) * 6);
        }
      }
      for (const { castle, walls } of castles) {
        walls.forEach((wall, i) => {
          if (castle.walls[i] === 0) {
            wall.position.y = Math.max(-1.6, wall.position.y - 2.4 * dt);
            wall.visible = wall.position.y > -1.6;
          }
        });
      }
    },
    dispose() {
      scene.remove(root);
      [...shared.values(), ...own].forEach((g) => g.dispose());
      ringMaterials.forEach((m) => m.dispose());
      under.dispose();
      material.dispose();
    },
  };
}
