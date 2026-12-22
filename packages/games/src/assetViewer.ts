import {
  Box3,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from "three";
import type { LoadedAsset } from "./assetList.ts";
import { createFreeCamera } from "./freeCamera.ts";
import type { FreeCamera } from "./freeCamera.ts";
import { SCALE } from "./stl.ts";

const RADIUS = 5; // every asset is shown this big, however small it is
const FOV = 35;
const FROM = new Vector3(0.6, 0.45, 1).normalize(); // its front faces +z

function stage() {
  const scene = new Scene();
  const sun = new DirectionalLight("#ffffff", 2);
  sun.position.set(3, 6, 4);
  scene.add(new HemisphereLight("#ffffff", "#5a6a6a", 1.6), sun);
  return scene;
}

/** An asset as meshes, centred on the origin and scaled to `RADIUS`. */
function assemble({ parts }: LoadedAsset) {
  const group = new Group();
  const meshes = new Map(
    parts.map((p) => {
      const mesh = new Mesh(p.geometry, new MeshStandardMaterial({ color: p.color }));
      group.add(mesh);
      return [p.name, mesh] as const;
    }),
  );
  const box = new Box3().setFromObject(group);
  const sphere = box.getBoundingSphere(new Sphere());
  const scale = RADIUS / sphere.radius;
  group.scale.setScalar(scale);
  group.position.copy(sphere.center).multiplyScalar(-scale);
  const floor = (box.min.y - sphere.center.y) * scale;
  const dispose = () => {
    for (const mesh of meshes.values()) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  };
  return { group, meshes, scale, floor, dispose };
}

const away = RADIUS / Math.sin((FOV * Math.PI) / 360);

/** Draws still pictures of assets, all with one renderer. */
export function createThumbnailer(size: number) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(size, size, false);
  const camera = new PerspectiveCamera(FOV, 1, 0.5, away * 3);
  camera.position.copy(FROM).multiplyScalar(away);
  camera.lookAt(0, 0, 0);
  const scene = stage();
  return {
    /** A PNG data URL. Disposes the asset's geometries. */
    picture(asset: LoadedAsset): string {
      const model = assemble(asset);
      scene.add(model.group);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL();
      scene.remove(model.group);
      model.dispose();
      return url;
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export interface AssetViewer {
  /** Replaces what is shown, and returns the side of a floor square in mm. */
  show(asset: LoadedAsset): number;
  setVisible(part: string, visible: boolean): void;
  dispose(): void;
}

/** One asset on a floor grid in `container`, to turn and zoom. */
export function createAssetViewer(container: HTMLElement): AssetViewer {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.style.display = "block";
  container.append(renderer.domElement);
  const scene = stage();
  let model: ReturnType<typeof assemble> | null = null;
  let grid: GridHelper | null = null;
  let free: FreeCamera | null = null;

  const clear = () => {
    if (model) {
      scene.remove(model.group);
      model.dispose();
    }
    if (grid) {
      scene.remove(grid);
      grid.dispose();
    }
    free?.dispose();
  };
  const fit = () => {
    const { clientWidth: width, clientHeight: height } = container;
    renderer.setSize(width, height);
    if (free && width && height) {
      free.camera.aspect = width / height;
      free.camera.updateProjectionMatrix();
    }
  };
  const resize = new ResizeObserver(fit);
  resize.observe(container);
  renderer.setAnimationLoop(() => {
    if (free) {
      free.update();
      renderer.render(scene, free.camera);
    }
  });

  return {
    show(asset) {
      clear();
      model = assemble(asset);
      // The smallest of 1, 10, 100... mm that keeps the floor to 20 squares across.
      const widest = Math.max(asset.size.x, asset.size.y);
      const cell = 10 ** Math.max(0, Math.ceil(Math.log10(widest / 10)));
      const side = cell * SCALE * model.scale;
      const squares = Math.ceil((RADIUS * 3) / side / 2) * 2;
      grid = new GridHelper(squares * side, squares, "#8aa9a0", "#4d6f69");
      grid.position.y = model.floor;
      scene.add(model.group, grid);
      free = createFreeCamera(renderer.domElement, {
        from: FROM.clone().multiplyScalar(away * 1.15),
        fov: FOV,
        nearest: RADIUS * 0.5,
        farthest: away * 3,
      });
      fit();
      return cell;
    },
    setVisible(part, visible) {
      const mesh = model?.meshes.get(part);
      if (mesh) {
        mesh.visible = visible;
      }
    },
    dispose() {
      resize.disconnect();
      renderer.setAnimationLoop(null);
      clear();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
