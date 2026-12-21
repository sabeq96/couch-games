import { buildScene } from "@couch/engine";
import type { SceneFile, SceneNode, ScriptRegistry, Vec3 } from "@couch/engine";
import {
  MathUtils,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  WebGLRenderer,
} from "three";
import type { Material, Mesh, Object3D } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import type { NodePath } from "./doc.ts";

export type TransformMode = "translate" | "rotate" | "scale";

export interface Transform {
  position: Vec3;
  rotation: Vec3; // degrees
  scale: Vec3;
}

export interface ViewportEvents {
  select(path: NodePath | null): void;
  transform(path: NodePath, transform: Transform): void;
}

function pathOf(object: Object3D): NodePath | undefined {
  // Only `tagPaths` sets `userData.path`, always to a NodePath.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return object.userData.path as NodePath | undefined;
}

/**
 * Sets `userData.path` on each built node. A node's scene children are its last
 * children: `build()` runs before they are added, so what it adds comes first.
 */
export function tagPaths(parent: Object3D, nodes: Array<SceneNode>, path: NodePath = []): void {
  const built = parent.children.slice(parent.children.length - nodes.length);
  nodes.forEach((spec, i) => {
    const node = built[i];
    node.userData.path = [...path, i];
    tagPaths(node, spec.children ?? [], [...path, i]);
  });
}

/** The tagged node at `path` under `root`. */
function findNode(root: Object3D, path: NodePath): Object3D | undefined {
  const key = path.join("/");
  let found: Object3D | undefined;
  root.traverse((o) => {
    if (pathOf(o)?.join("/") === key) {
      found = o;
    }
  });
  return found;
}

function isShown(object: Object3D): boolean {
  for (let o: Object3D | null = object; o !== null; o = o.parent) {
    if (!o.visible) {
      return false;
    }
  }
  return true;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

function dispose(root: Object3D): void {
  root.traverse((o) => {
    if ("geometry" in o && "material" in o) {
      // Meshes, lines and points: each carries a geometry and its material(s).
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const mesh = o as Mesh;
      mesh.geometry.dispose();
      const materials: Array<Material> = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of materials) {
        m.dispose();
      }
    }
  });
}

/** The editor's 3D view: draws a scene through its scripts' `build()`, picks and moves nodes. */
export class Viewport {
  private renderer = new WebGLRenderer({ antialias: true });
  private scene = new Scene();
  private camera = new PerspectiveCamera(50, 1, 0.1, 500);
  private orbit: OrbitControls;
  private gizmo: TransformControls;
  private root: Object3D | undefined;
  private frame = 0;
  private resizer: ResizeObserver;
  private down = new Vector2();

  constructor(
    private container: HTMLElement,
    private events: ViewportEvents,
  ) {
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.append(this.renderer.domElement);
    this.camera.position.set(0, 7, 7);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.gizmo.addEventListener("dragging-changed", (e) => {
      this.orbit.enabled = !e.value;
    });
    this.gizmo.addEventListener("mouseUp", () => this.emitTransform());
    this.scene.add(this.gizmo.getHelper());

    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (e) => this.down.set(e.clientX, e.clientY));
    canvas.addEventListener("pointerup", (e) => this.pick(e));

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(container);
    this.resize();
    const loop = () => {
      this.orbit.update();
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(loop);
    };
    loop();
  }

  /** Rebuilds the view from `scene` (already parsed) and puts the handles on `selected`. */
  show(scene: SceneFile, scripts: ScriptRegistry, selected: NodePath | null): void {
    this.gizmo.detach();
    if (this.root !== undefined) {
      this.scene.remove(this.root);
      dispose(this.root);
    }
    this.root = buildScene(scene, scripts).root;
    tagPaths(this.root, scene.nodes);
    this.scene.add(this.root);
    this.select(selected);
  }

  select(path: NodePath | null): void {
    const node = path && this.root ? findNode(this.root, path) : undefined;
    if (node === undefined) {
      this.gizmo.detach();
    } else {
      this.gizmo.attach(node);
    }
  }

  setMode(mode: TransformMode): void {
    this.gizmo.setMode(mode);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    this.gizmo.dispose();
    this.orbit.dispose();
    if (this.root !== undefined) {
      dispose(this.root);
    }
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (w === 0 || h === 0) {
      return;
    }
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** A click (not an orbit drag) selects the nearest tagged node under the pointer. */
  private pick(e: PointerEvent): void {
    const moved = this.down.distanceTo(new Vector2(e.clientX, e.clientY)) > 4;
    // `axis` is set while the pointer is over a handle.
    if (this.root === undefined || moved || this.gizmo.axis !== null) {
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new Raycaster();
    ray.setFromCamera(ndc, this.camera);
    // Meshes only: grids, lines and particles would catch clicks meant for what's behind them.
    const hit = ray
      .intersectObject(this.root)
      .find((h) => "isMesh" in h.object && h.object.isMesh === true && isShown(h.object));
    let path: NodePath | null = null;
    for (let o: Object3D | null = hit?.object ?? null; o !== null; o = o.parent) {
      const p = pathOf(o);
      if (p !== undefined) {
        path = p;
        break;
      }
    }
    this.events.select(path);
  }

  private emitTransform(): void {
    const node = this.gizmo.object;
    const path = node ? pathOf(node) : undefined;
    if (node === undefined || path === undefined) {
      return;
    }
    const { position: p, rotation: r, scale: s } = node;
    const deg = (v: number) => round(MathUtils.radToDeg(v));
    this.events.transform(path, {
      position: [round(p.x), round(p.y), round(p.z)],
      rotation: [deg(r.x), deg(r.y), deg(r.z)],
      scale: [round(s.x), round(s.y), round(s.z)],
    });
  }
}
