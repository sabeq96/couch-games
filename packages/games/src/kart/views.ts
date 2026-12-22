import { PerspectiveCamera } from "three";
import { groundHeight } from "./terrain.ts";
import type { Vec2 } from "./track.ts";
import { TRACK_BOUNDS, angleDelta } from "./track.ts";
import { WEATHER_LAYER } from "./weather.ts";

/** Screen rectangle in CSS pixels, origin top-left. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ViewLayout {
  /** One view per player's kart, in player order. */
  karts: Array<Rect>;
  /** The spare quadrant with 3 players, else null. */
  overview: Rect | null;
}

/** Split-screen layout: 1 player full screen, 2 players side by side, 3–4 players in quadrants (TL, TR, BL, BR). */
export function viewRects(players: number, width: number, height: number): ViewLayout {
  const left = Math.floor(width / 2);
  const top = Math.floor(height / 2);
  if (players === 1) {
    return { karts: [{ x: 0, y: 0, w: width, h: height }], overview: null };
  }
  if (players === 2) {
    return {
      karts: [
        { x: 0, y: 0, w: left, h: height },
        { x: left, y: 0, w: width - left, h: height },
      ],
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

/** Fraction to move toward a target this frame for an exponential follow with time constant `tau`. */
export function ease(dt: number, tau: number): number {
  return 1 - Math.exp(-dt / tau);
}

/** A camera that trails a kart, smoothing its position and heading. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(CHASE.fov, 1, 0.5, 600);
  private pos: Vec2 | null = null;
  private heading = 0;
  private lift = 0;

  constructor() {
    this.camera.layers.enable(WEATHER_LAYER);
  }

  /** `lift`: m the kart is drawn above the road; the camera rises with it but never sinks. */
  follow(pos: Vec2, heading: number, dt: number, lift = 0): void {
    if (this.pos === null) {
      this.pos = { x: pos.x, y: pos.y };
      this.heading = heading;
    } else {
      const a = ease(dt, CHASE.lag);
      this.pos.x += (pos.x - this.pos.x) * a;
      this.pos.y += (pos.y - this.pos.y) * a;
      this.heading += angleDelta(this.heading, heading) * a;
      this.lift += (Math.max(0, lift) - this.lift) * a;
    }
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    // Rule (x, y) is Three (x, height, y); both ends follow the ground, so hills tilt the view.
    const [x, y] = [this.pos.x - fx * CHASE.back, this.pos.y - fy * CHASE.back];
    const [tx, ty] = [this.pos.x + fx * CHASE.ahead, this.pos.y + fy * CHASE.ahead];
    this.camera.position.set(x, groundHeight(x, y) + this.lift + CHASE.up, y);
    this.camera.lookAt(tx, groundHeight(tx, ty) + this.lift, ty);
  }
}

/** A fixed camera high above the track centre that sees the whole track. */
export function createOverviewCamera(): PerspectiveCamera {
  const b = TRACK_BOUNDS;
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const camera = new PerspectiveCamera(50, 1, 1, 1000);
  // Slightly south of the centre so the view is tilted, not straight down.
  camera.position.set(cx, span * 0.85, cy + span * 0.35);
  camera.lookAt(cx, 0, cy + span * 0.05);
  return camera;
}

export function setAspect(camera: PerspectiveCamera, rect: Rect): void {
  camera.aspect = rect.w / Math.max(1, rect.h);
  camera.updateProjectionMatrix();
}
