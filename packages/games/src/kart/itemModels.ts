import { BufferGeometry, Color, ConeGeometry, Float32BufferAttribute, SphereGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MODELS } from "./models.ts";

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

/** A peel lying on the road, from the model `models/banana/`. Vertex coloured. */
export function bananaGeometry(): BufferGeometry {
  const parts = [...MODELS.get("banana").values()].map(({ geometry, color }) => {
    const g = geometry.clone().rotateY(Math.PI / 2);
    const rgb = new Color(color).toArray();
    const count = g.getAttribute("position").count;
    return g.setAttribute(
      "color",
      new Float32BufferAttribute(Array.from({ length: count }, () => rgb).flat(), 3),
    );
  });
  return merge(parts);
}

/** A tied water balloon sitting on the road: pale teal with a knot. Vertex coloured. */
export function balloonGeometry(): BufferGeometry {
  return merge([
    paint(new SphereGeometry(0.62, 24, 18).scale(1, 0.92, 1).translate(0, 0.56, 0), "#6fc4c0"),
    paint(new ConeGeometry(0.14, 0.24, 12).rotateX(Math.PI).translate(0, 1.22, 0), "#4f9e9b"),
    paint(new SphereGeometry(0.09, 10, 8).translate(0, 1.36, 0), "#4f9e9b"),
  ]);
}

/** A folded paper plane flying along +x. Vertex coloured; draw both sides. */
export function planeGeometry(): BufferGeometry {
  const nose = [1.3, 0, 0];
  const keel = [-0.9, -0.35, 0];
  const spine = [-0.9, 0.05, 0];
  const folds: Array<[Array<Array<number>>, string]> = [
    [[nose, spine, [-1, 0.22, 0.95]], "#fdfaf2"],
    [[nose, [-1, 0.22, -0.95], spine], "#fdfaf2"],
    [[nose, keel, spine], "#d9d2c0"],
  ];
  return merge(
    folds.map(([corners, color]) => {
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(corners.flat(), 3));
      g.setAttribute("uv", new Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
      g.computeVertexNormals();
      return paint(g, color);
    }),
  );
}
