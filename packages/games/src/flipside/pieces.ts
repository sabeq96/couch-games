// The kings, their units and caravans, and the mercenaries who wander.
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  RingGeometry,
  CircleGeometry,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { mergeModel } from "../home/model.ts";
import { toyMaterial } from "../look.ts";
import { FLIPSIDE } from "./config.ts";
import type { Kind } from "./config.ts";
import type { Vec2 } from "./hex.ts";
import type { FlipsideMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import type { Asset } from "./models.ts";
import { lineMaterial, outlined } from "./outline.ts";
import { groundAt } from "./tiles.ts";

/** Pieces are drawn this much bigger than their models, to be told apart from the sofa. */
const SCALE = { king: 1.75, unit: 1.35, wagon: 1.5, boat: 1.8 };
export const PIECE: Record<Kind, Asset> = {
  spearman: "spearman_piece",
  archer: "archer_piece",
  cavalry: "cavalry_piece",
};
/** What those who belong to nobody wear. */
const NOBODY = "#c9b48e";
/** The line round a mercenary. */
const FREE = "#fff3d6";
const HOP = { high: 0.22, long: 1.1 };

/** Where a thing is between its last two steps. */
export const between = (thing: { pos: Vec2; before: Vec2 }, k: number): Vec2 => ({
  x: thing.before.x + (thing.pos.x - thing.before.x) * k,
  y: thing.before.y + (thing.pos.y - thing.before.y) * k,
});

interface View {
  group: Group;
  body: Mesh;
  line: Mesh;
  /** m walked, for hopping. */
  walked: number;
  last: Vec2 | null;
  heading: number;
}

const flat = (color: string) =>
  new MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });

export function createPieces(scene: Scene, match: FlipsideMatch, colors: Record<string, string>) {
  const root = new Group();
  scene.add(root);
  const material = toyMaterial({ vertexColors: true });
  const geometries = new Map<string, BufferGeometry>();
  const model = (asset: Asset, color?: string): BufferGeometry => {
    const name = asset + (color ?? "");
    let g = geometries.get(name);
    if (!g) {
      g = mergeModel(MODELS.get(asset), color ? { team: color } : {});
      geometries.set(name, g);
    }
    return g;
  };
  const discs = Object.fromEntries(Object.entries(colors).map(([id, c]) => [id, flat(c)]));
  const cream = flat("#fff3d6");
  const disc = new CircleGeometry(0.65, 24).rotateX(-Math.PI / 2);
  const halo = new RingGeometry(1.0, 1.25, 32).rotateX(-Math.PI / 2);
  const gem = new OctahedronGeometry(0.42).scale(1, 1.25, 1);
  const gemMaterial = toyMaterial({ color: "#2fd9cf", emissive: "#0f6f78", roughness: 0.3 });

  const make = (geometry: BufferGeometry, scale: number, color: string): View => {
    const group = new Group();
    const body = new Mesh(geometry, material);
    body.scale.setScalar(scale);
    body.castShadow = true;
    group.add(body);
    root.add(group);
    const line = outlined(body, color, "piece");
    return { group, body, line, walked: 0, last: null, heading: Math.PI / 2 };
  };
  /** Moves a view to where its thing is, facing where it goes. `turn` = a heading to face. */
  const place = (view: View, at: Vec2, dt: number, lift = 0, turn?: number) => {
    const { last } = view;
    if (last) {
      const [dx, dy] = [at.x - last.x, at.y - last.y];
      const far = Math.hypot(dx, dy);
      if (far > 0.004 && far < 1.5) {
        view.walked += far;
        const to = turn ?? Math.atan2(dy, dx);
        const off = Math.atan2(Math.sin(to - view.heading), Math.cos(to - view.heading));
        view.heading += off * Math.min(1, 12 * dt);
      } else {
        view.walked = Math.ceil(view.walked / HOP.long) * HOP.long;
      }
    }
    view.last = at;
    const ground = groundAt(match.board.at(at), at);
    view.group.position.set(at.x, ground + lift, at.y);
    view.body.rotation.y = Math.PI / 2 - view.heading;
  };
  const hop = (view: View) => {
    view.body.position.y = Math.abs(Math.sin((view.walked / HOP.long) * Math.PI)) * HOP.high;
  };

  const kings = match.kings.map((king) => {
    const view = make(model("king_piece", colors[king.id]), SCALE.king, colors[king.id]);
    const ring = new Mesh(halo, discs[king.id]);
    ring.position.y = 0.1;
    const boat = new Mesh(model("rowing_boat"), material);
    boat.scale.setScalar(SCALE.boat);
    boat.castShadow = true;
    view.group.add(ring, boat);
    return { king, view, ring, boat };
  });
  const wagons = match.caravans.map((caravan) => {
    const view = make(
      model("caravan_wagon", colors[caravan.owner]),
      SCALE.wagon,
      colors[caravan.owner],
    );
    const gems = Array.from({ length: FLIPSIDE.caravan.load }, (_, i) => {
      const g = new Mesh(gem, gemMaterial);
      g.position.set(0, 2.6 + i * 0.8, 0);
      view.group.add(g);
      return g;
    });
    return { caravan, view, gems };
  });
  const units = new Map<number, View & { guard: Mesh }>();
  const wanderers = new Map<number, View & { arrow: Mesh }>();
  const mineGems = match.board.tiles
    .filter((t) => t.place === "gem_mine")
    .map((tile) => ({
      tile,
      gems: Array.from({ length: FLIPSIDE.gem.keep }, (_, i) => {
        const g = new Mesh(gem, gemMaterial);
        g.position.set(tile.at.x + (i - 0.5) * 1.1, 3.4, tile.at.y - 1.2);
        root.add(g);
        return g;
      }),
    }));
  const arrowMaterial = flat("#ffd66b");
  const arrow = new OctahedronGeometry(0.26).scale(1, 1.3, 1);
  let clock = 0;

  return {
    update(dt: number) {
      clock += dt;
      const k = match.fraction;
      for (const { king, view, ring, boat } of kings) {
        place(view, between(king, k), dt, king.boat ? -0.15 : 0, king.heading);
        hop(view);
        ring.visible = !king.boat;
        boat.visible = king.boat;
        boat.rotation.y = view.body.rotation.y;
        // Shakes in the mouth of a tunnel.
        view.body.position.x = king.tunnel > 0 ? Math.sin(clock * 40) * 0.05 : 0;
      }
      for (const { caravan, view, gems } of wagons) {
        view.group.visible = caravan.back === 0;
        view.body.geometry = model("caravan_wagon", colors[caravan.side]);
        view.line.material = lineMaterial(colors[caravan.side], "piece");
        place(view, between(caravan, k), dt, 0, caravan.heading);
        gems.forEach((g, i) => {
          g.visible = i < caravan.gems;
          g.rotation.y = clock * 1.5;
        });
      }
      const alive = new Set<number>();
      for (const unit of match.units) {
        alive.add(unit.id);
        let view = units.get(unit.id);
        if (!view) {
          const made = make(
            model(PIECE[unit.kind], colors[unit.owner]),
            SCALE.unit,
            colors[unit.owner],
          );
          const guard = new Mesh(disc, cream);
          guard.position.y = 0.04;
          made.group.add(guard);
          view = { ...made, guard };
          units.set(unit.id, view);
        }
        view.guard.visible = unit.order.type === "guard";
        place(view, between(unit, k), dt);
        hop(view);
        // A short lunge with each blow.
        const since = FLIPSIDE.unit.every - unit.wait;
        const lunge = unit.wait > 0 && since < 0.25 ? Math.sin((since / 0.25) * Math.PI) * 0.45 : 0;
        view.body.position.x = Math.cos(view.heading) * lunge;
        view.body.position.z = Math.sin(view.heading) * lunge;
      }
      for (const [id, view] of units) {
        if (!alive.has(id)) {
          root.remove(view.group);
          units.delete(id);
        }
      }
      const about = new Set(match.wanderers.map((w) => w.id));
      for (const w of match.wanderers) {
        let view = wanderers.get(w.id);
        if (!view) {
          const made = make(model(PIECE[w.kind], NOBODY), SCALE.unit, FREE);
          const sign = new Mesh(arrow, arrowMaterial);
          made.group.add(sign);
          view = { ...made, arrow: sign };
          wanderers.set(w.id, view);
        }
        view.group.visible = match.board.at(w.pos)?.faceUp ?? false;
        view.arrow.position.y = 2.4 + Math.sin(clock * 4) * 0.12;
        place(view, between(w, k), dt);
        hop(view);
      }
      for (const [id, view] of wanderers) {
        if (!about.has(id)) {
          root.remove(view.group);
          wanderers.delete(id);
        }
      }
      for (const { tile, gems } of mineGems) {
        gems.forEach((g, i) => {
          g.visible = tile.faceUp && i < tile.gems;
          g.rotation.y = clock * 1.5;
          g.position.y = 3.4 + Math.sin(clock * 2 + i) * 0.12;
        });
      }
    },
    dispose() {
      scene.remove(root);
      [...geometries.values(), disc, halo, gem, arrow].forEach((g) => g.dispose());
      [material, gemMaterial, cream, arrowMaterial, ...Object.values(discs)].forEach((m) =>
        m.dispose(),
      );
    },
  };
}
