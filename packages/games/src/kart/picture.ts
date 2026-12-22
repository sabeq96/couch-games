import { WebGLRenderer } from "three";
import type { PerspectiveCamera, Scene } from "three";
import { setupRenderer } from "../look.ts";
import type { Rect } from "./views.ts";

/** One camera and the part of the screen it draws into. */
export interface View {
  camera: PerspectiveCamera;
  rect: Rect;
  /** Runs right before this view is drawn. */
  before?: () => void;
}

export interface Picture {
  renderer: WebGLRenderer;
  resize(width: number, height: number): void;
  /** Readies every shader and the shadows of the still world, so the first frames do not stutter. */
  prepare(camera: PerspectiveCamera): void;
  draw(views: ReadonlyArray<View>): void;
  dispose(): void;
}

/** A canvas in `container` that shows `scene` from several cameras. */
export function createPicture(container: HTMLElement, scene: Scene): Picture {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  setupRenderer(renderer);
  // One shadow pass per frame, shared by every view.
  renderer.shadowMap.autoUpdate = false;

  let height = 1;

  return {
    renderer,
    resize(w, h) {
      height = Math.max(1, h);
      renderer.setSize(Math.max(1, w), height, false);
    },
    prepare(camera) {
      renderer.compile(scene, camera);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
    },
    draw(views) {
      renderer.shadowMap.needsUpdate = true;
      renderer.setScissorTest(true);
      for (const { camera, rect, before } of views) {
        before?.();
        // `rect` counts from the top; WebGL counts from the bottom.
        renderer.setViewport(rect.x, height - rect.y - rect.h, rect.w, rect.h);
        renderer.setScissor(rect.x, height - rect.y - rect.h, rect.w, rect.h);
        renderer.render(scene, camera);
      }
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
