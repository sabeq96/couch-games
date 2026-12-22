import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Paints `g` with `colorAt` its share of the way along its first UV axis, or one colour. */
function paint(g: BufferGeometry, colorAt: string | ((u: number) => string)): BufferGeometry {
  const uv = g.getAttribute("uv");
  const c = new Color();
  const rgb = Array.from({ length: uv.count }, (_, i) =>
    c.set(typeof colorAt === "string" ? colorAt : colorAt(uv.getX(i))).toArray(),
  );
  g.setAttribute("color", new Float32BufferAttribute(rgb.flat(), 3));
  return g;
}

function merge(parts: Array<BufferGeometry>): BufferGeometry {
  const out = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return out;
}

/** One strip of banana peel, curving down and out along `turn`. */
const peel = (turn: number) => {
  const curve = new CatmullRomCurve3([
    new Vector3(0, 0.72, 0),
    new Vector3(0.12, 0.6, 0),
    new Vector3(0.34, 0.36, 0),
    new Vector3(0.62, 0.12, 0),
    new Vector3(0.9, 0.1, 0),
  ]);
  const [steps, sides] = [14, 8];
  const g = new TubeGeometry(curve, steps, 0.16, sides);
  const pos = g.getAttribute("position");
  const p = new Vector3();
  for (let i = 0; i <= steps; i++) {
    // Thin at the stem and the tip.
    const u = i / steps;
    const k = 0.28 + 0.85 * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.92)) ** 0.7;
    const middle = curve.getPointAt(u);
    for (let s = 0; s <= sides; s++) {
      const at = i * (sides + 1) + s;
      p.fromBufferAttribute(pos, at).sub(middle).multiplyScalar(k).add(middle);
      pos.setXYZ(at, p.x, p.y, p.z);
    }
  }
  g.computeVertexNormals();
  return paint(g.rotateY(turn), (u) => (u < 0.1 || u > 0.93 ? "#6b4a1c" : "#ffd92e"));
};

/** A peel lying open: three fat curved strips, dark at both ends. Vertex coloured. */
export function bananaGeometry(): BufferGeometry {
  return merge([0, 1, 2].map((k) => peel((k * 2 * Math.PI) / 3)));
}

/** A round bomb with a brass collar and a bent fuse; stands on y = 0. Vertex coloured. */
export function bombGeometry(): BufferGeometry {
  const fuse = new CatmullRomCurve3([
    new Vector3(0, 0.98, 0),
    new Vector3(0.02, 1.12, 0),
    new Vector3(0.14, 1.22, 0),
  ]);
  return merge([
    paint(new SphereGeometry(0.48, 24, 18).translate(0, 0.48, 0), "#20222c"),
    paint(new CylinderGeometry(0.15, 0.17, 0.14, 14).translate(0, 0.96, 0), "#c9973f"),
    paint(new TubeGeometry(fuse, 6, 0.035, 6), "#e8d9b0"),
  ]);
}

/** Tip of the bomb's fuse. */
export const FUSE_TIP = new Vector3(0.16, 1.24, 0);

/** A round body along +x from its [radius, x] outline. */
const lathe = (points: Array<[number, number]>) =>
  new LatheGeometry(
    points.map(([r, x]) => new Vector2(r, x)),
    18,
  ).rotateZ(-Math.PI / 2);

/** A stubby rocket flying along +x: white body, red nose and fins, a steel nozzle. Vertex coloured. */
export function rocketGeometry(): BufferGeometry {
  const body = lathe([
    [0.13, -0.6],
    [0.24, -0.3],
    [0.27, 0.1],
    [0.22, 0.42],
  ]);
  const nose = lathe([
    [0.22, 0.42],
    [0.14, 0.66],
    [0.001, 0.86],
  ]);
  const fins = [0, 1, 2].map((k) =>
    paint(
      new BoxGeometry(0.36, 0.34, 0.05).translate(-0.48, 0.3, 0).rotateX((k * 2 * Math.PI) / 3),
      "#e0352b",
    ),
  );
  return merge([
    paint(body, "#f4f4f6"),
    paint(nose, "#e0352b"),
    paint(
      new CylinderGeometry(0.275, 0.275, 0.09, 18).rotateZ(Math.PI / 2).translate(0.1, 0, 0),
      "#2f6fd0",
    ),
    paint(
      new ConeGeometry(0.2, 0.22, 14, 1, true).rotateZ(-Math.PI / 2).translate(-0.64, 0, 0),
      "#5b606a",
    ),
    ...fins,
  ]);
}
