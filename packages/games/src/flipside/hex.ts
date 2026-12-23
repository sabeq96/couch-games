/** A place on the map, m: x right, y down the TV. */
export interface Vec2 {
  x: number;
  y: number;
}

/** A hex by its row `r` and its place `q` along a slanted column. Corners point up and down. */
export interface Hex {
  q: number;
  r: number;
}

/** m from the middle of a hex to a corner, and to the middle of a side. */
export const CORNER = 3.2;
export const SIDE = (CORNER * Math.sqrt(3)) / 2;

/** The six ways to a neighbour, clockwise from the right. */
export const WAYS: ReadonlyArray<Hex> = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

/** How far right of the middle column a hex is, in hexes. */
export const column = ({ q, r }: Hex): number => q + r / 2;

export const centre = (h: Hex): Vec2 => ({ x: 2 * SIDE * column(h), y: 1.5 * CORNER * h.r });

/** The unit vector of each of `WAYS` on the map. */
export const HEADINGS: ReadonlyArray<Vec2> = WAYS.map((way) => {
  const { x, y } = centre(way);
  return { x: x / (2 * SIDE), y: y / (2 * SIDE) };
});

export const distance = (a: Hex, b: Hex): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

export const apart = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

/** The hex that `p` is in. */
export function hexAt(p: Vec2): Hex {
  const r = p.y / (1.5 * CORNER);
  const q = p.x / (2 * SIDE) - r / 2;
  let [rq, rr] = [Math.round(q), Math.round(r)];
  const rs = Math.round(-q - r);
  const [dq, dr, ds] = [Math.abs(rq - q), Math.abs(rr - r), Math.abs(rs + q + r)];
  if (dq > dr && dq > ds) {
    rq = -rr - rs;
  } else if (dr > ds) {
    rr = -rq - rs;
  }
  return { q: rq + 0, r: rr + 0 };
}
