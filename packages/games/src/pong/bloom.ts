import type { RenderContext, RenderHook } from "@couch/engine";
import { ACESFilmicToneMapping, Color, FogExp2, Vector2 } from "three";
import type { BufferGeometry, Material, Object3D } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { Arena } from "./scripts/Arena.ts";
import { CourtCamera } from "./scripts/CourtCamera.ts";

const BACKGROUND = "#05050C";
const BLOOM = { strength: 0.95, radius: 0.55, threshold: 0.18, pointBoost: 0.8 };

function drawable(
  o: Object3D,
): o is Object3D & { geometry: BufferGeometry; material: Material | Array<Material> } {
  return "geometry" in o && "material" in o;
}

/**
 * Pong's render hook: the neon look. Draws from the `CourtCamera` (fitted on every resize) through
 * a bloom pass that flares up with the arena's glow after a point, into a dark fog.
 */
export function bloom({ renderer, scene, world }: RenderContext): RenderHook {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene.background = new Color(BACKGROUND);
  scene.fog = new FogExp2(BACKGROUND, 0.07);

  const court = world.first(CourtCamera);
  const arena = world.first(Arena);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, court.camera));
  const pass = new UnrealBloomPass(
    new Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(pass);
  composer.addPass(new OutputPass());

  return {
    resize(width, height) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      court.fit(width, height);
    },
    render(dt) {
      pass.strength = BLOOM.strength + BLOOM.pointBoost * arena.pointGlow;
      composer.render(dt);
    },
    dispose() {
      const materials = new Set<Material>();
      scene.traverse((o) => {
        if (drawable(o)) {
          o.geometry.dispose();
          for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
            materials.add(material);
          }
        }
      });
      for (const material of materials) {
        material.dispose();
      }
      composer.dispose();
    },
  };
}
