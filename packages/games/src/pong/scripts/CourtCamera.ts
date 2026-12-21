import { Script } from "@couch/engine";
import { PerspectiveCamera, Vector3 } from "three";
import { COURT, PADDLE_TALL } from "../look.ts";
import { isMatchEvent } from "../rules.ts";

const FOV = 40;
const ELEVATION = (58 * Math.PI) / 180; // angle above the court, looking from the near side
// The court fits between these NDC edges; the top leaves room for the score.
const FRAME = { bottom: -0.94, top: 0.58, side: 0.95 };
const SHAKE = { hit: 0.025, point: 0.12, decay: 6 }; // world units, 1/s

// The court's corners with its walls, at floor and paddle height.
const CORNERS = [-1, 1].flatMap((sx) =>
  [-1, 1].flatMap((sz) =>
    [0, PADDLE_TALL].map(
      (y) => new Vector3((sx * COURT.width) / 2 + sx * 0.15, y, (sz * COURT.depth) / 2 + sz * 0.1),
    ),
  ),
);

/**
 * The camera Pong renders from. `fit` keeps the whole court in view at any aspect ratio; it
 * shakes on hits and points. Keep its node at the origin.
 */
export class CourtCamera extends Script {
  readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
  #base = new Vector3(); // fitted position, before shake
  #shake = 0;

  build() {
    this.node.add(this.camera);
  }

  /** Fits the court into a view of this size (pixels). */
  fit(width: number, height: number): void {
    const { camera } = this;
    camera.aspect = width / height;
    const direction = new Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION));
    let distance = 10;
    let shift = 0; // vertical view offset in NDC
    const p = new Vector3();
    for (let i = 0; i < 8; i++) {
      camera.position.copy(direction).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.setViewOffset(width, height, 0, (shift * height) / 2, width, height);
      camera.updateMatrixWorld();
      let x = 0;
      let top = -Infinity;
      let bottom = Infinity;
      for (const c of CORNERS) {
        p.copy(c).project(camera);
        x = Math.max(x, Math.abs(p.x));
        top = Math.max(top, p.y);
        bottom = Math.min(bottom, p.y);
      }
      const ratio = Math.max(x / FRAME.side, (top - bottom) / (FRAME.top - FRAME.bottom));
      distance *= ratio;
      shift += (FRAME.top + FRAME.bottom) / 2 - (top + bottom) / 2;
    }
    this.#base.copy(camera.position);
  }

  update(dt: number) {
    for (const event of this.world.events().filter(isMatchEvent)) {
      if (event.type === "hit" || event.type === "shieldSave") {
        this.#shake = Math.max(this.#shake, SHAKE.hit);
      } else if (event.type === "point") {
        this.#shake = SHAKE.point;
      }
    }
    this.#shake *= Math.exp(-SHAKE.decay * dt);
    // Math.random, not world.random: the shake must not change the match's random sequence.
    this.camera.position
      .copy(this.#base)
      .add(
        new Vector3((Math.random() - 0.5) * this.#shake, 0, (Math.random() - 0.5) * this.#shake),
      );
  }
}
