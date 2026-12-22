import {
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { BufferGeometry, Material, Scene } from "three";
import { FONT, PALETTE } from "@couch/theme";
import { BALL, landing } from "./ball.ts";
import type { Vec3 } from "./ball.ts";
import { CRAB } from "./crab.ts";
import { drawnBall, drawnPlayer } from "./drawn.ts";
import type { VolleyMatch } from "./match.ts";
import { PLAYER } from "./player.ts";
import { toyMaterial } from "../look.ts";

const BODY = 0.35; // m, radius of a player
const RING = { inner: 0.45, outer: 0.62 };
const MARK = { inner: 0.36, outer: 0.52 };
/** m above the sand, so that flat things do not flicker: lines, shadows, rings. */
const FLOOR = { shadow: 0.03, ring: 0.04 };
const TAG = { wide: 2.4, tall: 0.6, above: 0.45, pixels: 128 };

const UP = new Vector3(0, 1, 0);
const BALLS = { ball: PALETTE.cream, balloon: PALETTE.blush, coconut: PALETTE.wood };

/** A name in the player's colour that always faces the camera. */
function nameTag(name: string, color: string): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = (TAG.pixels * TAG.wide) / TAG.tall;
  canvas.height = TAG.pixels;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const write = () => {
    const g = canvas.getContext("2d")!;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.font = `900 ${TAG.pixels * 0.66}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = TAG.pixels * 0.18;
    g.strokeStyle = PALETTE.wood;
    g.fillStyle = color;
    const [x, y, most] = [canvas.width / 2, canvas.height / 2, canvas.width - g.lineWidth];
    g.strokeText(name, x, y, most);
    g.fillText(name, x, y, most);
    texture.needsUpdate = true;
  };
  write();
  // Written again once the bundled font is there.
  void document.fonts.ready.then(write);
  const material = new SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false });
  const sprite = new Sprite(material);
  sprite.scale.set(TAG.wide, TAG.tall, 1);
  return sprite;
}

/** A flat shape lying on the sand. */
function decal(
  geometry: CircleGeometry | RingGeometry,
  color: string,
  opacity: number,
): Mesh<BufferGeometry, MeshBasicMaterial> {
  const material = new MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export interface PlayersView {
  update(): void;
  dispose(): void;
}

/** A flat shell with two claws, as wide as what trips. */
function crabShape(keep: (mesh: Mesh<BufferGeometry, Material>) => void): Group {
  const crab = new Group();
  const part = (size: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(new SphereGeometry(size, 16, 12), toyMaterial({ color: PALETTE.brick }));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    keep(mesh);
    crab.add(mesh);
    return mesh;
  };
  part(CRAB.radius * 0.6, 0, CRAB.radius * 0.3, 0).scale.y = 0.5;
  for (const side of [-1, 1]) {
    part(CRAB.radius * 0.25, side * CRAB.radius * 0.7, CRAB.radius * 0.35, CRAB.radius * 0.4);
  }
  return crab;
}

/**
 * The players (capsules with a floor ring and their name), the ball, the shadow straight under each
 * of them, the ring where the ball will come down, and the crab.
 */
export function createPlayers(
  scene: Scene,
  match: VolleyMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
): PlayersView {
  const group = new Group();
  scene.add(group);
  const who = new Map(entrants.map((e) => [e.id, e]));
  /** Geometries, materials and textures to free. */
  const parts: Array<{ dispose(): void }> = [];
  const keep = <G extends BufferGeometry, M extends Material>(mesh: Mesh<G, M>): Mesh<G, M> => {
    parts.push(mesh.geometry, mesh.material);
    return mesh;
  };

  const players = match.players.map((p) => {
    const { name, color } = who.get(p.id)!;
    const body = keep(
      new Mesh(new CapsuleGeometry(BODY, PLAYER.height - 2 * BODY, 8, 20), toyMaterial({ color })),
    );
    body.castShadow = true;
    const shadow = keep(decal(new CircleGeometry(BODY, 24), PALETTE.wood, 0.3));
    const ring = keep(decal(new RingGeometry(RING.inner, RING.outer, 32), color, 1));
    const tag = nameTag(name, color);
    // All sprites share one geometry, which is not ours to free.
    parts.push(tag.material, tag.material.map!);
    group.add(body, shadow, ring, tag);
    return { body, shadow, ring, tag };
  });

  const ball = keep(
    new Mesh(new SphereGeometry(BALL.radius, 24, 16), toyMaterial({ color: PALETTE.cream })),
  );
  ball.castShadow = true;
  const ballShadow = keep(decal(new CircleGeometry(BALL.radius, 24), PALETTE.wood, 0.45));
  const mark = keep(decal(new RingGeometry(MARK.inner, MARK.outer, 32), PALETTE.brick, 0.9));
  const crab = crabShape(keep);
  group.add(ball, ballShadow, mark, crab);

  const at: Vec3 = { x: 0, y: 0, z: 0 };
  const way = new Vector3();

  return {
    update() {
      players.forEach(({ body, shadow, ring, tag }, i) => {
        const { x, y, z } = drawnPlayer(match, i, at);
        const { mode, heading } = match.players[i];
        // Diving or on the sand, they lie along the way they went.
        const flat = mode === "dive" || mode === "down";
        body.position.set(x, y + (flat ? BODY : PLAYER.height / 2), z);
        if (flat) {
          body.quaternion.setFromUnitVectors(UP, way.set(heading.x, 0, heading.z));
        } else {
          body.quaternion.identity();
        }
        shadow.position.set(x, FLOOR.shadow, z);
        ring.position.set(x, FLOOR.ring, z);
        tag.position.set(x, y + PLAYER.height + TAG.above, z);
      });
      const { x, y, z } = drawnBall(match, at);
      ball.position.set(x, y, z);
      ball.material.color.set(BALLS[match.kind]);
      crab.position.set(match.crab.pos.x, 0, match.crab.pos.z);
      ballShadow.position.set(x, FLOOR.shadow, z);
      mark.visible = match.phase === "rally";
      if (mark.visible) {
        const to = landing(match.ball);
        mark.position.set(to.x, FLOOR.ring, to.z);
      }
    },
    dispose() {
      scene.remove(group);
      for (const part of parts) {
        part.dispose();
      }
    },
  };
}
