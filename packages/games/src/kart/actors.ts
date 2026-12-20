import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { BufferGeometry, Material, Object3D, Scene, Texture } from "three";
import type { Race } from "./race.ts";
import type { TimeOfDay } from "./world.ts";
import { groundHeight } from "./terrain.ts";

export interface Actors {
  /** Moves every mesh to match the race; call once per frame. */
  sync(dt: number): void;
  dispose(): void;
}

const SPIN_TURNS = 2; // visual turns over a full spin-out
const BOX_SIZE = 1.2;

function questionTexture(): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#f2a516";
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = "#fff3c2";
  g.lineWidth = 6;
  g.strokeRect(3, 3, 58, 58);
  g.fillStyle = "#ffffff";
  g.font = "bold 46px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("?", 32, 35);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function mesh(g: BufferGeometry, m: Material, shadow = true): Mesh {
  const out = new Mesh(g, m);
  out.castShadow = shadow;
  return out;
}

/** Headlight beam on the ground: near edge at the bottom, fading and widening toward the top. */
function beamTexture(): Texture {
  const w = 64;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(w, h);
  for (let row = 0; row < h; row++) {
    const far = 1 - row / (h - 1); // 0 at the kart, 1 at the far end
    const half = 0.35 + 0.65 * far; // beam half-width as a fraction of the texture
    for (let col = 0; col < w; col++) {
      const across = Math.abs(col / (w - 1) - 0.5) * 2;
      const side = Math.max(0, 1 - across / half);
      const a = side ** 1.5 * (1 - far) ** 1.2 * Math.min(1, far * 8);
      const i = (row * w + col) * 4;
      img.data.set([255, 236, 190, Math.round(a * 255)], i);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Creates meshes for karts, boxes, traps and rockets in `scene`; `colors[i]` is kart i's colour. */
export function createActors(
  scene: Scene,
  race: Race,
  colors: Array<string>,
  time: TimeOfDay,
): Actors {
  const night = time === "night";
  const geometries: Array<BufferGeometry> = [];
  const materials: Array<Material> = [];
  const geo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const mat = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial(params);
    materials.push(m);
    return m;
  };
  const root = new Group();
  scene.add(root);

  // Karts: forward is local +x, so heading h is rotation.y = -h.
  const bodyGeo = geo(new BoxGeometry(2, 0.5, 1.3));
  const noseGeo = geo(new BoxGeometry(0.6, 0.3, 1));
  const wheelGeo = geo(new CylinderGeometry(0.32, 0.32, 0.3, 10));
  wheelGeo.rotateX(Math.PI / 2);
  const headGeo = geo(new SphereGeometry(0.35, 12, 10));
  const lampGeo = geo(new CircleGeometry(0.14, 10));
  lampGeo.rotateY(Math.PI / 2);
  const shieldGeo = geo(new SphereGeometry(1.7, 20, 14));
  const wheelMat = mat({ color: "#1d1d22", flatShading: true });
  const headMat = mat({ color: "#f3f3f3", roughness: 0.4 });
  const lampMat = mat({
    color: "#fffbe6",
    emissive: "#fff2b0",
    emissiveIntensity: night ? 4 : 0.3,
  });
  const shieldMat = mat({
    color: "#7fdcff",
    emissive: "#3fb8ff",
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  // Night only: a cheap additive light pool ahead of each kart instead of a real spotlight.
  const beamTex = night ? beamTexture() : null;
  let beam: Mesh | null = null;
  if (beamTex) {
    const beamGeo = geo(new PlaneGeometry(6, 10));
    beamGeo.rotateX(-Math.PI / 2); // texture top → -z
    beamGeo.rotateY(-Math.PI / 2); // -z → +x, the kart's forward
    beamGeo.translate(6, 0.1, 0);
    const beamMat = new MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    materials.push(beamMat);
    beam = new Mesh(beamGeo, beamMat);
  }

  const karts = race.karts.map((_, i) => {
    const group = new Group();
    const visual = new Group(); // spins during a spin-out
    const color = colors[i] ?? "#cccccc";
    // At night the paint glows a little so each kart stays readable in the dark.
    const paint = mat({
      color,
      emissive: color,
      emissiveIntensity: night ? 0.35 : 0,
      flatShading: true,
      roughness: 0.5,
    });
    const body = mesh(bodyGeo, paint);
    body.position.y = 0.55;
    const nose = mesh(noseGeo, paint);
    nose.position.set(1.2, 0.45, 0);
    const head = mesh(headGeo, headMat);
    head.position.set(-0.3, 1.15, 0);
    visual.add(body, nose, head);
    for (const [x, z] of [
      [0.7, 0.7],
      [0.7, -0.7],
      [-0.7, 0.7],
      [-0.7, -0.7],
    ]) {
      const wheel = mesh(wheelGeo, wheelMat);
      wheel.position.set(x, 0.32, z);
      visual.add(wheel);
    }
    for (const z of [0.4, -0.4]) {
      const lamp = mesh(lampGeo, lampMat, false);
      lamp.position.set(1.51, 0.5, z);
      visual.add(lamp);
    }
    const shield = mesh(shieldGeo, shieldMat, false);
    shield.position.y = 0.8;
    group.add(visual, shield);
    if (beam) {
      group.add(beam.clone());
    }
    root.add(group);
    return { group, visual, shield };
  });

  // Mystery boxes.
  const boxTex = questionTexture();
  const boxGeo = geo(new BoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE));
  const boxMat = mat({
    map: boxTex,
    emissiveMap: boxTex,
    emissive: "#ffffff",
    emissiveIntensity: night ? 1.2 : 0.15,
  });
  const boxes = race.boxes.map(() => {
    const m = mesh(boxGeo, boxMat);
    root.add(m);
    return m;
  });

  // Traps and rockets, keyed by id.
  const bananaGeo = geo(new TorusGeometry(0.35, 0.13, 6, 10, Math.PI));
  const bananaMat = mat({ color: "#f5d533", flatShading: true });
  const bombGeo = geo(new SphereGeometry(0.45, 14, 10));
  const fuseGeo = geo(new CylinderGeometry(0.05, 0.05, 0.3, 6));
  const bombMat = mat({ color: "#1b1b1f", emissive: "#ff3b1f", emissiveIntensity: 0 });
  const fuseMat = mat({ color: "#c9a26b" });
  const rocketBodyGeo = geo(new CylinderGeometry(0.22, 0.22, 1, 10));
  rocketBodyGeo.rotateZ(-Math.PI / 2); // along +x
  const rocketNoseGeo = geo(new ConeGeometry(0.22, 0.5, 10));
  rocketNoseGeo.rotateZ(-Math.PI / 2);
  rocketNoseGeo.translate(0.75, 0, 0);
  const rocketMat = mat({
    color: "#e0352b",
    emissive: "#ff5a1f",
    emissiveIntensity: night ? 0.8 : 0.1,
  });
  const rocketNoseMat = mat({ color: "#f2f2f2" });

  const makeTrap = (kind: "banana" | "bomb"): Object3D => {
    if (kind === "banana") {
      const banana = mesh(bananaGeo, bananaMat);
      banana.rotation.x = Math.PI / 2;
      banana.position.y = 0.15;
      const g = new Group();
      g.add(banana);
      return g;
    }
    const g = new Group();
    const ball = mesh(bombGeo, bombMat);
    ball.position.y = 0.45;
    const fuse = mesh(fuseGeo, fuseMat);
    fuse.position.y = 0.98;
    g.add(ball, fuse);
    return g;
  };
  const makeRocket = (): Object3D => {
    const g = new Group();
    g.add(mesh(rocketBodyGeo, rocketMat), mesh(rocketNoseGeo, rocketNoseMat));
    return g;
  };

  const traps = new Map<number, Object3D>();
  const rockets = new Map<number, Object3D>();
  /** Adds meshes for new ids and removes meshes whose id is gone. */
  const reconcile = <T extends { id: number }>(
    shown: Map<number, Object3D>,
    live: Array<T>,
    make: (item: T) => Object3D,
  ) => {
    const ids = new Set(live.map((x) => x.id));
    for (const [id, obj] of shown) {
      if (!ids.has(id)) {
        root.remove(obj);
        shown.delete(id);
      }
    }
    for (const x of live) {
      if (!shown.has(x.id)) {
        const obj = make(x);
        root.add(obj);
        shown.set(x.id, obj);
      }
    }
  };

  let clock = 0;
  return {
    sync(dt) {
      clock += dt;
      race.karts.forEach((k, i) => {
        const { group, visual, shield } = karts[i];
        group.position.set(k.pos.x, groundHeight(k.pos.x, k.pos.y), k.pos.y);
        group.rotation.y = -k.heading;
        visual.rotation.y = k.spin * SPIN_TURNS * 2 * Math.PI;
        shield.visible = k.shield > 0;
      });

      race.boxes.forEach((b, i) => {
        const m = boxes[i];
        m.visible = b.respawn === 0;
        m.position.set(b.pos.x, 1 + 0.2 * Math.sin(clock * 2.5 + i), b.pos.y);
        m.rotation.set(0.4, clock * 1.5 + i, 0.3);
      });

      reconcile(traps, race.traps, (t) => makeTrap(t.kind));
      for (const t of race.traps) {
        traps.get(t.id)!.position.set(t.pos.x, groundHeight(t.pos.x, t.pos.y), t.pos.y);
      }
      bombMat.emissiveIntensity = Math.sin(clock * 10) > 0 ? 2 : 0;

      reconcile(rockets, race.rockets, makeRocket);
      for (const r of race.rockets) {
        const obj = rockets.get(r.id)!;
        obj.position.set(r.pos.x, 0.9, r.pos.y);
        obj.rotation.y = -r.heading;
      }
    },
    dispose() {
      scene.remove(root);
      for (const g of geometries) {
        g.dispose();
      }
      for (const m of materials) {
        m.dispose();
      }
      boxTex.dispose();
      beamTex?.dispose();
    },
  };
}
