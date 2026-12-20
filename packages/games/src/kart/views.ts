import { PerspectiveCamera } from "three";
import type { Vec2 } from "./track.ts";
import { TRACK_LENGTH, pointAt } from "./track.ts";
import { groundHeight } from "./world.ts";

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
};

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

  follow(pos: Vec2, heading: number, dt: number): void {
    if (this.pos === null) {
      this.pos = { x: pos.x, y: pos.y };
      this.heading = heading;
    } else {
      const a = 1 - Math.exp(-dt / CHASE.lag);
      this.pos.x += (pos.x - this.pos.x) * a;
      this.pos.y += (pos.y - this.pos.y) * a;
      this.heading += angleDelta(this.heading, heading) * a;
    }
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const ground = groundHeight(this.pos.x, this.pos.y);
    // Rule (x, y) is Three (x, 0, y).
    this.camera.position.set(
      this.pos.x - fx * CHASE.back,
      ground + CHASE.up,
      this.pos.y - fy * CHASE.back,
    );
    this.camera.lookAt(this.pos.x + fx * CHASE.ahead, ground, this.pos.y + fy * CHASE.ahead);
  }
}

/** A fixed camera high above the track centre that sees the whole track. */
export function createOverviewCamera(): PerspectiveCamera {
  const xs: Array<number> = [];
  const ys: Array<number> = [];
  for (let a = 0; a < TRACK_LENGTH; a += 4) {
    const { pos } = pointAt(a);
    xs.push(pos.x);
    ys.push(pos.y);
  }
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const camera = new PerspectiveCamera(50, 1, 1, 1000);
  // Slightly south of the centre so the view is tilted, not straight down.
  camera.position.set(cx, span * 0.85, cy + span * 0.35);
  camera.lookAt(cx, 0, cy + span * 0.05);
  return camera;
}
