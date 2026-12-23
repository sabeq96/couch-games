import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { lightOf } from "../home/light.ts";
import { createLights } from "../look.ts";
import { LOOK } from "./look.ts";
import type { Bathroom } from "./look.ts";
import type { PirateMatch } from "./match.ts";
import { join, loadModel, roundScale } from "./models.ts";
import type { Asset } from "./models.ts";
import { BATH, SEA } from "./sea.ts";
import { createSteam } from "./steam.ts";
import { createWater } from "./water.ts";

/** What the islands are, taking turns. `shore` = the part ships bounce off, stretched to a circle. */
export const ISLANDS: Array<{ asset: Asset; shore: string }> = [
  { asset: "sponge_island", shore: "scrub" },
  { asset: "soap_island", shore: "soap" },
];
/** On the floor beside the tub; it never reaches over the water. */
const CAT = { x: 43, z: -14, turn: -0.9, scale: 1.2 };
/** Plugged in round the tub, lit in the evening and at night. */
const NIGHTLIGHTS: Array<[number, number]> = [
  [-41, 5],
  [-24, -25],
  [24, -25],
  [41, 8],
];
const TAP = { scale: 2.1, back: 1.1 }; // m its plinth stands behind the edge of the water
const HANDLES = ["left", "right"].map((side, i) => ({
  parts: [`handle_${side}`, i === 0 ? "cap_hot" : "cap_cold"],
  x: i === 0 ? -0.85 : 0.85,
  z: -0.95,
}));

function roundedRect<T extends Path>(path: T, width: number, height: number, corner: number): T {
  const [x, y] = [width / 2, height / 2];
  path.moveTo(-x + corner, -y);
  path.lineTo(x - corner, -y).quadraticCurveTo(x, -y, x, -y + corner);
  path.lineTo(x, y - corner).quadraticCurveTo(x, y, x - corner, y);
  path.lineTo(-x + corner, y).quadraticCurveTo(-x, y, -x, y - corner);
  path.lineTo(-x, -y + corner).quadraticCurveTo(-x, -y, -x + corner, -y);
  return path;
}

/** The bath with its light, its islands and what is around it. */
export function createWorld(scene: Scene, match: PirateMatch, bathroom: Bathroom) {
  const { islands } = BATH;
  const geometries: Array<BufferGeometry> = [];
  const group = new Group();
  scene.add(group);
  scene.background = new Color(LOOK.around);
  const mesh = (geometry: BufferGeometry, material: MeshStandardMaterial) => {
    geometries.push(geometry);
    const m = new Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const light = lightOf({ time: bathroom.time, weather: "clear" });
  const { sun, sky } = createLights(light);
  sun.position.set(...light.sun.from).multiplyScalar(40);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 32, bottom: -32, far: 90 });
  group.add(sky, sun);

  const water = createWater(LOOK.water, islands);
  const sea = mesh(new PlaneGeometry(SEA.width, SEA.height).rotateX(-Math.PI / 2), water.material);
  sea.castShadow = false;

  const { rim } = LOOK;
  const bevel = 0.2;
  const outline = roundedRect(
    new Shape(),
    SEA.width + 2 * rim.width,
    SEA.height + 2 * rim.width,
    3,
  );
  // The bevel grows into the hole, so the hole is that much bigger.
  outline.holes.push(roundedRect(new Path(), SEA.width + 2 * bevel, SEA.height + 2 * bevel, 0.4));
  const rimMaterial = new MeshStandardMaterial({ color: rim.color, roughness: rim.roughness });
  const edge = mesh(
    new ExtrudeGeometry(outline, {
      depth: rim.height + 1 - bevel,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 4,
    }).rotateX(-Math.PI / 2),
    rimMaterial,
  );
  edge.position.y = -1;
  const tiles = floorTiles();
  const floorMaterial = new MeshStandardMaterial({
    color: LOOK.around,
    map: tiles,
    roughness: 0.6,
  });
  const floor = mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), floorMaterial);
  floor.position.y = -0.6;

  const glow = new MeshBasicMaterial({ color: "#ffd9a0" });
  if (light.lamps > 0) {
    const dome = new SphereGeometry(1.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    geometries.push(dome);
    for (const [x, z] of NIGHTLIGHTS) {
      const shade = new Mesh(dome, glow);
      shade.position.set(x, floor.position.y, z);
      const lamp = new PointLight("#ffb050", light.lamps / 4, 40);
      lamp.position.set(x, 4, z);
      group.add(shade, lamp);
    }
  }
  const steam = bathroom.steam ? createSteam() : null;
  if (steam) {
    group.add(steam.group);
  }

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
  const keys: Array<Mesh> = [];
  let gone = false;
  const load = async () => {
    const parts = await Promise.all(ISLANDS.map(({ asset }) => loadModel(asset)));
    const tap = await loadModel("bath_tap");
    const cat = await loadModel("cat");
    if (gone) {
      return;
    }
    const whole = ISLANDS.map(({ shore }, i) => ({
      geometry: join(parts[i]),
      round: roundScale(parts[i].get(shore)!),
    }));
    islands.forEach(({ pos, radius }, i) => {
      const { geometry, round } = whole[i % whole.length];
      const m = mesh(geometry, material);
      m.position.set(pos.x, 0, pos.y);
      m.scale.set(round.x * radius, ((round.x + round.z) / 2) * radius, round.z * radius);
    });
    const sitting = mesh(join(cat), material);
    sitting.position.set(CAT.x, floor.position.y, CAT.z);
    sitting.rotation.y = CAT.turn;
    sitting.scale.setScalar(CAT.scale);
    // At the side where the current starts, pouring into it.
    const [source] = BATH.current.points;
    const side = Math.sign(source.x);
    const stand = new Group();
    stand.position.set(side * (SEA.width / 2 + TAP.back), 0, source.y);
    stand.rotation.y = (-side * Math.PI) / 2;
    stand.scale.setScalar(TAP.scale);
    group.add(stand);
    stand.add(mesh(join(tap, ["brass", "plinth", "water"]), material));
    for (const { parts: names, x, z } of HANDLES) {
      const handle = mesh(join(tap, names).translate(-x, 0, -z), material);
      handle.position.set(x, 0, z);
      stand.add(handle);
      keys.push(handle);
    }
  };
  load().catch(console.error);

  let time = 0;
  return {
    update(dt: number) {
      time += dt;
      water.time.value = time;
      steam?.update(dt);
      // Someone turns the tap up before a wave comes.
      const turning = match.wave !== null && match.wave.warning > 0;
      keys.forEach((k, i) => (k.rotation.y += turning ? (i === 0 ? 1 : -1) * 4 * dt : 0));
    },
    dispose() {
      gone = true;
      geometries.forEach((g) => g.dispose());
      [water.material, rimMaterial, floorMaterial, material, glow].forEach((m) => m.dispose());
      steam?.dispose();
      tiles.dispose();
      sun.dispose();
    },
  };
}

/** A bathroom floor: square tiles, drawn on the spot. */
function floorTiles(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const paper = canvas.getContext("2d")!;
  paper.fillStyle = "#cfe0dc";
  paper.fillRect(0, 0, 128, 128);
  paper.fillStyle = "#ffffff";
  paper.fillRect(4, 4, 120, 120);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(60, 60);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
