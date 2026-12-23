#!/usr/bin/env node
/* oxlint-disable no-console, unicorn/consistent-function-scoping -- a command-line script */
// Low-poly asset kit: a model.mjs in, checks + a picture + artifact and game files out. No dependencies.
//   node asset.mjs check  <model.mjs> [outDir]     validate and draw sheet.png
//   node asset.mjs stage  <model.mjs> <outDir>     files of a 3D Builds artifact
//   node asset.mjs export <model.mjs> <assetsDir>  <assetsDir>/<name>/*.stl + colors.json
// Units are mm, z is up, the front faces -y.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const CREASE = 0.7; // rad; flatter edges than this are drawn smooth
const EPS = 1e-6;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a) => Math.hypot(...a);
const norm = (a) => mul(a, 1 / (len(a) || 1));

// ---------------------------------------------------------------- solids (lists of triangles)

const volume = (tris) => tris.reduce((v, [a, b, c]) => v + dot(a, cross(b, c)), 0) / 6;
const flip = (tris) => tris.map(([a, b, c]) => [a, c, b]);
/** Drops empty triangles and winds the solid outward. */
const solid = (tris) => {
  const kept = tris.filter(([a, b, c]) => len(cross(sub(b, a), sub(c, a))) > 1e-4);
  return volume(kept) < 0 ? flip(kept) : kept;
};

function rotate([x, y, z], [rx, ry, rz]) {
  const r = Math.PI / 180;
  [y, z] = [
    y * Math.cos(rx * r) - z * Math.sin(rx * r),
    y * Math.sin(rx * r) + z * Math.cos(rx * r),
  ];
  [x, z] = [
    x * Math.cos(ry * r) + z * Math.sin(ry * r),
    -x * Math.sin(ry * r) + z * Math.cos(ry * r),
  ];
  [x, y] = [
    x * Math.cos(rz * r) - y * Math.sin(rz * r),
    x * Math.sin(rz * r) + y * Math.cos(rz * r),
  ];
  return [x, y, z];
}

/** Options every shape takes: rot [deg] then at [mm]; mirror: true adds the copy across x = 0. */
function place(tris, { at = [0, 0, 0], rot = [0, 0, 0], mirror = false } = {}) {
  const moved = solid(tris.map((t) => t.map((p) => add(rotate(p, rot), at))));
  if (!mirror) {
    return [moved];
  }
  return [moved, solid(moved.map((t) => t.map(([x, y, z]) => [-x, y, z])))];
}

/** Joins rings of equal length into a closed solid. A ring of equal points makes a tip. */
function skin(rings) {
  const tris = [];
  const n = rings[0].length;
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [rings[k][i], rings[k][(i + 1) % n]];
      const [c, d] = [rings[k + 1][i], rings[k + 1][(i + 1) % n]];
      tris.push([a, b, d], [a, d, c]);
    }
  }
  for (const [ring, up] of [
    [rings[0], false],
    [rings.at(-1), true],
  ]) {
    const mid = mul(ring.reduce(add), 1 / n);
    for (let i = 0; i < n; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % n]];
      tris.push(up ? [mid, a, b] : [mid, b, a]);
    }
  }
  return tris;
}

/** Convex hull of points, by adding one point at a time. */
function hullTris(points) {
  // a tiny fixed nudge keeps coplanar points (box faces) from making broken faces
  const ps = points.map((p, i) =>
    p.map((v, k) => v + 1e-4 * Math.sin((i + 1) * (k + 3) * 12.9898)),
  );
  const plane = (a, b, c) => {
    const n = norm(cross(sub(ps[b], ps[a]), sub(ps[c], ps[a])));
    return { v: [a, b, c], n, d: dot(n, ps[a]) };
  };
  const far = (score) => ps.reduce((best, _, i) => (score(i) > score(best) ? i : best), 0);
  const a = far((i) => -ps[i][0]);
  const b = far((i) => len(sub(ps[i], ps[a])));
  const c = far((i) => len(cross(sub(ps[i], ps[a]), sub(ps[b], ps[a]))));
  const base = plane(a, b, c);
  const d = far((i) => Math.abs(dot(base.n, ps[i]) - base.d));
  const centre = mul([a, b, c, d].map((i) => ps[i]).reduce(add), 0.25);
  const outward = (f) => (dot(f.n, centre) > f.d ? plane(f.v[0], f.v[2], f.v[1]) : f);
  let faces = [base, plane(a, b, d), plane(a, c, d), plane(b, c, d)].map(outward);
  ps.forEach((p, i) => {
    const seen = faces.filter((f) => dot(f.n, p) - f.d > EPS);
    if (!seen.length) {
      return;
    }
    const edges = new Set(seen.flatMap((f) => f.v.map((v, k) => `${v},${f.v[(k + 1) % 3]}`)));
    faces = faces.filter((f) => !seen.includes(f));
    for (const e of edges) {
      const [u, v] = e.split(",").map(Number);
      if (!edges.has(`${v},${u}`)) {
        faces.push(plane(u, v, i));
      }
    }
  });
  return faces.map((f) => f.v.map((i) => ps[i]));
}

function ears(poly) {
  const area = poly.reduce((s, [x, y], i) => {
    const [u, v] = poly[(i + 1) % poly.length];
    return s + x * v - u * y;
  }, 0);
  const left = poly.map((_, i) => i);
  if (area < 0) {
    left.reverse();
  }
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const out = [];
  while (left.length > 2) {
    const i = left.findIndex((_, i) => {
      const [a, b, c] = [-1, 0, 1].map((k) => left[(i + k + left.length) % left.length]);
      return (
        turn(poly[a], poly[b], poly[c]) > 0 &&
        !left.some(
          (p) =>
            p !== a &&
            p !== b &&
            p !== c &&
            turn(poly[a], poly[b], poly[p]) >= 0 &&
            turn(poly[b], poly[c], poly[p]) >= 0 &&
            turn(poly[c], poly[a], poly[p]) >= 0,
        )
      );
    });
    if (i < 0) {
      throw new Error("prism: outline crosses itself");
    }
    out.push([-1, 0, 1].map((k) => left[(i + k + left.length) % left.length]));
    left.splice(i, 1);
  }
  return out;
}

const circle = (r, sides, turn = 0) =>
  Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * 2 * Math.PI + turn;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

function icosphere(detail) {
  const g = (1 + Math.sqrt(5)) / 2;
  const v = [
    [-1, g, 0],
    [1, g, 0],
    [-1, -g, 0],
    [1, -g, 0],
    [0, -1, g],
    [0, 1, g],
    [0, -1, -g],
    [0, 1, -g],
    [g, 0, -1],
    [g, 0, 1],
    [-g, 0, -1],
    [-g, 0, 1],
  ].map(norm);
  let f = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ].map((t) => t.map((i) => v[i]));
  for (let k = 0; k < detail; k++) {
    f = f.flatMap(([a, b, c]) => {
      const [ab, bc, ca] = [
        [a, b],
        [b, c],
        [c, a],
      ].map(([p, q]) => norm(add(p, q)));
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ];
    });
  }
  return f;
}

/** Repeatable noise from a point, so shared corners move together. */
const noise = (p, seed) => {
  const s = Math.sin(dot(p, [127.1, 311.7, 74.7]) + seed * 19.19) * 43_758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

export const shapes = {
  /** Box of [w, d, h] centred on `at`; bevel cuts its edges; taper [x, y] scales the top. */
  box([w, d, h], o = {}) {
    const { bevel = 0, taper = [1, 1] } = o;
    const points = [];
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (const z of [-1, 1]) {
          const corner = [(x * w) / 2, (y * d) / 2, (z * h) / 2];
          const cuts = bevel
            ? [0, 1, 2].map((k) => corner.map((v, i) => (i === k ? v : v - Math.sign(v) * bevel)))
            : [corner];
          for (const [px, py, pz] of cuts) {
            const t = pz / h + 0.5;
            points.push([px * (1 + (taper[0] - 1) * t), py * (1 + (taper[1] - 1) * t), pz]);
          }
        }
      }
    }
    return place(hullTris(points), o);
  },
  /** Upright n-gon prism from z=0 (at its base) to h; r2 is the top radius (0 = cone). */
  cyl(r, h, o = {}) {
    const { sides = 8, r2 = r } = o;
    const turn = Math.PI / sides;
    return place(
      skin([
        circle(r, sides, turn).map(([x, y]) => [x, y, 0]),
        circle(r2, sides, turn).map(([x, y]) => [x, y, h]),
      ]),
      o,
    );
  },
  /** Faceted ball; r is a number or [rx, ry, rz]. detail 0 = 20 faces, 1 = 80, 2 = 320. */
  ball(r, o = {}) {
    const { detail = 1, jitter = 0, seed = 1 } = o;
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
    return place(
      icosphere(detail).map((t) =>
        t.map((p) => {
          const s = 1 + jitter * noise(p, seed);
          return [p[0] * rx * s, p[1] * ry * s, p[2] * rz * s];
        }),
      ),
      o,
    );
  },
  /** Convex hull of points: car bodies, noses, wedges, fins. */
  hull: (points, o) => place(hullTris(points), o),
  /** Outline (may be concave) with a thickness, centred on the plane: "xz" (front view), "yz" (side), "xy" (top). */
  prism(outline, thickness, o = {}) {
    const { plane = "xz" } = o;
    const to = ([a, b], c) => (plane === "xz" ? [a, c, b] : plane === "yz" ? [c, a, b] : [a, b, c]);
    const t = thickness / 2;
    const tris = [];
    for (const f of ears(outline)) {
      tris.push(
        f.map((i) => to(outline[i], t)),
        f.map((i) => to(outline[i], -t)).reverse(),
      );
    }
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length];
      tris.push([to(a, -t), to(b, -t), to(b, t)], [to(a, -t), to(b, t), to(a, t)]);
    });
    // ears are counter-clockwise: make caps and walls agree before solid() fixes the sign
    const ccw =
      outline.reduce((s, [x, y], i) => {
        const [u, v] = outline[(i + 1) % outline.length];
        return s + x * v - u * y;
      }, 0) > 0;
    const caps = tris.slice(0, tris.length - outline.length * 2);
    const walls = tris.slice(caps.length);
    return place([...caps, ...(ccw ? walls : flip(walls))], o);
  },
  /** Tube through path points with a radius each: legs, tails, necks, rails, antennae. */
  limb(path, radii, o = {}) {
    const { sides = 6 } = o;
    let side = null;
    const rings = path.map((p, i) => {
      const along = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
      side ??= norm(cross(along, Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
      side = norm(sub(side, mul(along, dot(side, along))));
      const up = cross(along, side);
      const r = Array.isArray(radii) ? radii[i] : radii;
      return circle(r, sides).map(([x, y]) => add(p, add(mul(side, x), mul(up, y))));
    });
    return place(skin(rings), o);
  },
  /** Spins a [radius, z] profile around the z axis; jag alternates the radius of each second point (leaves). */
  lathe(profile, o = {}) {
    const { sides = 8, jag = 0 } = o;
    return place(
      skin(
        profile.map(([r, z]) =>
          circle(1, sides).map(([x, y], i) => {
            const k = r * (1 + (i % 2 ? -jag : jag));
            return [x * k, y * k, z];
          }),
        ),
      ),
      o,
    );
  },
};

// ---------------------------------------------------------------- loading

async function load(file) {
  const mod = await import(pathToFileURL(resolve(file)).href + `?t=${Date.now()}`);
  const { spec, colors, default: build } = mod;
  if (!spec?.name || !spec.size || !colors || !build) {
    throw new Error(
      "model.mjs needs: export const spec {name,title,size}, colors, default build(shapes)",
    );
  }
  const parts = build(shapes);
  for (const name of Object.keys(parts)) {
    if (!colors[name]) {
      throw new Error(`part "${name}" has no colour`);
    }
    if (!/^[a-z][a-z0-9_]*$/.test(name)) {
      throw new Error(`part "${name}": lower case, digits, _ only`);
    }
  }
  const shells = Object.entries(parts).flatMap(([part, list]) =>
    solids(part, list).map((tris) => ({ part, tris })),
  );
  for (const s of shells) {
    const all = s.tris.flat();
    s.min = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])));
    s.max = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])));
  }
  return { spec, colors, parts: Object.keys(parts), shells, file: resolve(file) };
}

// ---------------------------------------------------------------- checks

const isPoint = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);

/** The solids in shape results nested any number of lists deep. */
function solids(part, list) {
  if (!Array.isArray(list)) {
    throw new Error(`part "${part}": holds something that is not a shape result`);
  }
  if (Array.isArray(list[0]) && isPoint(list[0][0])) {
    if (!list.every((tri) => Array.isArray(tri) && tri.every(isPoint))) {
      throw new Error(`part "${part}": a shape got bad numbers (NaN or missing coordinate)`);
    }
    return [list];
  }
  if (typeof list[0] === "number" || list.length === 0) {
    throw new Error(`part "${part}": empty or broken shape (bad numbers, or over-flattened)`);
  }
  return list.flatMap((item) => solids(part, item));
}

const where = (s) => `${s.part} near [${s.min.map((v, k) => Math.round((v + s.max[k]) / 2))}]`;

function ray(origin, dir, [a, b, c]) {
  const [e1, e2] = [sub(b, a), sub(c, a)];
  const p = cross(dir, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-12) {
    return null;
  }
  const s = sub(origin, a);
  const u = dot(s, p) / det;
  const q = cross(s, e1);
  const v = dot(dir, q) / det;
  return u < 0 || v < 0 || u + v > 1 ? null : dot(e2, q) / det;
}

/** Whether two shells overlap: an edge of one crosses the other, or one is inside the other. */
function touches(A, B) {
  if ([0, 1, 2].some((k) => A.min[k] > B.max[k] || B.min[k] > A.max[k])) {
    return false;
  }
  const crosses = (X, Y) =>
    X.tris.some((t) =>
      t.some((p, i) => {
        const d = sub(t[(i + 1) % 3], p);
        return Y.tris.some((u) => {
          const hit = ray(p, d, u);
          return hit !== null && hit >= 0 && hit <= 1;
        });
      }),
    );
  const inside = (X, Y) =>
    Y.tris.filter((u) => ray(X.tris[0][0], [0.5773, 0.5771, 0.5775], u) > 0).length % 2 === 1;
  return crosses(A, B) || crosses(B, A) || inside(A, B) || inside(B, A);
}

/** Faces of two colours in one plane flicker in the game. Faces no view shows are left alone. */
function coplanar(shells, seenFaces) {
  const planes = new Map();
  for (const s of shells) {
    for (const t of s.tris) {
      const n = norm(cross(sub(t[1], t[0]), sub(t[2], t[0])));
      const key = [...n.map((v) => Math.round(v * 50)), Math.round(dot(n, t[0]) * 5)].join();
      (planes.get(key) ?? planes.set(key, []).get(key)).push({ s, t, n });
    }
  }
  const found = new Map();
  for (const faces of planes.values()) {
    for (const a of faces) {
      const mid = mul(a.t.reduce(add), 1 / 3);
      const hit = faces.find(
        (b) =>
          b.s.part !== a.s.part &&
          (seenFaces.has(a.t) || seenFaces.has(b.t)) &&
          b.t.every((p, i) => dot(cross(sub(b.t[(i + 1) % 3], p), sub(mid, p)), b.n) > 0),
      );
      if (hit) {
        const pair = [where(a.s), where(hit.s)].toSorted((x, y) => x.localeCompare(y)).join(" + ");
        found.set(pair, `${pair} share a face at [${mid.map(Math.round)}]`);
      }
    }
  }
  return [...found.values()];
}

/** Share of a shell's face centres that lie inside other shells. */
function sunk(shell, shells) {
  let inside = 0;
  for (const t of shell.tris) {
    const n = norm(cross(sub(t[1], t[0]), sub(t[2], t[0])));
    const p = add(mul(t.reduce(add), 1 / 3), mul(n, 0.2));
    const covered = shells.some(
      (other) =>
        other !== shell &&
        p.every((v, k) => v >= other.min[k] && v <= other.max[k]) &&
        other.tris.filter((u) => ray(p, [0.5773, 0.5771, 0.5775], u) > 0).length % 2 === 1,
    );
    inside += covered ? 1 : 0;
  }
  return inside / shell.tris.length;
}

/** The nearest piece by bounding box, and the gap to it. */
function nearest(shell, shells) {
  const gap = (o) =>
    len([0, 1, 2].map((k) => Math.max(0, o.min[k] - shell.max[k], shell.min[k] - o.max[k])));
  const other = shells.filter((o) => o !== shell).toSorted((a, b) => gap(a) - gap(b))[0];
  return `${where(other)}, box gap ${gap(other).toFixed(1)} mm`;
}

function check(model, { pieces: seen, faces: seenFaces }) {
  const { spec, shells, parts } = model;
  const fail = [];
  const warn = [];
  const min = [0, 1, 2].map((k) => Math.min(...shells.map((s) => s.min[k])));
  const max = [0, 1, 2].map((k) => Math.max(...shells.map((s) => s.max[k])));
  const size = sub(max, min);
  const biggest = Math.max(...size);
  const triangles = shells.reduce((n, s) => n + s.tris.length, 0);
  const budget = spec.budget ?? 5000;

  size.forEach((v, k) => {
    if (Math.abs(v - spec.size[k]) > 0.15 * spec.size[k]) {
      fail.push(`size ${"wdh"[k]} is ${v.toFixed(0)} mm, spec says ${spec.size[k]}`);
    }
  });
  if (Math.abs(min[2]) > 0.6) {
    fail.push(`lowest point is z=${min[2].toFixed(1)}, must stand on z=0`);
  }
  [0, 1].forEach((k) => {
    const off = (min[k] + max[k]) / 2;
    if (Math.abs(off) > 0.1 * size[k]) {
      warn.push(`centre is off by ${off.toFixed(0)} mm in ${"xy"[k]}`);
    }
  });
  if (triangles > budget) {
    fail.push(`${triangles} triangles, budget ${budget}`);
  }
  if (parts.length < 3) {
    warn.push(`only ${parts.length} colours: add accent colours`);
  }
  if (parts.length > 8) {
    fail.push(`${parts.length} colours: at most 8 (one draw part each)`);
  }

  const group = shells.map((_, i) => i);
  const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < shells.length; i++) {
    for (let j = i + 1; j < shells.length; j++) {
      if (root(i) !== root(j) && touches(shells[i], shells[j])) {
        group[root(i)] = root(j);
      }
    }
  }
  const sizes = new Map();
  shells.forEach((_, i) => sizes.set(root(i), (sizes.get(root(i)) ?? 0) + 1));
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  const loose = shells.filter((s, i) => root(i) !== main && s.min[2] > 0.6);
  for (const s of loose.slice(0, 6)) {
    fail.push(`floating: ${where(s)}; nearest is ${nearest(s, shells)}. Sink it 1 mm in`);
  }

  for (const c of coplanar(shells, seenFaces).slice(0, 10)) {
    fail.push(`flicker: ${c} (move one 0.5 mm proud)`);
  }
  const buried = shells.filter((_, i) => !seen.has(i));
  for (const s of buried.slice(0, 6)) {
    warn.push(`never visible: ${where(s)}`);
  }
  const longest = (s) => Math.max(...sub(s.max, s.min));
  const swallowed = shells.filter(
    (s, i) => seen.has(i) && longest(s) < 0.25 * biggest && sunk(s, shells) > 0.85,
  );
  for (const s of swallowed.slice(0, 6)) {
    warn.push(`mostly buried: ${where(s)}`);
  }
  const tiny = shells.filter((s) => longest(s) < 0.015 * biggest);
  if (tiny.length) {
    warn.push(`${tiny.length} pieces too small to read in game, e.g. ${where(tiny[0])}`);
  }

  return { fail, warn, triangles, size: size.map(Math.round), pieces: shells.length };
}

// ---------------------------------------------------------------- picture

const SHEET = [1200, 900];
const BACKGROUND = [134, 196, 222];
const SUN = norm([-0.45, -0.6, 0.8]);
// x, y, width, height on the sheet; azimuth and elevation of the camera in degrees
const VIEWS = [
  [0, 0, 800, 600, 35, 30], // three-quarter
  [800, 0, 400, 300, 90, 4], // right side
  [800, 300, 400, 300, -90, 4], // left side
  [0, 600, 400, 300, 0, 4], // front
  [400, 600, 400, 300, -145, 30], // back, three-quarter
  [800, 600, 400, 300, 0, 89], // top, front at the bottom
];

/** Vertex normals as the game smooths them. */
function normals(shell) {
  const faces = shell.tris.map(([a, b, c]) => cross(sub(b, a), sub(c, a)));
  const unit = faces.map(norm);
  const at = new Map();
  const key = (p) => p.map((v) => Math.round(v * 100)).join();
  shell.tris.forEach((t, f) =>
    t.forEach((p) => (at.get(key(p)) ?? at.set(key(p), []).get(key(p))).push(f)),
  );
  const limit = Math.cos(CREASE);
  return shell.tris.map((t, f) =>
    t.map((p) =>
      norm(
        at
          .get(key(p))
          .reduce((n, g) => (dot(unit[g], unit[f]) >= limit ? add(n, faces[g]) : n), [0, 0, 0]),
      ),
    ),
  );
}

function raster(points, width, height, pixel) {
  const [[ax, ay], [bx, by], [cx, cy]] = points;
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (!area) {
    return;
  }
  const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
  const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
  for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= y1; y++) {
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= x1; x++) {
      const [px, py] = [x + 0.5, y + 0.5];
      const u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
      const v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
      const w = 1 - u - v;
      if (u >= 0 && v >= 0 && w >= 0) {
        pixel(x, y, u, v, w);
      }
    }
  }
}

function render(model) {
  const [W, H] = SHEET.map((v) => v * 2); // drawn double, then averaged
  const image = new Float32Array(W * H * 3);
  for (let i = 0; i < image.length; i++) {
    image[i] = BACKGROUND[i % 3];
  }
  const seen = new Set();
  const seenFaces = new Set();
  const smooth = model.shells.map(normals);
  const colors = model.shells.map((s) =>
    model.colors[s.part].match(/\w\w/g).map((h) => Number.parseInt(h, 16)),
  );

  for (const view of VIEWS) {
    const [left, top, width, height] = view.slice(0, 4).map((v) => v * 2);
    const [az, el] = view.slice(4).map((v) => (v * Math.PI) / 180);
    const toCamera = [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)];
    const right = [Math.cos(az), Math.sin(az), 0];
    const up = cross(toCamera, right);
    const flat = (p) => [dot(p, right), dot(p, up)];
    const shadow = (p) => sub(p, mul(SUN, p[2] / SUN[2]));
    const all = model.shells.flatMap((s) => s.tris.flat()).map(flat);
    const lo = [0, 1].map((k) => Math.min(...all.map((p) => p[k])));
    const hi = [0, 1].map((k) => Math.max(...all.map((p) => p[k])));
    const scale = 0.82 * Math.min(width / (hi[0] - lo[0]), height / (hi[1] - lo[1]));
    const screen = (p) => {
      const [x, y] = flat(p);
      return [
        width / 2 + (x - (lo[0] + hi[0]) / 2) * scale,
        height / 2 - (y - (lo[1] + hi[1]) / 2) * scale,
      ];
    };
    const depth = new Float32Array(width * height).fill(-Infinity);
    const owner = new Int32Array(width * height).fill(-1);
    const face = Array.from({ length: width * height });
    const put = (x, y, rgb) => image.set(rgb, ((top + y) * W + left + x) * 3);

    for (const shell of model.shells) {
      for (const t of shell.tris) {
        raster(
          t.map((p) => screen(shadow(p))),
          width,
          height,
          (x, y) => put(x, y, [BACKGROUND[0] * 0.72, BACKGROUND[1] * 0.74, BACKGROUND[2] * 0.8]),
        );
      }
    }
    model.shells.forEach((shell, s) => {
      shell.tris.forEach((t, f) => {
        const n = smooth[s][f];
        const z = t.map((p) => dot(p, toCamera));
        raster(t.map(screen), width, height, (x, y, u, v, w) => {
          const i = y * width + x;
          const d = u * z[0] + v * z[1] + w * z[2];
          if (d <= depth[i]) {
            return;
          }
          depth[i] = d;
          owner[i] = s;
          face[i] = t;
          const m = norm([0, 1, 2].map((k) => u * n[0][k] + v * n[1][k] + w * n[2][k]));
          const sun = Math.max(0, dot(m, SUN));
          const sky = 0.5 + 0.5 * m[2];
          put(
            x,
            y,
            colors[s].map((c, k) =>
              Math.min(255, c * (0.56 + [0.2, 0.19, 0.2][k] * sky + [0.4, 0.37, 0.3][k] * sun)),
            ),
          );
        });
      });
    });
    for (const s of owner) {
      if (s >= 0) {
        seen.add(s);
      }
    }
    for (const t of face) {
      if (t) {
        seenFaces.add(t);
      }
    }
  }
  return { png: png(image, W, H), seen: { pieces: seen, faces: seenFaces } };
}

function png(image, W, H) {
  const [w, h] = [W / 2, H / 2];
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = 0; k < 3; k++) {
        const i = (2 * y * W + 2 * x) * 3 + k;
        rows[y * (w * 3 + 1) + 1 + x * 3 + k] =
          (image[i] + image[i + 3] + image[i + W * 3] + image[i + W * 3 + 3]) / 4;
      }
    }
  }
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) {
      n = n & 1 ? 0xed_b8_83_20 ^ (n >>> 1) : n >>> 1;
    }
    return n >>> 0;
  });
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xff_ff_ff_ff;
    for (const b of body) {
      crc = table[(crc ^ b) & 255] ^ (crc >>> 8);
    }
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((crc ^ 0xff_ff_ff_ff) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- files

function stl(tris) {
  const out = Buffer.alloc(84 + tris.length * 50);
  out.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const n = norm(cross(sub(t[1], t[0]), sub(t[2], t[0])));
    [n, ...t].flat().forEach((v, k) => out.writeFloatLE(v, 84 + i * 50 + k * 4));
  });
  return out;
}

const partTris = (model, part) =>
  model.shells.filter((s) => s.part === part).flatMap((s) => s.tris);

/** The files of the artifact, in outDir/project; returns their served paths. */
function stage(model, outDir) {
  const { spec, parts, colors } = model;
  const project = join(outDir, "project");
  mkdirSync(project, { recursive: true });
  const title = spec.title ?? spec.name;
  const files = {
    "design.json": JSON.stringify({
      v: 1,
      createdOnFiles: { v: 1, at: new Date().toISOString() },
      title,
      units: "metric",
      couldInjure: false,
    }),
    "manifest.txt": '{"kernel":1,"assets":1}',
    "main.asm.txt": `partdown 2\nassembly ${JSON.stringify(title)} {\n${parts
      .map(
        (p) =>
          `  use ${p}_p = part("${p}.part")\n  frame at_${p} = place(origin: [0, 0, 0], z: [0, 0, 1])\n  joint hold_${p} = fixed(at_${p}, ${p}_p.o, same_way: true)`,
      )
      .join("\n")}\n}\n`,
  };
  for (const p of parts) {
    files[`${p}.part.txt`] =
      `partdown 2\npart "${p}" {\n  material "ABS"\n  color "${colors[p]}"\n  m = import("${p}_mesh.stl")\n  frame o = place(origin: [0, 0, 0], z: [0, 0, 1])\n}\n`;
    files[`${p}_mesh.stl.txt`] = stl(partTris(model, p)).toString("base64");
  }
  for (const [name, data] of Object.entries(files)) {
    writeFileSync(join(project, name), data);
  }
  copyFileSync(model.file, join(project, "model.mjs.txt")); // the source travels with the artifact
  return [...Object.keys(files), "model.mjs.txt"].map((n) => ({
    as: `project/${n}`,
    path: resolve(project, n),
  }));
}

function exportGame(model, assetsDir) {
  const dir = join(assetsDir, model.spec.name);
  mkdirSync(dir, { recursive: true });
  for (const p of model.parts) {
    writeFileSync(join(dir, `${p}.stl`), stl(partTris(model, p)));
  }
  const colors = Object.fromEntries(model.parts.map((p) => [p, model.colors[p]]));
  writeFileSync(join(dir, "colors.json"), JSON.stringify(colors, null, 2) + "\n");
  return dir;
}

async function main([command, file, out]) {
  if (!["check", "stage", "export"].includes(command) || !file || (command !== "check" && !out)) {
    console.log("usage: asset.mjs check|stage|export <model.mjs> [dir]");
    process.exit(2);
  }
  const model = await load(file);
  const outDir = out ?? dirname(model.file);
  const { png: picture, seen } = render(model);
  const report = check(model, seen);
  if (command === "check") {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "sheet.png"), picture);
  }
  console.log(
    `${report.triangles} tris, ${report.pieces} pieces, ${model.parts.length} colours, ${report.size.join("x")} mm`,
  );
  for (const f of report.fail) {
    console.log(`FAIL ${f}`);
  }
  for (const w of report.warn) {
    console.log(`warn ${w}`);
  }
  if (report.fail.length) {
    process.exit(1);
  }
  if (command === "check") {
    console.log(`PASS. Now look at ${join(outDir, "sheet.png")}`);
  }
  if (command === "stage") {
    console.log(JSON.stringify(stage(model, outDir)));
  }
  if (command === "export") {
    console.log(`wrote ${exportGame(model, outDir)}`);
  }
}

await main(process.argv.slice(2));
