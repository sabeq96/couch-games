// The haze of a steamy bathroom: soft puffs that rise off the rim of the tub.
import { CanvasTexture, Group, SRGBColorSpace, Sprite, SpriteMaterial } from "three";
import { SEA } from "./sea.ts";

const GAP = 6; // m between puffs along the rim
const OUT = 3.5; // m outside the water, so that the sea stays clear to see
const RISE = { seconds: 9, high: 4, thick: 0.34 };

export function createSteam() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const paper = canvas.getContext("2d")!;
  const soft = paper.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, "rgba(255,255,255,1)");
  soft.addColorStop(1, "rgba(255,255,255,0)");
  paper.fillStyle = soft;
  paper.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  const [x, z] = [SEA.width / 2 + OUT, SEA.height / 2 + OUT];
  const places: Array<[number, number]> = [];
  for (let at = -x; at < x; at += GAP) {
    places.push([at, -z], [-at, z]);
  }
  for (let at = -z; at < z; at += GAP) {
    places.push([x, at], [-x, -at]);
  }
  const group = new Group();
  const puffs = places.map(([px, pz], i) => {
    const material = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new Sprite(material);
    sprite.position.set(px, 0, pz);
    sprite.scale.setScalar(10 + ((i * 7) % 5));
    group.add(sprite);
    return { sprite, material, phase: (i * 0.618) % 1 };
  });

  let time = 0;
  const update = (dt: number) => {
    time += dt;
    for (const { sprite, material, phase } of puffs) {
      const k = (time / RISE.seconds + phase) % 1;
      sprite.position.y = 1 + RISE.high * k;
      material.opacity = RISE.thick * Math.sin(Math.PI * k);
    }
  };
  update(0);
  return {
    group,
    update,
    dispose() {
      puffs.forEach((p) => p.material.dispose());
      texture.dispose();
    },
  };
}
