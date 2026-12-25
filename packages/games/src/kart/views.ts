import { PerspectiveCamera } from "three";
import type { Vector3 } from "three";
import type { Kart } from "./kart.ts";
import { WEATHER_LAYER } from "./sky.ts";
import { surfaceHeight } from "./terrain.ts";
import type { Vec2 } from "./track.ts";
import { TRACK_BOUNDS, angleDelta } from "./track.ts";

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
  back: 5.2, // m behind the kart
  up: 2.7, // m above the ground
  ahead: 6, // m ahead of the kart, where the camera looks
  /** s, exponential follow time constants: of where the kart is, and of the way it goes. */
  lag: 0.1,
  turnLag: 0.07,
  /** m it rises and s it takes, to look down at a kart that dropped off the board. */
  peek: 4,
  peekLag: 0.12,
};

/** m from a camera within which a kart would fill its view; the kart it follows is never this near. */
const TOO_NEAR = 4.8;

/** Whether a kart standing at `at` would be in the way of a camera at `eye`; it is not shown then. */
export const inTheWay = (eye: Vector3, at: Vector3): boolean => eye.distanceTo(at) < TOO_NEAR;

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
  /** Heights of what is driven on, under the camera and where it looks. */
  private under = 0;
  private there = 0;
  /** How far it has risen to look into a fall, 0…1. */
  private peek = 0;

  constructor() {
    this.camera.layers.enable(WEATHER_LAYER);
  }

  /** `lift`: m the kart is drawn above the road; the camera rises with it but never sinks. */
  follow(
    kart: Pick<Kart, "pos" | "heading" | "along" | "cut" | "fall">,
    dt: number,
    lift = 0,
  ): void {
    const { pos, heading, along, cut } = kart;
    this.peek += ((kart.fall > 0 ? 1 : 0) - this.peek) * ease(dt, CHASE.peekLag);
    const height = (ahead: number) =>
      surfaceHeight(along + ahead, cut === null ? null : cut + ahead);
    const [under, there] = [height(-CHASE.back), height(CHASE.ahead)];
    if (this.pos === null) {
      [this.under, this.there] = [under, there];
      this.pos = { x: pos.x, y: pos.y };
      this.heading = heading;
    } else {
      const a = ease(dt, CHASE.lag);
      this.pos.x += (pos.x - this.pos.x) * a;
      this.pos.y += (pos.y - this.pos.y) * a;
      this.heading += angleDelta(this.heading, heading) * ease(dt, CHASE.turnLag);
      this.lift += (Math.max(0, lift) - this.lift) * a;
      this.under += (under - this.under) * a;
      this.there += (there - this.there) * a;
    }
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    // Rule (x, y) is Three (x, height, y); both ends follow the road, so hills tilt the view.
    const [x, y] = [this.pos.x - fx * CHASE.back, this.pos.y - fy * CHASE.back];
    const [tx, ty] = [this.pos.x + fx * CHASE.ahead, this.pos.y + fy * CHASE.ahead];
    const rise = this.peek * CHASE.peek;
    this.camera.position.set(x, this.under + this.lift + CHASE.up + rise, y);
    this.camera.lookAt(tx, this.there + this.lift - rise / 2, ty);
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
