// The cat's paw at its corner: a filling shadow warns, then the paw slides onto the road and back.
import { CircleGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import { SphereGeometry, TorusGeometry } from "three";
import type { BufferGeometry, Material, Scene } from "three";
import catColors from "../assets/cat/colors.json";
import { toyMaterial } from "../look.ts";
import { SHADOW } from "./mesh.ts";
import { CAT } from "./race.ts";
import type { Race } from "./race.ts";
import type { Air } from "./shader.ts";
import { RIM, shade } from "./shader.ts";
import { roadHeight } from "./terrain.ts";
import { FENCE, PAW, offset } from "./track.ts";
import { ease } from "./views.ts";

/** How far to the cat's side of the road the middle of the paw is, out and pulled back (m). */
const OUT = 3.8;
const BACK = FENCE.offset + 6;

export interface CatPaw {
  update(dt: number): void;
  dispose(): void;
}

export function createCatPaw(scene: Scene, race: Race, air: Air): CatPaw {
  const geometries: Array<BufferGeometry> = [];
  const materials: Array<Material> = [];
  const geo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const fur = (color: string) => {
    const m = shade(toyMaterial({ color: new Color(color) }), air, "paw", { light: RIM });
    materials.push(m);
    return m;
  };
  const part = (g: BufferGeometry, m: Material) => {
    const mesh = new Mesh(geo(g), m);
    mesh.castShadow = true;
    mesh.layers.enable(SHADOW.moving);
    return mesh;
  };

  // Built lying across the road: its toes toward −z, its leg back toward the cat at +z.
  const paw = new Group();
  const coat = fur(catColors.fur);
  const pads = fur(catColors.chest);
  const stripes = fur(catColors.stripes);
  const beans = fur(catColors.nose);
  const ball = part(new SphereGeometry(1, 24, 16), coat);
  ball.scale.set(4.6, 1.7, 3.6);
  ball.position.y = 1.6;
  paw.add(ball);
  for (const x of [-3, -1, 1, 3]) {
    const toe = part(new SphereGeometry(1.15, 16, 12), pads);
    toe.position.set(x, 1.2, -3 + Math.abs(x) * 0.28);
    paw.add(toe);
    const bean = part(new SphereGeometry(0.55, 12, 8), beans);
    bean.position.set(x, 2.15, -3.4 + Math.abs(x) * 0.28);
    paw.add(bean);
  }
  const leg = part(new CylinderGeometry(1.7, 1.4, 12, 16).rotateX(Math.PI / 2), coat);
  leg.position.set(0, 2.1, 7);
  paw.add(leg);
  for (const z of [4.5, 7.5, 10.5]) {
    const band = part(new TorusGeometry(1.65 - z * 0.025, 0.3, 8, 24), stripes);
    band.position.set(0, 2.1, z);
    paw.add(band);
  }

  const shadeMat = new MeshBasicMaterial({
    color: "#2a1a14",
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  materials.push(shadeMat);
  const shadow = new Mesh(geo(new CircleGeometry(1, 32).rotateX(-Math.PI / 2)), shadeMat);

  const { pos, heading } = offset(PAW.along, 0);
  const root = new Group();
  root.position.set(pos.x, roadHeight(PAW.along), pos.y);
  // Local +x along the road and +z to its right, turned so +z is the cat's side.
  root.rotation.y = -heading + (PAW.side < 0 ? Math.PI : 0);
  root.add(paw, shadow);
  scene.add(root);

  let reach = BACK;
  paw.position.z = reach;

  return {
    update(dt) {
      const { phase, left } = race.paw;
      reach += ((phase === "out" ? OUT : BACK) - reach) * ease(dt, 0.09);
      paw.position.z = reach;
      paw.position.y = phase === "out" ? 0 : ((reach - OUT) / (BACK - OUT)) * 2.5;
      shadow.visible = phase === "warn";
      if (phase === "warn") {
        const full = 1 - left / CAT.warn;
        shadow.position.set(0, 0.12, OUT);
        shadow.scale.set(5.2 * (0.25 + 0.75 * full), 1, 4.2 * (0.25 + 0.75 * full));
      }
    },
    dispose() {
      scene.remove(root);
      for (const g of geometries) {
        g.dispose();
      }
      for (const m of materials) {
        m.dispose();
      }
    },
  };
}
