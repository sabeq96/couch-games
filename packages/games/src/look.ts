// How every game is lit and drawn: see DESIGN.md.
import {
  DirectionalLight,
  HemisphereLight,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
} from "three";
import type { MeshStandardMaterialParameters, WebGLRenderer } from "three";
import { LIGHT, ROUGHNESS } from "@couch/theme";

/** Neutral tone mapping and soft shadows. No post-processing goes on top. */
export function setupRenderer(renderer: WebGLRenderer): void {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = LIGHT.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
}

export interface LightOptions {
  sun?: { color?: string; strength?: number };
  sky?: { above?: string; below?: string; strength?: number };
}

/**
 * The warm sun and the sky fill. A setting overrides only what makes it that setting; the game
 * places the sun, sets what its shadow covers and adds both to its scene.
 */
export function createLights({ sun = {}, sky = {} }: LightOptions = {}) {
  const key = new DirectionalLight(sun.color ?? LIGHT.sun, sun.strength ?? LIGHT.sunStrength);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.05;
  const fill = new HemisphereLight(
    sky.above ?? LIGHT.above,
    sky.below ?? LIGHT.below,
    sky.strength ?? LIGHT.skyStrength,
  );
  return { sun: key, sky: fill };
}

/** Matte plastic and painted wood. */
export function toyMaterial(params: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
  return new MeshStandardMaterial({ roughness: ROUGHNESS, metalness: 0, ...params });
}
