import { PerspectiveCamera, Vector3 } from "three";
import { COURT } from "./court.ts";

/** Share of the screen's height the team cards take at the top. */
export const CARDS = 0.14;
/** The court and the ball over it stay between these edges of the picture (−1…1). */
const FRAME = { side: 0.96, bottom: -0.94, top: 1 - 2 * CARDS };

const VIEW = {
  fov: 32,
  /** Angle above the sand: low enough that height reads, high enough that depth does. */
  pitch: (48 * Math.PI) / 180,
  near: 1,
  far: 400,
  /** m up a ball still has to be in the picture; with bots none goes higher. */
  high: 6,
};

/** Closest it comes to what it looks at in slow motion: share of the way, gained at `rate` /s. */
const PUSH = { share: 0.4, rate: 6 };

const COS = Math.cos(VIEW.pitch);
const SIN = Math.sin(VIEW.pitch);
const SPREAD = Math.tan((VIEW.fov * Math.PI) / 360);

const X = COURT.halfLength + COURT.chase;
const Z = COURT.halfWidth + COURT.chase;
/** What has to be seen, on one side of the middle: the sand a player may reach, and the air over the court. */
const SEEN = [
  [X, 0, Z],
  [X, 2, Z],
  [X, 0, -Z],
  [X, 2, -Z],
  [COURT.halfLength, 0, Z + 1], // the front of the sandbox
  [COURT.halfLength, VIEW.high, COURT.halfWidth],
  [COURT.halfLength, VIEW.high, -COURT.halfWidth],
];

/** The one camera everybody shares. It never moves, so right on the stick is right on the TV. */
export class VolleyCamera {
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);

  /** Where it stands when it is not pushing in. */
  private readonly home = new Vector3();
  private readonly at = new Vector3();
  private readonly near = new Vector3();
  private pushed = 0;

  constructor() {
    this.camera.rotation.x = -VIEW.pitch;
    this.place();
  }

  resize(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.place();
  }

  /** Moves in on `focus`, or back out without one, over `real` s. It never turns. */
  push(focus: { x: number; z: number } | null, real: number): void {
    this.pushed += ((focus ? PUSH.share : 0) - this.pushed) * Math.min(1, PUSH.rate * real);
    if (focus) {
      // Where it would stand to have `focus` in the middle, as far off as at home.
      const middle = this.home.z - (this.home.y * COS) / SIN;
      this.near.set(this.home.x + focus.x, this.home.y, this.home.z + focus.z - middle);
      this.at.set(focus.x, 0, focus.z);
      this.near.lerp(this.at, PUSH.share);
    }
    this.camera.position.lerpVectors(this.home, this.near, this.pushed / PUSH.share);
  }

  /** As near as possible with everything in the frame. */
  private place(): void {
    const top = FRAME.top * SPREAD;
    const bottom = FRAME.bottom * SPREAD;
    const side = FRAME.side * SPREAD * this.camera.aspect;
    // Each point is `up` and `ahead` of the centre as the camera sees it; its distance to the
    // middle of the picture may grow with its depth. That gives the least distance directly.
    let highest = -Infinity;
    let lowest = Infinity;
    let distance = 0;
    for (const [x, y, z] of SEEN) {
      const up = y * COS - z * SIN;
      const ahead = -y * SIN - z * COS;
      highest = Math.max(highest, up - top * ahead);
      lowest = Math.min(lowest, up - bottom * ahead);
      distance = Math.max(distance, x / side - ahead);
    }
    distance = Math.max(distance, (highest - lowest) / (top - bottom));
    const rise = (highest - top * distance + lowest - bottom * distance) / 2;
    this.home.set(0, rise * COS + distance * SIN, -rise * SIN + distance * COS);
    this.camera.position.copy(this.home);
  }
}
