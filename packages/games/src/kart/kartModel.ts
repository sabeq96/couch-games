import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from "three";
import type { BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Kart model from primitives, in kart space: forward +x, up +y, right +z, wheels on y = 0.
 * Static parts are merged into one geometry per material; wheels stay separate so they can spin.
 */
export interface KartModel {
  /** Body panels, driver suit and helmet: drawn in the player colour. */
  paint: BufferGeometry;
  /** Dark trim, seat, chrome, gloves and visor: vertex coloured. */
  trim: BufferGeometry;
  /** Headlights. */
  lamps: BufferGeometry;
  /** Red lights at the back. */
  tails: BufferGeometry;
  /** Tyre and hub cap, axle along z, centred: vertex coloured. */
  frontWheel: BufferGeometry;
  rearWheel: BufferGeometry;
  /** Wheel centres, front pair first. */
  wheels: Array<{ x: number; y: number; z: number; front: boolean }>;
}

const FRONT = { x: 0.8, r: 0.3, width: 0.28, z: 0.72 };
const REAR = { x: -0.78, r: 0.36, width: 0.38, z: 0.76 };

const COLORS = {
  trim: "#26272c",
  floor: "#17181b",
  seat: "#3a3b42",
  chrome: "#c9cbd1",
  glove: "#f1f1f1",
  visor: "#11161f",
  tyre: "#1b1b1f",
  tread: "#26262b",
  hub: "#d3d5da",
  nut: "#555860",
  stripe: "#f6f4ee",
};

/** Paints every vertex of `g` with `color` and returns it. */
function tint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color);
  const n = g.getAttribute("position").count;
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    rgb.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  return g;
}

/** Box with its +x end scaled by `sy`, `sz` (a tapered nose) and moved to (x, y, z). */
function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  sy = 1,
  sz = 1,
): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    if (pos.getX(i) > 0) {
      // Taper toward the front, keeping the bottom flat.
      pos.setY(i, -h / 2 + (pos.getY(i) + h / 2) * sy);
      pos.setZ(i, pos.getZ(i) * sz);
    }
  }
  g.computeVertexNormals();
  g.translate(x, y, z);
  return g;
}

/** Body panel: like `box`, with soft edges that catch the light. */
function panel(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  sy = 1,
  sz = 1,
): BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.36);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const front = Math.min(1, Math.max(0, pos.getX(i) / w + 0.5));
    pos.setY(i, -h / 2 + (pos.getY(i) + h / 2) * (1 + (sy - 1) * front));
    pos.setZ(i, pos.getZ(i) * (1 + (sz - 1) * front));
  }
  g.translate(x, y, z);
  return g;
}

/** Cylinder of radius `r` and length `l` along the x axis, centred at (x, y, z). */
function rodX(r: number, l: number, x: number, y: number, z: number, sides = 8): BufferGeometry {
  return new CylinderGeometry(r, r, l, sides).rotateZ(Math.PI / 2).translate(x, y, z);
}

/** Cylinder from point a to point b. */
function rod(r: number, a: [number, number, number], b: [number, number, number]): BufferGeometry {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  const g = new CylinderGeometry(r, r, len, 6);
  // Tilt the y-aligned cylinder onto the segment: first about z, then about y.
  g.rotateZ(-Math.atan2(Math.hypot(dx, dz), dy));
  g.rotateY(-Math.atan2(dz, dx));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

function merge(parts: Array<BufferGeometry>): BufferGeometry {
  // mergeGeometries needs all parts indexed or none.
  const out = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  for (const p of parts) {
    p.dispose();
  }
  return out;
}

function wheel(r: number, width: number): BufferGeometry {
  // Rounded shoulders, with tread blocks standing out around it.
  const tyre = tint(
    new LatheGeometry(
      [
        [0.5, -0.46],
        [0.88, -0.5],
        [0.97, -0.38],
        [0.97, 0.38],
        [0.88, 0.5],
        [0.5, 0.46],
      ].map(([out, side]) => new Vector2(out * r, side * width)),
      20,
    ).rotateX(Math.PI / 2),
    COLORS.tyre,
  );
  const treads = Array.from({ length: 14 }, (_, k) => {
    const block = new BoxGeometry(r * 0.17, r * 0.07, width * 0.74).translate(0, r * 0.97, 0);
    return tint(block.rotateZ((k * Math.PI) / 7), COLORS.tread);
  });
  const rim = tint(
    new CylinderGeometry(r * 0.6, r * 0.6, width + 0.01, 18).rotateX(Math.PI / 2),
    COLORS.trim,
  );
  // Five spokes sticking out on both sides, so the spin reads.
  const spokes = Array.from({ length: 5 }, (_, k) => {
    const spoke = new BoxGeometry(r * 0.17, r * 0.56, width + 0.05).translate(0, r * 0.3, 0);
    return tint(spoke.rotateZ((k * 2 * Math.PI) / 5), COLORS.hub);
  });
  const nut = tint(
    new CylinderGeometry(r * 0.17, r * 0.17, width + 0.09, 10).rotateX(Math.PI / 2),
    COLORS.nut,
  );
  return merge([tyre, ...treads, rim, ...spokes, nut]);
}

export function buildKartModel(): KartModel {
  const helmet = { x: -0.32, y: 1.2, r: 0.24 };
  const wheelAt = { x: 0.12, y: 0.82 };

  const paint = merge([
    panel(1.55, 0.26, 0.92, -0.2, 0.35, 0), // tub
    panel(1.0, 0.32, 0.86, 0.92, 0.36, 0, 0.55, 0.5), // tapered nose
    panel(0.95, 0.27, 0.3, 0, 0.37, 0.58, 0.8, 0.8), // side pods
    panel(0.95, 0.27, 0.3, 0, 0.37, -0.58, 0.8, 0.8),
    panel(0.5, 0.36, 0.78, -0.95, 0.52, 0, 0.8), // engine cover
    panel(0.34, 0.07, 1.56, -1.24, 1.02, 0), // spoiler wing
    panel(0.55, 0.22, 0.34, 0.5, 0.46, 0, 0.5, 0.7), // dash cowl
    panel(0.26, 0.06, 1.3, 1.36, 0.24, 0), // front wing
    ...[FRONT, REAR].flatMap((w) =>
      // Mudguards over all four wheels.
      [w.z, -w.z].map((z) => panel(w.r * 1.5, 0.07, w.width + 0.06, w.x, w.r * 2 + 0.07, z)),
    ),
    new CylinderGeometry(0.2, 0.17, 0.48, 16).translate(-0.34, 0.78, 0), // torso
    rod(0.06, [-0.3, 0.92, 0.18], [wheelAt.x - 0.02, wheelAt.y, 0.15]), // arms
    rod(0.06, [-0.3, 0.92, -0.18], [wheelAt.x - 0.02, wheelAt.y, -0.15]),
    new SphereGeometry(helmet.r, 24, 18).translate(helmet.x, helmet.y, 0),
  ]);

  const visor = new SphereGeometry(helmet.r + 0.012, 14, 6, Math.PI - 0.95, 1.9, 1.15, 0.5);
  visor.translate(helmet.x, helmet.y, 0);
  const steering = new TorusGeometry(0.15, 0.028, 6, 16).rotateY(Math.PI / 2).rotateZ(0.55);
  steering.translate(wheelAt.x, wheelAt.y, 0);
  const trim = merge([
    tint(
      panel(0.86, 0.05, 0.13, 0.86, 0.497, 0, 0.6, 0.6).rotateZ(-0.1).translate(-0.05, 0.1, 0),
      COLORS.stripe,
    ), // nose stripe
    tint(panel(0.36, 0.03, 0.2, -1.24, 1.06, 0), COLORS.stripe), // stripe over the wing
    tint(
      new TorusGeometry(helmet.r + 0.004, 0.022, 6, 28).translate(helmet.x, helmet.y, 0),
      COLORS.stripe,
    ), // stripe over the helmet
    tint(
      new TorusGeometry(0.27, 0.035, 8, 16, Math.PI).rotateY(Math.PI / 2).translate(-0.68, 0.92, 0),
      COLORS.chrome,
    ), // roll hoop
    tint(box(2.6, 0.06, 1.1, -0.1, 0.2, 0), COLORS.floor), // floor pan
    tint(box(0.14, 0.1, 1.05, 1.42, 0.2, 0), COLORS.trim), // front bumper
    tint(box(0.12, 0.12, 1.2, -1.24, 0.28, 0), COLORS.trim), // rear bumper
    tint(box(0.12, 0.5, 0.6, -0.6, 0.72, 0), COLORS.seat), // seat back
    tint(box(0.4, 0.08, 0.56, -0.4, 0.48, 0), COLORS.seat), // seat base
    tint(box(0.24, 0.32, 0.04, -1.22, 0.92, 0.74), COLORS.trim), // spoiler end plates
    tint(box(0.24, 0.32, 0.04, -1.22, 0.92, -0.74), COLORS.trim),
    tint(rod(0.035, [-1.0, 0.6, 0.32], [-1.2, 0.98, 0.32]), COLORS.trim), // spoiler struts
    tint(rod(0.035, [-1.0, 0.6, -0.32], [-1.2, 0.98, -0.32]), COLORS.trim),
    tint(rodX(0.07, 0.45, -1.3, 0.48, 0.2), COLORS.chrome), // twin exhausts
    tint(rodX(0.07, 0.45, -1.3, 0.48, -0.2), COLORS.chrome),
    tint(rodX(0.045, 0.47, -1.3, 0.48, 0.2), COLORS.floor), // pipe bores
    tint(rodX(0.045, 0.47, -1.3, 0.48, -0.2), COLORS.floor),
    tint(rod(0.025, [0.45, 0.5, 0], [wheelAt.x, wheelAt.y, 0]), COLORS.trim), // column
    tint(steering, COLORS.trim),
    tint(
      new SphereGeometry(0.065, 8, 6).translate(wheelAt.x, wheelAt.y + 0.02, 0.15),
      COLORS.glove,
    ),
    tint(
      new SphereGeometry(0.065, 8, 6).translate(wheelAt.x, wheelAt.y + 0.02, -0.15),
      COLORS.glove,
    ),
    tint(visor, COLORS.visor),
    tint(box(0.06, 0.05, 0.32, helmet.x - 0.02, helmet.y + 0.2, 0), COLORS.trim), // helmet fin
  ]);

  const lamps = merge(
    [0.15, -0.15].map((z) =>
      new CircleGeometry(0.075, 14).rotateY(Math.PI / 2).translate(1.43, 0.34, z),
    ),
  );

  const tails = merge(
    [0.3, -0.3].map((z) => new BoxGeometry(0.05, 0.1, 0.24).translate(-1.215, 0.56, z)),
  );

  return {
    paint,
    trim,
    lamps,
    tails,
    frontWheel: wheel(FRONT.r, FRONT.width),
    rearWheel: wheel(REAR.r, REAR.width),
    wheels: [
      { x: FRONT.x, y: FRONT.r, z: FRONT.z, front: true },
      { x: FRONT.x, y: FRONT.r, z: -FRONT.z, front: true },
      { x: REAR.x, y: REAR.r, z: REAR.z, front: false },
      { x: REAR.x, y: REAR.r, z: -REAR.z, front: false },
    ],
  };
}
