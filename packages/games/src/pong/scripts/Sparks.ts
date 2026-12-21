import { Script } from "@couch/engine";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Points,
  PointsMaterial,
  Vector3,
} from "three";
import { BALL_R, WHITE, sideColor } from "../look.ts";
import { isMatchEvent, toWorldX, toWorldZ } from "../rules.ts";
import { mainBall } from "./Ball.ts";
import { PowerUp } from "./PowerUp.ts";

// Drawn additively: a colour fades out by going dark, so no per-particle opacity is needed.
const SPARK = { capacity: 512, life: 0.45, minSpeed: 1, maxSpeed: 3.6, drag: 3, size: 0.11 };

function dotTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/**
 * Bursts of glowing sparks that fly out on the court plane and fade: on a paddle hit or shield
 * save (in that side's colour), a point (where the ball left, in the scorer's colour) and a
 * power-up pickup (white).
 */
export class Sparks extends Script {
  #positions = new Float32Array(SPARK.capacity * 3);
  #colors = new Float32Array(SPARK.capacity * 3);
  #velocities = new Float32Array(SPARK.capacity * 3);
  #base = new Float32Array(SPARK.capacity * 3);
  #life = new Float32Array(SPARK.capacity);
  #next = 0;
  #geometry = new BufferGeometry();
  #material = new PointsMaterial({
    size: SPARK.size,
    vertexColors: true,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  #lastBall = new Vector3(); // the main ball's position last frame

  build() {
    this.#geometry.setAttribute("position", new BufferAttribute(this.#positions, 3));
    this.#geometry.setAttribute("color", new BufferAttribute(this.#colors, 3));
    const points = new Points(this.#geometry, this.#material);
    points.frustumCulled = false;
    this.node.add(points);
  }

  ready() {
    // The dot is drawn on a canvas, so only with a page to draw on (not in headless tests).
    if (this.world.container !== undefined) {
      this.#material.map = dotTexture();
    }
  }

  update(dt: number) {
    for (const event of this.world.events().filter(isMatchEvent)) {
      if (event.type === "hit" || event.type === "shieldSave") {
        const at = new Vector3(toWorldX(event.x), BALL_R, toWorldZ(event.y));
        this.#emit(at, sideColor(this.world, event.side), 28);
      } else if (event.type === "point") {
        this.#emit(this.#lastBall, sideColor(this.world, event.side), 90);
      } else if (event.type === "pickup") {
        const at = this.world.first(PowerUp).node.position.clone().setY(0.1);
        this.#emit(at, WHITE, 40);
      }
    }
    this.#lastBall.copy(mainBall(this.world).node.position).setY(BALL_R);

    const damp = Math.exp(-SPARK.drag * dt);
    for (let i = 0; i < SPARK.capacity; i++) {
      this.#life[i] = Math.max(0, this.#life[i] - dt);
      const t = this.#life[i] / SPARK.life;
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        this.#velocities[j] *= damp;
        this.#positions[j] += this.#velocities[j] * dt;
        this.#colors[j] = this.#base[j] * t;
      }
    }
    this.#geometry.attributes.position.needsUpdate = true;
    this.#geometry.attributes.color.needsUpdate = true;
  }

  destroy() {
    this.#material.map?.dispose();
  }

  // Math.random, not world.random: effects must not change the match's random sequence.
  #emit(at: Vector3, color: string, count: number): void {
    const c = new Color(color);
    for (let n = 0; n < count; n++) {
      const i = this.#next;
      this.#next = (this.#next + 1) % SPARK.capacity;
      const angle = Math.random() * Math.PI * 2;
      const speed = SPARK.minSpeed + Math.random() * (SPARK.maxSpeed - SPARK.minSpeed);
      this.#positions.set([at.x, at.y, at.z], i * 3);
      this.#velocities.set(
        [Math.cos(angle) * speed, Math.random() * 1.5, Math.sin(angle) * speed],
        i * 3,
      );
      this.#base.set([c.r * 3, c.g * 3, c.b * 3], i * 3);
      this.#life[i] = SPARK.life * (0.6 + 0.4 * Math.random());
    }
  }
}
