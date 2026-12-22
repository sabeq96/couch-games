import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PCFShadowMap,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import type { PerspectiveCamera, Scene } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { CopyShader } from "three/addons/shaders/CopyShader.js";
import type { Rect } from "./views.ts";

/** Only very bright colours glow: lamps, windows, flames and the sun, never paint or snow. */
const BLOOM = { strength: 0.35, radius: 0.5, threshold: 1.6 };
const EXPOSURE = 1.05;

/** One camera and the part of the screen it draws into. */
export interface View {
  camera: PerspectiveCamera;
  rect: Rect;
  /** Runs right before this view is drawn. */
  before?: () => void;
}

/** Draws all views into one picture before the glow, so it costs the same for 1 and 4 players. */
class ViewsPass extends Pass {
  views: ReadonlyArray<View> = [];
  private scene: Scene;
  private size: () => { height: number; ratio: number };
  private copyMaterial = new ShaderMaterial(CopyShader);
  private copy = new FullScreenQuad(this.copyMaterial);
  /** Smooths the edges here, once; blending the glow into smoothed pixels would cost far more. */
  readonly target: WebGLRenderTarget;

  constructor(scene: Scene, samples: number, size: () => { height: number; ratio: number }) {
    super();
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples });
    this.scene = scene;
    this.size = size;
    this.needsSwap = false;
  }

  override render(renderer: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget) {
    const { height, ratio } = this.size();
    const { target } = this;
    target.scissorTest = true;
    for (const { camera, rect, before } of this.views) {
      before?.();
      // `rect` counts from the top; WebGL counts from the bottom.
      target.viewport.set(rect.x, height - rect.y - rect.h, rect.w, rect.h);
      target.viewport.multiplyScalar(ratio).round();
      target.scissor.copy(target.viewport);
      renderer.setRenderTarget(target);
      renderer.render(this.scene, camera);
    }
    renderer.setRenderTarget(read);
    this.copyMaterial.uniforms.tDiffuse.value = target.texture;
    this.copy.render(renderer);
  }

  override setSize(width: number, height: number) {
    this.target.setSize(width, height);
  }

  override dispose() {
    this.target.dispose();
    this.copyMaterial.dispose();
    this.copy.dispose();
  }
}

export interface Picture {
  renderer: WebGLRenderer;
  resize(width: number, height: number): void;
  /** Readies every shader and the shadows of the still world, so the first frames do not stutter. */
  prepare(camera: PerspectiveCamera): void;
  draw(views: ReadonlyArray<View>): void;
  dispose(): void;
}

/** A canvas in `container` that shows `scene` from several cameras, with glow and film-like colours. */
export function createPicture(container: HTMLElement, scene: Scene): Picture {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  // The composer smooths the edges, not the canvas.
  const renderer = new WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // One shadow pass per frame, shared by every view.
  renderer.shadowMap.autoUpdate = false;

  let height = 1;
  const ratio = renderer.getPixelRatio();
  const plain = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const composer = new EffectComposer(renderer, plain);
  // Finer pixels need less smoothing.
  const views = new ViewsPass(scene, ratio > 1 ? 2 : 4, () => ({ height, ratio }));
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  const passes = [views, bloom, new OutputPass()];
  passes.forEach((pass) => composer.addPass(pass));

  return {
    renderer,
    resize(w, h) {
      height = Math.max(1, h);
      renderer.setSize(Math.max(1, w), height, false);
      composer.setPixelRatio(ratio);
      composer.setSize(Math.max(1, w), height);
      // Glow is soft anyway: half the size looks the same at a quarter of the work.
      bloom.setSize((w * ratio) / 2, (height * ratio) / 2);
    },
    prepare(camera) {
      renderer.setRenderTarget(views.target); // shaders differ per kind of target
      renderer.compile(scene, camera);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    },
    draw(list) {
      views.views = list;
      renderer.shadowMap.needsUpdate = true;
      composer.render();
    },
    dispose() {
      passes.forEach((pass) => pass.dispose());
      bloom.materialHighPassFilter.dispose(); // three forgets this one
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
