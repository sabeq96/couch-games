import {
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
} from "three";
import type { BufferGeometry, Scene } from "three";
import { LOOKS } from "./look.ts";
import type { PirateMatch } from "./match.ts";
import { join, loadModel, roundScale } from "./models.ts";
import type { Asset } from "./models.ts";
import { LAYOUTS, SEA } from "./sea.ts";
import type { LayoutId } from "./sea.ts";
import { createWater } from "./water.ts";

/**
 * What the islands of a setting are, taking turns. `shore` = the part ships bounce off, which is
 * stretched to a circle; `rider` = parts on top that must not be stretched with it.
 */
export const ISLANDS: Record<
  LayoutId,
  Array<{ asset: Asset; shore: string; rider?: Array<string> }>
> = {
  bath: [
    { asset: "sponge_island", shore: "scrub", rider: ["duck", "beak", "eyes", "ring"] },
    { asset: "soap_island", shore: "soap" },
  ],
  tropic: [
    { asset: "palm_island", shore: "wet_sand" },
    { asset: "rock_island", shore: "base" },
  ],
  arctic: [{ asset: "ice_floe", shore: "band" }],
};

const TAP = { scale: 1.7, back: 0.9 }; // m its plinth stands behind the edge of the water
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

/** The sea of a setting with its light, its islands and what is around it. */
export function createWorld(scene: Scene, match: PirateMatch, setting: LayoutId) {
  const look = LOOKS[setting];
  const { islands } = LAYOUTS[setting];
  const geometries: Array<BufferGeometry> = [];
  const group = new Group();
  scene.add(group);
  scene.background = new Color(look.around);
  const mesh = (geometry: BufferGeometry, material: MeshStandardMaterial) => {
    geometries.push(geometry);
    const m = new Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const sun = new DirectionalLight(look.sun.color, look.sun.strength);
  sun.position.set(...look.sun.from);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -33, right: 33, top: 24, bottom: -24, far: 90 });
  group.add(new HemisphereLight(look.sky.above, look.sky.below, look.sky.strength), sun);

  const water = createWater(look.water, islands);
  const sea = mesh(new PlaneGeometry(SEA.width, SEA.height).rotateX(-Math.PI / 2), water.material);
  sea.castShadow = false;

  const { rim } = look;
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
  const floorMaterial = new MeshStandardMaterial({ color: look.around, roughness: 0.6 });
  let tiles: CanvasTexture | null = null;
  if (setting === "bath") {
    tiles = floorTiles();
    floorMaterial.map = tiles;
  }
  const floor = mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), floorMaterial);
  floor.position.y = -0.6;

  if (setting === "arctic") {
    const mound = new SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < 26; i++) {
      const m = mesh(mound, rimMaterial);
      const side = i % 2 === 0 ? -1 : 1;
      const size = 1.6 + ((i * 7) % 5) * 0.7;
      const along = ((i * 37) % 80) - 40;
      m.position.set(along, rim.height, side * (SEA.height / 2 + size + 1 + ((i * 3) % 4)));
      m.scale.set(size * 1.5, size * 0.45, size);
    }
  }

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
  const keys: Array<Mesh> = [];
  let gone = false;
  const load = async () => {
    const kinds = ISLANDS[setting];
    const parts = await Promise.all(kinds.map(({ asset }) => loadModel(asset)));
    const tap = setting === "bath" ? await loadModel("bath_tap") : null;
    if (gone) {
      return;
    }
    const whole = kinds.map(({ shore, rider = [] }, i) => ({
      geometry: join(
        parts[i],
        [...parts[i].keys()].filter((name) => !rider.includes(name)),
      ),
      rider: rider.length > 0 ? join(parts[i], rider) : null,
      round: roundScale(parts[i].get(shore)!),
    }));
    islands.forEach(({ pos, radius }, i) => {
      const { geometry, rider, round } = whole[i % whole.length];
      const size = ((round.x + round.z) / 2) * radius;
      const m = mesh(geometry, material);
      m.position.set(pos.x, 0, pos.y);
      m.scale.set(round.x * radius, size, round.z * radius);
      if (rider) {
        const r = mesh(rider, material);
        r.position.copy(m.position);
        r.scale.setScalar(size);
      }
    });
    if (setting === "tropic") {
      for (const [x, z, size] of [
        [-25, -20, 2.4],
        [27, -19.5, 2],
        [36, 2, 2.6],
        [-36, 8, 2.6],
      ]) {
        const m = mesh(whole[0].geometry, material);
        m.position.set(x, -0.5, z);
        m.scale.setScalar(size / 2);
        m.rotation.y = x;
      }
    }
    if (tap) {
      const stand = new Group();
      stand.position.set(LAYOUTS.bath.current.points[0].x, 0, -SEA.height / 2 + TAP.back - 0.95);
      stand.scale.setScalar(TAP.scale);
      group.add(stand);
      stand.add(mesh(join(tap, ["brass", "plinth", "water"]), material));
      for (const { parts: names, x, z } of HANDLES) {
        const handle = mesh(join(tap, names).translate(-x, 0, -z), material);
        handle.position.set(x, 0, z);
        stand.add(handle);
        keys.push(handle);
      }
    }
  };
  load().catch(console.error);

  let time = 0;
  return {
    update(dt: number) {
      time += dt;
      water.time.value = time;
      // Someone turns the tap up before a wave comes.
      const turning = match.wave !== null && match.wave.warning > 0;
      keys.forEach((k, i) => (k.rotation.y += turning ? (i === 0 ? 1 : -1) * 4 * dt : 0));
    },
    dispose() {
      gone = true;
      geometries.forEach((g) => g.dispose());
      [water.material, rimMaterial, floorMaterial, material].forEach((m) => m.dispose());
      tiles?.dispose();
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
