import { Box3, Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderer } from "three";
import { mergeModel } from "../home/model.ts";
import { createLights, setupRenderer, toyMaterial } from "../look.ts";
import { KINDS } from "./config.ts";
import type { Kind } from "./config.ts";
import { MODELS } from "./models.ts";
import { PIECE } from "./pieces.ts";

const SIZE = 160; // px, sharp on a 4K TV

/** Pictures of the units in each of `colors`, as image addresses by colour and kind. */
export function drawPortraits(
  colors: ReadonlyArray<string>,
): Map<string, Partial<Record<Kind, string>>> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(SIZE, SIZE, false);
  setupRenderer(renderer);
  const scene = new Scene();
  const { sun, sky } = createLights();
  sun.position.set(3, 6, 6);
  scene.add(sun, sky);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  const material = toyMaterial({ vertexColors: true, flatShading: true });
  const middle = new Vector3();
  const size = new Vector3();
  const pictures = new Map(
    colors.map((color) => {
      const mine: Partial<Record<Kind, string>> = {};
      for (const kind of KINDS) {
        const mesh = new Mesh(mergeModel(MODELS.get(PIECE[kind]), { team: color }), material);
        mesh.rotation.y = 0.6;
        const box = new Box3().setFromObject(mesh);
        box.getCenter(middle);
        const half = (Math.max(...box.getSize(size).toArray()) / 2) * 1.02;
        Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
        camera.updateProjectionMatrix();
        camera.position.copy(middle).add(new Vector3(0, 5, 10));
        camera.lookAt(middle);
        scene.add(mesh);
        renderer.render(scene, camera);
        mine[kind] = renderer.domElement.toDataURL();
        scene.remove(mesh);
        mesh.geometry.dispose();
      }
      return [color, mine] as const;
    }),
  );
  material.dispose();
  sun.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
