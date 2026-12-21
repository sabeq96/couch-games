import { Script } from "@couch/engine";
import { CanvasTexture, PointLight, Sprite, SpriteMaterial } from "three";
import type { Mesh, MeshBasicMaterial, Object3D } from "three";
import { KIND_STYLE, WHITE, basicMaterial, meshNamed } from "../look.ts";
import type { PowerUpKind } from "../powerups.ts";
import { KINDS, POWERUP } from "../powerups.ts";
import { S, fromWorldX, fromWorldZ, toWorldX, toWorldZ } from "../rules.ts";

const FADE = 2; // s an uncollected power-up takes to fade out at the end of its life
const RADIUS = POWERUP.radius * S;

function symbolTexture(kind: PowerUpKind): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = WHITE;
    ctx.shadowColor = WHITE;
    ctx.shadowBlur = 12;
    ctx.font = "bold 72px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(KIND_STYLE[kind].symbol, 64, 68);
  }
  return new CanvasTexture(canvas);
}

/**
 * The court's one power-up, in field units over the node's world x/z. Inactive until spawned.
 * Drawn as a dark puck with a glowing rim and its kind's symbol floating above.
 */
export class PowerUp extends Script {
  kind: PowerUpKind = "speed";
  age = 0; // s since it appeared
  active = false;

  #body!: Object3D; // the puck and its rim, placed in the scene
  #puckMaterial!: MeshBasicMaterial;
  #rimMaterial!: MeshBasicMaterial;
  #rim!: Mesh;
  #symbolMaterial = new SpriteMaterial({ transparent: true, depthWrite: false });
  #symbol = new Sprite(this.#symbolMaterial);
  // Lights stay in the scene at zero intensity when unused: adding or removing one recompiles shaders.
  #light = new PointLight(WHITE, 0, 1.6, 1.2);
  #symbols = new Map<PowerUpKind, CanvasTexture>();

  get x(): number {
    return fromWorldX(this.node.position.x);
  }
  set x(x: number) {
    this.node.position.x = toWorldX(x);
  }
  get y(): number {
    return fromWorldZ(this.node.position.z);
  }
  set y(y: number) {
    this.node.position.z = toWorldZ(y);
  }

  build() {
    const body = this.node.getObjectByName("Body");
    if (body === undefined) {
      throw new Error(`Node "${this.node.name}" has no "Body"`);
    }
    this.#body = body;
    this.#puckMaterial = basicMaterial(meshNamed(this.node, "Puck"));
    this.#rim = meshNamed(this.node, "Rim");
    this.#rimMaterial = basicMaterial(this.#rim);
    this.#symbol.scale.setScalar(RADIUS * 2.2);
    this.#symbol.position.y = 0.32;
    this.#body.add(this.#symbol);
    this.#light.position.y = 0.3;
    this.node.add(this.#light);
  }

  ready() {
    this.#rimMaterial.color.multiplyScalar(1.2);
    // Symbols are drawn on a canvas, so only with a page to draw on (not in headless tests).
    if (this.world.container !== undefined) {
      for (const kind of KINDS) {
        this.#symbols.set(kind, symbolTexture(kind));
      }
    }
  }

  update() {
    this.#body.visible = this.active;
    this.#light.intensity = 0;
    if (!this.active) {
      return;
    }
    const opacity = Math.min(1, (POWERUP.lifetime - this.age) / FADE);
    this.#symbolMaterial.map = this.#symbols.get(this.kind) ?? null;
    this.#puckMaterial.opacity = this.#rimMaterial.opacity = this.#symbolMaterial.opacity = opacity;
    this.#light.intensity = 0.8 * opacity;
    this.#body.scale.setScalar(1 + 0.08 * Math.sin(this.age * 4));
    this.#symbol.position.y = 0.32 + 0.05 * Math.sin(this.age * 3);
    this.#rim.rotation.z = this.age * 2;
  }

  destroy() {
    for (const texture of this.#symbols.values()) {
      texture.dispose();
    }
  }
}
