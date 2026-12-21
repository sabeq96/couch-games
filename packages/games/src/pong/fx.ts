import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  SphereGeometry,
} from "three";
import type { Scene, Vector3 } from "three";

// Effects drawn additively: a colour fades out by going dark, so no per-particle opacity is needed.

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

// A burst of glowing sparks that fly out on the court plane and fade.
export class Sparks {
  private positions = new Float32Array(SPARK.capacity * 3);
  private colors = new Float32Array(SPARK.capacity * 3);
  private velocities = new Float32Array(SPARK.capacity * 3);
  private base = new Float32Array(SPARK.capacity * 3);
  private life = new Float32Array(SPARK.capacity);
  private next = 0;
  private geometry = new BufferGeometry();
  private texture = dotTexture();

  constructor(scene: Scene) {
    this.geometry.setAttribute("position", new BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("color", new BufferAttribute(this.colors, 3));
    const points = new Points(
      this.geometry,
      new PointsMaterial({
        size: SPARK.size,
        map: this.texture,
        vertexColors: true,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    points.frustumCulled = false;
    scene.add(points);
  }

  emit(at: Vector3, color: Color, count: number): void {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % SPARK.capacity;
      const angle = Math.random() * Math.PI * 2;
      const speed = SPARK.minSpeed + Math.random() * (SPARK.maxSpeed - SPARK.minSpeed);
      this.positions.set([at.x, at.y, at.z], i * 3);
      this.velocities.set(
        [Math.cos(angle) * speed, Math.random() * 1.5, Math.sin(angle) * speed],
        i * 3,
      );
      this.base.set([color.r * 3, color.g * 3, color.b * 3], i * 3);
      this.life[i] = SPARK.life * (0.6 + 0.4 * Math.random());
    }
  }

  // The scene disposes the geometry and material; the texture is the sparks' own.
  dispose(): void {
    this.texture.dispose();
  }

  update(dt: number): void {
    const damp = Math.exp(-SPARK.drag * dt);
    for (let i = 0; i < SPARK.capacity; i++) {
      this.life[i] = Math.max(0, this.life[i] - dt);
      const t = this.life[i] / SPARK.life;
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        this.velocities[j] *= damp;
        this.positions[j] += this.velocities[j] * dt;
        this.colors[j] = this.base[j] * t;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

// The ball's trail: shrinking, fading spheres along its recent path.
export class Trail {
  readonly points: Array<Vector3> = [];
  color = new Color();
  private mesh: InstancedMesh;
  private matrix = new Matrix4();
  private tint = new Color();
  private capacity: number;

  constructor(scene: Scene, radius: number, capacity: number) {
    this.capacity = capacity;
    this.mesh = new InstancedMesh(
      new SphereGeometry(radius, 12, 8),
      new MeshBasicMaterial({ blending: AdditiveBlending, transparent: true, depthWrite: false }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.render();
  }

  render(): void {
    const n = this.points.length;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.points[i];
      const t = p ? (i + 1) / (n + 1) : 0; // older points are smaller and darker
      this.matrix.makeScale(t, t, t);
      if (p) {
        this.matrix.setPosition(p);
      }
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.setColorAt(i, this.tint.copy(this.color).multiplyScalar(1.4 * t));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }
}
