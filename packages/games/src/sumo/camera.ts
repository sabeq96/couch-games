import { PerspectiveCamera } from "three";
import { RINGS } from "./arena.ts";
import { drawnAt, newDrawn } from "./drawn.ts";
import type { SumoMatch } from "./match.ts";
import { PACE } from "./pace.ts";
import { SUMO } from "./sumo.ts";

/** Share of the screen's height the players' cards take at the top. */
export const CARDS = 0.11;
/** The platform and everyone on it stay between these edges of the picture (−1…1). */
export const FRAME = { side: 0.96, bottom: -0.94, top: 1 - 2 * CARDS };

/** How far the picture rolls with a tipped platform, rad. */
export const CAMERA_ROLL = (4 * Math.PI) / 180;

const VIEW = {
  fov: 40,
  /** Angle above the platform. */
  pitch: (50 * Math.PI) / 180,
  near: 1,
  far: 260,
  /** m a wrestler reaches up, topknot included. */
  tall: 2.34 * SUMO.radius,
  /** Radius of the smallest platform it goes closer for: there has to be room to fall into. */
  smallest: 11.5,
  /** m it moves at most toward the fight, and which share of the way there it goes. */
  lean: 0.7,
  share: 0.14,
  /** s it takes to go closer, back out for a new round, and to lean. */
  closer: 1.1,
  back: 0.28,
  sway: 1.2,
};

const COS = Math.cos(VIEW.pitch);
const SIN = Math.sin(VIEW.pitch);
const SPREAD = Math.tan((VIEW.fov * Math.PI) / 360);
/** Falling wrestlers count as part of the fight until this height. */
const LOST = -8;

/**
 * The one camera everybody shares. It moves but never turns, but for the small roll of a tipped
 * platform, so up on the stick is always up on the TV.
 */
export class ArenaCamera {
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  private radius: number = RINGS[0];
  private readonly at = newDrawn();
  private leanX = 0;
  private leanZ = 0;
  private roll = 0;

  constructor() {
    this.camera.rotation.x = -VIEW.pitch;
    this.place();
  }

  resize(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.place();
  }

  /**
   * `dt` in real seconds: slow motion does not slow the camera. `sway` = whether it rolls along
   * with a tipped platform.
   */
  update(match: SumoMatch, dt: number, sway = true): void {
    const tilt = match.gong.tilt;
    const low = sway && tilt && tilt.warn <= 0 ? Math.cos(tilt.dir) : 0;
    this.roll += (low * CAMERA_ROLL - this.roll) * (1 - Math.exp(-dt / 0.2));
    this.camera.rotation.z = this.roll;

    // Once the end has been seen it backs out to the whole platform.
    const slow = PACE.slow * PACE.slowFor;
    const closeUp = match.phase === "fight" || (match.phase === "final" && match.phaseTime < slow);
    const want = closeUp ? Math.max(VIEW.smallest, match.radius) : RINGS[0];
    const tau = want < this.radius ? VIEW.closer : VIEW.back;
    this.radius += (want - this.radius) * (1 - Math.exp(-dt / tau));

    let x = 0;
    let z = 0;
    let n = 0;
    for (const w of match.wrestlers) {
      const { height, x: wx, y: wz } = drawnAt(match, w, this.at);
      if (height > LOST) {
        x += wx;
        z += wz;
        n++;
      }
    }
    const far = Math.hypot(x, z) / Math.max(1, n);
    const lean = far > 0 ? Math.min(VIEW.lean, far * VIEW.share) / (far * n) : 0;
    const k = 1 - Math.exp(-dt / VIEW.sway);
    this.leanX += (x * lean - this.leanX) * k;
    this.leanZ += (z * lean - this.leanZ) * k;
    this.place();
  }

  /** As near as possible with everything in the frame, wherever it leans. */
  private place(): void {
    const radius = this.radius + VIEW.lean;
    const top = FRAME.top * SPREAD;
    const bottom = FRAME.bottom * SPREAD;
    const side = FRAME.side * SPREAD * this.camera.aspect;
    // Each point is `up` and `ahead` of the centre as the camera sees it; its distance to the
    // middle of the picture may grow with its depth. That gives the least distance directly.
    let highest = -Infinity;
    let lowest = Infinity;
    let distance = 0;
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI - Math.PI / 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      for (let y = 0; y <= VIEW.tall; y += VIEW.tall) {
        const up = y * COS - z * SIN;
        const ahead = -y * SIN - z * COS;
        highest = Math.max(highest, up - top * ahead);
        lowest = Math.min(lowest, up - bottom * ahead);
        distance = Math.max(distance, x / side - ahead);
      }
    }
    distance = Math.max(distance, (highest - lowest) / (top - bottom));
    const rise = (highest - top * distance + lowest - bottom * distance) / 2;
    this.camera.position.set(
      this.leanX,
      rise * COS + distance * SIN,
      this.leanZ - rise * SIN + distance * COS,
    );
  }
}
