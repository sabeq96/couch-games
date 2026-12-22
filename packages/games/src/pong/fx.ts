import {
  CircleGeometry,
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
} from "three";
import type { Scene, Vector3 } from "three";
import { toyMaterial } from "../look.ts";

// Effects are solid puffy shapes that shrink away, and flat discs that spread.

const SPARK = { capacity: 256, life: 0.55, minSpeed: 0.8, maxSpeed: 3, drag: 3, size: 0.075 };
const GRAVITY = 9;

/** A burst of small round bits that hop out and shrink. */
export class Sparks {
  private mesh: InstancedMesh;
  private positions = new Float32Array(SPARK.capacity * 3);
  private velocities = new Float32Array(SPARK.capacity * 3);
  private life = new Float32Array(SPARK.capacity);
  private next = 0;
  private matrix = new Matrix4();

  constructor(scene: Scene) {
    this.mesh = new InstancedMesh(
      new IcosahedronGeometry(SPARK.size, 2),
      toyMaterial(),
      SPARK.capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    const white = new Color("#ffffff");
    for (let i = 0; i < SPARK.capacity; i++) {
      this.mesh.setColorAt(i, white);
    }
    scene.add(this.mesh);
    this.update(0);
  }

  emit(at: Vector3, color: Color, count: number): void {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % SPARK.capacity;
      const angle = Math.random() * Math.PI * 2;
      const speed = SPARK.minSpeed + Math.random() * (SPARK.maxSpeed - SPARK.minSpeed);
      this.positions.set([at.x, at.y, at.z], i * 3);
      this.velocities.set(
        [Math.cos(angle) * speed, 1 + Math.random() * 1.5, Math.sin(angle) * speed],
        i * 3,
      );
      this.life[i] = SPARK.life * (0.6 + 0.4 * Math.random());
      this.mesh.setColorAt(i, color);
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    const damp = Math.exp(-SPARK.drag * dt);
    for (let i = 0; i < SPARK.capacity; i++) {
      this.life[i] = Math.max(0, this.life[i] - dt);
      const j = i * 3;
      this.velocities[j] *= damp;
      this.velocities[j + 2] *= damp;
      this.velocities[j + 1] -= GRAVITY * dt;
      for (let k = 0; k < 3; k++) {
        this.positions[j + k] += this.velocities[j + k] * dt;
      }
      const size = Math.sqrt(this.life[i] / SPARK.life);
      this.matrix.makeScale(size, size, size);
      this.matrix.setPosition(this.positions[j], this.positions[j + 1], this.positions[j + 2]);
      this.mesh.setMatrixAt(i, this.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The ball's trail: solid beads along its recent path, smaller the older they are. */
export class Trail {
  readonly points: Array<Vector3> = [];
  color = new Color();
  private mesh: InstancedMesh;
  private matrix = new Matrix4();
  private capacity: number;

  constructor(scene: Scene, radius: number, capacity: number) {
    this.capacity = capacity;
    this.mesh = new InstancedMesh(new SphereGeometry(radius, 12, 8), toyMaterial(), capacity);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.render();
  }

  render(): void {
    const n = this.points.length;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.points[i];
      const t = p ? (0.85 * (i + 1)) / (n + 1) : 0;
      this.matrix.makeScale(t, t, t);
      if (p) {
        this.matrix.setPosition(p);
      }
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.setColorAt(i, this.color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

const DISCS = 16;

interface Disc {
  mesh: Mesh;
  material: MeshBasicMaterial;
  age: number;
  life: number;
  size: number;
}

/** Flat discs and rings that spread on the board and fade: a hit, a bounce, a point. */
export class Discs {
  private discs: Array<Disc>;
  private next = 0;
  private full = new CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private ring = new RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2);

  constructor(scene: Scene) {
    this.discs = Array.from({ length: DISCS }, () => {
      const material = new MeshBasicMaterial({ transparent: true, depthWrite: false });
      const mesh = new Mesh(this.full, material);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, material, age: 0, life: 0, size: 0 };
    });
  }

  emit(at: Vector3, color: Color, size: number, life: number, ring = false): void {
    const disc = this.discs[this.next];
    this.next = (this.next + 1) % DISCS;
    Object.assign(disc, { age: 0, life, size });
    disc.material.color.copy(color);
    disc.mesh.geometry = ring ? this.ring : this.full;
    disc.mesh.position.set(at.x, 0.02 + 0.001 * this.next, at.z);
  }

  update(dt: number): void {
    for (const disc of this.discs) {
      disc.age += dt;
      const t = disc.age / (disc.life || 1);
      disc.mesh.visible = disc.life > 0 && t < 1;
      if (disc.mesh.visible) {
        disc.mesh.scale.setScalar(disc.size * (0.3 + 0.7 * Math.sqrt(t)));
        disc.material.opacity = 0.9 * (1 - t * t);
      }
    }
  }

  // The scene disposes what its meshes hold at the time; a shape none of them shows is left.
  dispose(): void {
    this.full.dispose();
    this.ring.dispose();
  }
}
