import { PerspectiveCamera } from "three";
import type { Vec2 } from "./track.ts";
import { DECOR, TREE_KINDS } from "./track.ts";
import { groundHeight, trackBounds } from "./terrain.ts";

/** Screen rectangle in CSS pixels, origin top-left. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ViewLayout {
  /** One view per kart, in player order. */
  karts: Array<Rect>;
  /** The spare quadrant with 3 players, else null. */
  overview: Rect | null;
}

/** Split-screen layout: 2 players side by side, 3–4 players in quadrants (TL, TR, BL, BR). */
export function viewRects(players: number, width: number, height: number): ViewLayout {
  const left = Math.floor(width / 2);
  const top = Math.floor(height / 2);
  if (players <= 2) {
    return {
      karts: [
        { x: 0, y: 0, w: left, h: height },
        { x: left, y: 0, w: width - left, h: height },
      ].slice(0, players),
      overview: null,
    };
  }
  const quads: Array<Rect> = [
    { x: 0, y: 0, w: left, h: top },
    { x: left, y: 0, w: width - left, h: top },
    { x: 0, y: top, w: left, h: height - top },
    { x: left, y: top, w: width - left, h: height - top },
  ];
  return { karts: quads.slice(0, players), overview: players === 3 ? quads[3] : null };
}

const CHASE = {
  fov: 70,
  back: 7, // m behind the kart
  up: 3.5, // m above the ground
  ahead: 6, // m ahead of the kart, where the camera looks
  lag: 0.15, // s, exponential follow time constant
  minBack: 2, // m, closest the camera pulls in to stay out of tree crowns
  crown: 2.6, // m, tree crown radius per unit of tree scale, plus a margin
};

const TREES = DECOR.filter((d) => TREE_KINDS.includes(d.kind));

/** Furthest distance (≤ CHASE.back) behind (x, y) along -heading that is clear of tree crowns. */
function clearBack(x: number, y: number, fx: number, fy: number): number {
  for (let back = CHASE.back; back > CHASE.minBack; back -= 0.5) {
    const cx = x - fx * back;
    const cy = y - fy * back;
    if (TREES.every((t) => Math.hypot(t.pos.x - cx, t.pos.y - cy) > CHASE.crown * t.scale)) {
      return back;
    }
  }
  return CHASE.minBack;
}

/** Angle difference b − a wrapped into (−π, π]. */
function angleDelta(a: number, b: number): number {
  const d = (((b - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d;
}

/** A camera that trails a kart, smoothing its position and heading. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(CHASE.fov, 1, 0.5, 600);
  private pos: Vec2 | null = null;
  private heading = 0;
  private back: number = CHASE.back;
  private lift = 0;

  /** `lift`: m the kart is drawn above the road; the camera rises with it but never sinks. */
  follow(pos: Vec2, heading: number, dt: number, lift = 0): void {
    if (this.pos === null) {
      this.pos = { x: pos.x, y: pos.y };
      this.heading = heading;
    } else {
      const a = 1 - Math.exp(-dt / CHASE.lag);
      this.pos.x += (pos.x - this.pos.x) * a;
      this.pos.y += (pos.y - this.pos.y) * a;
      this.heading += angleDelta(this.heading, heading) * a;
      this.lift += (Math.max(0, lift) - this.lift) * a;
    }
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const ground = groundHeight(this.pos.x, this.pos.y) + this.lift;
    // Pull in at once when a tree is in the way; ease back out like the rest of the follow.
    const clear = clearBack(this.pos.x, this.pos.y, fx, fy);
    this.back =
      clear < this.back ? clear : this.back + (clear - this.back) * (1 - Math.exp(-dt / CHASE.lag));
    // Rule (x, y) is Three (x, 0, y).
    this.camera.position.set(
      this.pos.x - fx * this.back,
      ground + CHASE.up,
      this.pos.y - fy * this.back,
    );
    this.camera.lookAt(this.pos.x + fx * CHASE.ahead, ground, this.pos.y + fy * CHASE.ahead);
  }
}

/** A fixed camera high above the track centre that sees the whole track. */
export function createOverviewCamera(): PerspectiveCamera {
  const b = trackBounds();
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const camera = new PerspectiveCamera(50, 1, 1, 1000);
  // Slightly south of the centre so the view is tilted, not straight down.
  camera.position.set(cx, span * 0.85, cy + span * 0.35);
  camera.lookAt(cx, 0, cy + span * 0.05);
  return camera;
}
