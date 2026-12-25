// The road of the yard and what carries it: paving and packed earth edged with lolly sticks, the
// board ramp, the bridge and the slide on stacks of toy blocks, the sandbox dune, the kicker, the
// shortcut board over the paddling pool, and the picket fences.
import { Color, DoubleSide, MeshBasicMaterial, Vector3 } from "three";
import type { BufferGeometry, InstancedMesh, Matrix4, MeshStandardMaterial } from "three";
import { PALETTE } from "@couch/theme";
import type { Conditions } from "../home/conditions.ts";
import { mergeModel } from "../home/model.ts";
import { toyMaterial } from "../look.ts";
import type { Lane, P3, WorldMesh } from "./mesh.ts";
import { OVER_GROUND, Tris, copies, side, stand } from "./mesh.ts";
import { MODELS } from "./models.ts";
import { RAMP, rampHeight } from "./pose.ts";
import type { Air, Chunks } from "./shader.ts";
import { RIM, shade } from "./shader.ts";
import { boardHeight, roadHeight, roadSlope } from "./terrain.ts";
import {
  BRIDGES,
  CUT_LENGTH,
  FENCE,
  KICKERS,
  SHORTCUT,
  TRACK,
  TRACK_LENGTH,
  alongDelta,
  cutLocate,
  cutPointAt,
  offset,
  pointAt,
} from "./track.ts";

const HALF = TRACK.width / 2;
const STICK = 0.8; // m, how wide the lolly sticks along the edge are
const DECK = FENCE.offset + 0.4; // m either side of the middle that a raised road carries
const THICK = 0.8; // m, of the raised road's deck
const STEP = 2; // m of road per piece
/** The stretches of the lap by what they are made of. */
const SANDBOX = [560, 705] as const;
const PLANKS = [1205, 1580] as const;
const SLIDE = [1580, 1705] as const;
const PATIO = { from: -90, to: 120 };
/** m of lap either side of the middle of the bridge that stands on flower pots. */
const POTS = 50;

const within = (a: number, [from, to]: readonly [number, number]) => a >= from && a < to;

const EARTH = new Color("#cdab78");
const PAVING = new Color("#d0bb99");
const BANK = new Color("#c4a263");
const PLANK = new Color("#c99560");
const SLIDE_PLASTIC = new Color("#a98bc4");
const STICKS = [new Color("#a9713f"), new Color("#f0d9ae")];
const SIDE_WOOD = new Color("#8a5c34");
const RULER = new Color("#efd062");
const MARK = new Color("#4a3426");
const ARROW = new Color(PALETTE.brick);
const BLOCKS = ["#b96b55", "#6e95a3", "#d6c098", "#80a066"].map((c) => new Color(c));
const CHECK = [new Color(PALETTE.cream), new Color(PALETTE.wood)];

function surfaceColor(a: number): Color {
  if (within(a, PLANKS)) {
    return PLANK;
  }
  if (within(a, SLIDE)) {
    return SLIDE_PLASTIC;
  }
  const patio = alongDelta(0, a) > PATIO.from && alongDelta(0, a) < PATIO.to;
  return patio || within(a, SANDBOX) ? PAVING : EARTH;
}

/** Road: vLane is (m right of the centre line, m along the lap). */
function roadChunks({ weather }: Conditions): Chunks {
  const wet = weather === "rain";
  const snow = weather === "snow";
  return {
    vertexHead: "attribute vec2 lane;\nvarying vec2 vLane;",
    vertex: "vLane = lane;",
    head: "varying vec2 vLane;\nfloat puddle = 0.0;",
    color: /* glsl */ `
      float lat = abs(vLane.x);
      // The pieces the toy track is clipped together from, in two soft tones.
      diffuseColor.rgb *= 1.0 + 0.06 * smoothstep(-0.15, 0.15, sin(vLane.y * 0.3927));
      float dash = step(abs(fract(vLane.y / 9.0) - 0.5), 0.2);
      float paint = max(1.0 - step(0.18, abs(lat - 6.45)), (1.0 - step(0.14, lat)) * dash);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.82), paint);
      ${wet ? "puddle = smoothstep(0.55, 0.59, sNoise(vLane * vec2(0.4, 0.09) + 9.0));\n      diffuseColor.rgb = mix(diffuseColor.rgb * 0.85, skyColor * 0.6, 0.25 * puddle);" : ""}
      ${snow ? "float drift = smoothstep(0.45, 0.6, (lat - 3.2) / 6.0 + 0.5 * (sNoise(vLane * 0.25) - 0.5));\n      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.96), 0.8 * drift);" : ""}
    `,
    roughness: "roughnessFactor = mix(roughnessFactor, 0.45, puddle);",
  };
}

export interface Road {
  meshes: Array<WorldMesh>;
  instanced: Array<InstancedMesh>;
}

/** The pieces of the lap, each `STEP` m or a little less. */
const PIECES: ReadonlyArray<readonly [number, number]> = (() => {
  const n = Math.ceil(TRACK_LENGTH / STEP);
  return Array.from(
    { length: n },
    (_, i) => [(i / n) * TRACK_LENGTH, ((i + 1) / n) * TRACK_LENGTH] as const,
  );
})();

/** A quad of road between lateral offsets `l0` and `l1`, wound to face up, `y` m over it. */
function strip(t: Tris, a0: number, a1: number, l0: number, l1: number, y: number, col: Color) {
  const lanes: [Lane, Lane, Lane, Lane] = [
    [l0, a0],
    [l1, a0],
    [l1, a1],
    [l0, a1],
  ];
  t.quad(side(a0, l0, y), side(a0, l1, y), side(a1, l1, y), side(a1, l0, y), col, lanes);
}

/** A raised road's deck: its verges, sides and underside. */
function deck(t: Tris, a0: number, a1: number, col: Color): void {
  for (const s of [-1, 1]) {
    strip(t, a0, a1, s * (HALF + STICK), s * DECK, 0, col);
    const corners = [
      side(a0, s * DECK, 0),
      side(a1, s * DECK, 0),
      side(a1, s * DECK, -THICK),
      side(a0, s * DECK, -THICK),
    ] as const;
    t.quad(...corners, SIDE_WOOD);
  }
  strip(t, a0, a1, DECK, -DECK, -THICK, SIDE_WOOD);
}

/** The sandbox the road climbs into: sand banked up to it from the lawn. */
function dune(t: Tris, a0: number, a1: number): void {
  for (const s of [-1, 1]) {
    strip(t, a0, a1, s * (HALF + STICK), s * DECK, 0, BANK);
    const foot = (a: number): P3 => {
      const { pos } = offset(a, s * (DECK + 2 + roadHeight(a) * 1.6));
      return [pos.x, 0.02, pos.y];
    };
    t.quad(side(a0, s * DECK, 0), side(a1, s * DECK, 0), foot(a1), foot(a0), BANK);
  }
}

/** Is `p`, off the road at `along`, clear of every other stretch of road and of the board? */
export function clearOfOthers(p: { x: number; y: number }, along: number, room: number): boolean {
  for (let a = 0; a < TRACK_LENGTH; a += 6) {
    if (Math.abs(alongDelta(along, a)) > 50) {
      const { pos } = pointAt(a);
      if (Math.hypot(pos.x - p.x, pos.y - p.y) < room) {
        return false;
      }
    }
  }
  return true;
}

/** Stacks under the raised road: flower pots by the crossing, toy blocks elsewhere. */
function blocks(t: Tris): Array<Matrix4> {
  const pots: Array<Matrix4> = [];
  let next = 0;
  for (let a = 0; a < TRACK_LENGTH; a += 13) {
    const top = roadHeight(a) - THICK;
    if (top < 0.8 || within(a, SANDBOX)) {
      continue;
    }
    for (const s of [-1, 1]) {
      const { pos, heading } = offset(a, s * (DECK - 1.4));
      if (!clearOfOthers(pos, a, DECK + 2.5)) {
        continue;
      }
      if (BRIDGES.some(({ over }) => Math.abs(alongDelta(a, over)) < POTS)) {
        // Squeezed a little, so that the stack ends right under the deck.
        const n = Math.ceil(top / 2.4);
        for (let i = 0; i < n; i++) {
          const pot = stand(pos.x, (i * top) / n, pos.y, heading + (i * Math.PI) / 4);
          pots.push(pot.scale(new Vector3(1, top / n / 2.4, 1)));
        }
        continue;
      }
      for (let y = 0; y < top - 0.1; y += 2.4) {
        const turn = heading + ((next % 3) - 1) * 0.12;
        t.box(pos.x, pos.y, 2.4, 2.4, y, Math.min(top, y + 2.4), BLOCKS[next++ % 4], turn);
      }
    }
  }
  return pots;
}

/** Arrows pointing on, on whatever is at height `y(a, l)`. */
function chevron(t: Tris, at: (ahead: number, right: number) => P3, col: Color): void {
  const w = 2.2;
  t.quad(at(0, -w), at(1.6, 0), at(2.8, 0), at(1.2, -w), col);
  t.quad(at(1.6, 0), at(0, w), at(1.2, w), at(2.8, 0), col);
}

/** A point on top of the kicker at `a`, `l` m right of the middle, `y` m over it. */
const onKicker = (a: number, l: number, y = 0): P3 => side(a, l, rampHeight(a, null) + 0.08 + y);

/** The wooden wedge that throws karts out of the sandbox. */
function kickers(t: Tris): void {
  for (const lip of KICKERS) {
    for (let a = lip - RAMP.length + 1; a < lip; a++) {
      const col = Math.floor(a) % 2 === 0 ? PLANK : STICKS[1];
      const next = a + 1;
      t.quad(
        onKicker(a, -HALF),
        onKicker(a, HALF),
        onKicker(next, HALF),
        onKicker(next, -HALF),
        col,
      );
      for (const l of [-HALF, HALF]) {
        t.quad(side(a, l, 0), side(next, l, 0), onKicker(next, l), onKicker(a, l), SIDE_WOOD);
      }
    }
    const face = [side(lip, -HALF, 0), side(lip, HALF, 0)] as const;
    t.quad(...face, onKicker(lip, HALF), onKicker(lip, -HALF), SIDE_WOOD);
    chevron(t, (ahead, right) => onKicker(lip - 7 + ahead, right, 0.05), ARROW);
  }
}

/** A point on the board: `d` m along it, `right` m off its middle and `y` m over it. */
function onBoard(d: number, right: number, y: number): P3 {
  const { pos, heading } = cutPointAt(d);
  return [
    pos.x - Math.sin(heading) * right,
    boardHeight(d) + rampHeight(0, d) + y,
    pos.y + Math.cos(heading) * right,
  ];
}

/** The shortcut: a big yellow ruler on posts, with its jump over the pool. */
function board(t: Tris): void {
  const { half, jump } = SHORTCUT;
  const end = jump.lip + jump.gap;
  const holds = (d: number) => d < jump.lip || d >= end;
  for (let d = 0; d < CUT_LENGTH - 0.01; d++) {
    const next = Math.min(CUT_LENGTH, d + 1);
    if (!holds(d)) {
      continue;
    }
    // The lip's own end, so the ramp reaches its full height.
    const to = d < jump.lip && next >= jump.lip ? jump.lip - 0.01 : next;
    t.quad(
      onBoard(d, -half, 0.07),
      onBoard(d, half, 0.07),
      onBoard(to, half, 0.07),
      onBoard(to, -half, 0.07),
      RULER,
    );
    for (const s of [-1, 1]) {
      t.quad(
        onBoard(d, s * half, 0.07),
        onBoard(to, s * half, 0.07),
        onBoard(to, s * half, -0.45),
        onBoard(d, s * half, -0.45),
        SIDE_WOOD,
      );
      // A ruler's marks, longer every fifth.
      if (d % 2 === 0) {
        const in_ = s * (half - (d % 10 === 0 ? 1.4 : 0.7));
        t.quad(
          onBoard(d, s * half, 0.09),
          onBoard(d, in_, 0.09),
          onBoard(d + 0.25, in_, 0.09),
          onBoard(d + 0.25, s * half, 0.09),
          MARK,
        );
      }
    }
  }
  for (const d of [jump.lip - 0.02, end]) {
    t.quad(
      onBoard(d, -half, 0.07),
      onBoard(d, half, 0.07),
      onBoard(d, half, -0.9),
      onBoard(d, -half, -0.9),
      ARROW,
    );
  }
  for (const [from, to] of [
    [jump.lip - 1.6, jump.lip - 0.01],
    [end, end + 1.6],
  ]) {
    t.quad(
      onBoard(from, -half, 0.14),
      onBoard(from, half, 0.14),
      onBoard(to, half, 0.14),
      onBoard(to, -half, 0.14),
      ARROW,
    );
  }
  // Red and white along both sides, up to the gap and on from it.
  for (const from of [jump.lip - 14, end]) {
    for (let i = 0; i < 7; i++) {
      const d = from + i * 2;
      const next = Math.min(d + 2, from < jump.lip ? jump.lip - 0.01 : d + 2);
      for (const s of [-1, 1]) {
        t.quad(
          onBoard(d, s * half, 0.16),
          onBoard(d, s * (half - 1), 0.16),
          onBoard(next, s * (half - 1), 0.16),
          onBoard(next, s * half, 0.16),
          i % 2 === 0 ? ARROW : STICKS[1],
        );
      }
    }
  }
  for (const d of [20, jump.lip - 9]) {
    chevron(t, (ahead, right) => onBoard(d + ahead, right, 0.12), ARROW);
  }
  for (let d = 10; d < CUT_LENGTH - 8; d += 11) {
    const top = boardHeight(d) - 0.4;
    if (top < 0.5 || !holds(d)) {
      continue;
    }
    const { pos, heading } = cutPointAt(d);
    t.box(pos.x, pos.y, 1, half * 1.6, -0.2, top, SIDE_WOOD, heading);
  }
}

/** The chequered line the race starts and ends on. */
function startLine(t: Tris): void {
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 2; j++) {
      const l = -HALF + i;
      strip(t, j - 1, j, l, l + 1, 0.07, CHECK[(i + j) % 2]);
    }
  }
}

/** Where the picket fences stand: along both sides, but not across the mouths of the board. */
function fences(): Array<Matrix4> {
  const out: Array<Matrix4> = [];
  const n = Math.round(TRACK_LENGTH / 2.1);
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TRACK_LENGTH;
      const { pos, heading } = offset(a, s * FENCE.offset);
      const cut = cutLocate(pos);
      const near = cutPointAt(cut.along).pos;
      if (Math.hypot(pos.x - near.x, pos.y - near.y) < SHORTCUT.half + 1.6) {
        continue;
      }
      out.push(stand(pos.x, roadHeight(a), pos.y, heading, 1, Math.atan(roadSlope(a))));
    }
  }
  return out;
}

export function buildRoad(conditions: Conditions, air: Air): Road {
  const solid = (material: MeshStandardMaterial, key: string) =>
    shade(material, air, key, { light: RIM });
  const tarmac = shade(
    toyMaterial({
      vertexColors: true,
      roughness: conditions.weather === "rain" ? 0.72 : 0.8,
      ...OVER_GROUND,
    }),
    air,
    `road-${conditions.weather}`,
    roadChunks(conditions),
  );
  const painted = solid(toyMaterial({ vertexColors: true, side: DoubleSide }), "wood");

  const road = new Tris();
  const edges = new Tris();
  const frame = new Tris();
  for (const [a0, a1] of PIECES) {
    const middle = (a0 + a1) / 2;
    const col = surfaceColor(middle);
    strip(road, a0, a1, -HALF, HALF, 0.05, col);
    const stick = STICKS[Math.floor(a0 / STEP) % 2];
    for (const s of [-1, 1]) {
      strip(edges, a0, a1, s * HALF, s * (HALF + STICK), 0.06, stick);
    }
    if (within(middle, SANDBOX)) {
      if (roadHeight(middle) > 0.05) {
        dune(frame, a0, a1);
      }
    } else if (roadHeight(middle) > 0.05) {
      deck(frame, a0, a1, col);
    }
  }
  const pots = blocks(frame);
  kickers(frame);
  board(frame);
  const lines = new Tris();
  startLine(lines);

  const picket: BufferGeometry = mergeModel(MODELS.get("picket_fence")).rotateY(Math.PI / 2);
  return {
    meshes: [
      road.mesh(tarmac),
      edges.mesh(solid(toyMaterial({ vertexColors: true, ...OVER_GROUND }), "sticks")),
      frame.mesh(painted, true),
      lines.mesh(new MeshBasicMaterial({ vertexColors: true, ...OVER_GROUND })),
    ],
    instanced: [
      ...copies(picket, solid(toyMaterial({ vertexColors: true }), "fence"), fences()),
      ...copies(
        mergeModel(MODELS.get("clay_pot")),
        solid(toyMaterial({ vertexColors: true }), "pot"),
        pots,
      ),
    ],
  };
}
