import { Script } from "@couch/engine";
import {
  AdditiveBlending,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  SphereGeometry,
} from "three";
import type { Vector3 } from "three";
import { BALL_R } from "../look.ts";
import { BASE_SPEED, MAX_SPEED } from "../rules.ts";
import { Ball } from "./Ball.ts";

const LENGTH = { min: 10, max: 28 }; // frames, at BASE_SPEED / MAX_SPEED

type TrailParams = { bonus: boolean };

/**
 * A ball's trail: shrinking, fading spheres along its recent path, in the ball's colour. Follows
 * the bonus ball when `bonus` is set, else the main ball. Keep its node at the origin.
 */
export class Trail extends Script<TrailParams> {
  static params = { bonus: false };
  #points: Array<Vector3> = [];
  #mesh = new InstancedMesh(
    new SphereGeometry(BALL_R, 12, 8),
    new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false }),
    LENGTH.max,
  );
  #matrix = new Matrix4();
  #color = new Color();
  #tint = new Color();

  build() {
    this.#mesh.frustumCulled = false;
    this.node.add(this.#mesh);
    this.#draw();
  }

  update() {
    const b = this.world.all(Ball).find((ball) => ball.params.bonus === this.params.bonus);
    if (!b || !b.active || (b.vx === 0 && b.vy === 0)) {
      this.#points.length = 0; // waiting to serve, or gone
    } else {
      const point = b.node.position.clone().setY(BALL_R);
      const last = this.#points.at(-1);
      if (last && last.distanceTo(point) > 1) {
        this.#points.length = 0; // jumped (new ball)
      }
      this.#color.set(b.color);
      this.#points.push(point);
      const speed = Math.hypot(b.vx, b.vy);
      const t = Math.max(0, Math.min(1, (speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)));
      const length = Math.round(LENGTH.min + (LENGTH.max - LENGTH.min) * t);
      this.#points.splice(0, Math.max(0, this.#points.length - length));
    }
    this.#draw();
  }

  #draw(): void {
    const n = this.#points.length;
    for (let i = 0; i < LENGTH.max; i++) {
      const p = this.#points[i];
      const t = p ? (i + 1) / (n + 1) : 0; // older points are smaller and darker
      this.#matrix.makeScale(t, t, t);
      if (p) {
        this.#matrix.setPosition(p);
      }
      this.#mesh.setMatrixAt(i, this.#matrix);
      this.#mesh.setColorAt(i, this.#tint.copy(this.#color).multiplyScalar(1.4 * t));
    }
    this.#mesh.instanceMatrix.needsUpdate = true;
    if (this.#mesh.instanceColor) {
      this.#mesh.instanceColor.needsUpdate = true;
    }
  }
}
