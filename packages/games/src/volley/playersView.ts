import {
  BackSide,
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from "three";
import type { BufferGeometry, Material, Scene } from "three";
import { FONT, PALETTE } from "@couch/theme";
import { BALL, landing } from "./ball.ts";
import type { Vec3 } from "./ball.ts";
import { CRAB } from "./crab.ts";
import { drawnBall, drawnPlayer } from "./drawn.ts";
import type { VolleyEvent, VolleyMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import { PLAYER } from "./player.ts";
import { createPlayerModel } from "./playerModel.ts";
import { mergeModel } from "../home/model.ts";
import { toyMaterial } from "../look.ts";

const BODY = 0.4; // m, radius of the shadow under a player
const BALL_EDGE = 1.18; // times the ball, the dark edge round it
/** s an arm takes to come down after a hit, and a bear to spring back after a landing. */
const SWING = 0.3;
const SQUASH = 0.22;
/** s to tip over into a dive or a fall, and to get up again. */
const TIP = 0.15;
const RISE = 0.25;
/** How much wider the floor ring that flashes on a perfect receive, and for how many s. */
const POP = { size: 0.6, time: 0.35 };
/** The stars round a dizzy head: m out and above the player's feet, rad/s. */
const STARS = { count: 3, round: 0.45, up: 1.75, spin: 7, size: 0.09 };
/** Its model is this wide, in m, and it is drawn as wide as what trips. */
const CRAB_WIDE = 0.996;
/** How it rocks as it walks: radians and m, `speed` rad/s. */
const SCUTTLE = { turn: 0.18, bob: 0.05, speed: 11 };
/** m above the player's feet of the name over someone lying down. */
const LOW_TAG = 1;
const RING = { inner: 0.45, outer: 0.62 };
/** The landing ring in the colour of whose ball it is, and the dark rim that keeps a pale one readable. */
const MARK = { inner: 0.36, outer: 0.52, rim: 0.62, dot: 0.13 };
/** Its colour when the ball is nobody's: on its way out. */
const NOBODYS = PALETTE.cream;
/** m above the sand, so that flat things do not flicker: lines, shadows, rings. */
const FLOOR = { shadow: 0.03, ring: 0.04 };
const TAG = { wide: 2.4, tall: 0.6, above: 0.45, pixels: 128 };

const BALLS = { ball: PALETTE.cream, balloon: PALETTE.blush };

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
  /** `dt` = seconds of the match in this frame. */
  update(events: Array<VolleyEvent>, dt: number): void;
  dispose(): void;
}

/** A model of the ball, made as big as the ball the rules fly. */
function ballSized(geometry: BufferGeometry): BufferGeometry {
  geometry.computeBoundingBox();
  const k = BALL.radius / geometry.boundingBox!.max.y;
  return geometry.scale(k, k, k);
}

function crabModel(keep: (...made: Array<{ dispose(): void }>) => void): Group {
  const crab = new Group();
  for (const { geometry, color } of MODELS.get("crab").values()) {
    const mesh = new Mesh(geometry.clone(), toyMaterial({ color }));
    keep(mesh.geometry, mesh.material);
    mesh.castShadow = true;
    crab.add(mesh);
  }
  crab.scale.setScalar((2 * CRAB.radius) / CRAB_WIDE);
  return crab;
}

/**
 * The players (with their name, and a floor ring that flashes on a perfect receive), the ball, the shadow straight under each of them,
 * the ring where the ball will come down, in the colour of whose ball it is, and the crab.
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

  // Copies of the loaded shapes: drawing hangs on to a geometry until it is disposed.
  const body = new Map(
    [...MODELS.get("gummy_bear")].map(([name, { geometry, color }]) => {
      const copy = geometry.clone();
      parts.push(copy);
      return [name, { geometry: copy, color }];
    }),
  );

  const players = match.players.map((p) => {
    const { name, color } = who.get(p.id)!;
    const model = createPlayerModel(body, color, p.team);
    parts.push(model);
    const shadow = keep(decal(new CircleGeometry(BODY, 24), PALETTE.wood, 0.3));
    const ring = keep(decal(new RingGeometry(RING.inner, RING.outer, 32), color, 1));
    const tag = nameTag(name, color);
    // All sprites share one geometry, which is not ours to free.
    parts.push(tag.material, tag.material.map!);
    const stars = new Group();
    for (let n = 0; n < STARS.count; n++) {
      const star = keep(
        new Mesh(
          new OctahedronGeometry(STARS.size),
          new MeshBasicMaterial({ color: PALETTE.gold }),
        ),
      );
      const turn = (n / STARS.count) * Math.PI * 2;
      star.position.set(Math.cos(turn) * STARS.round, 0, Math.sin(turn) * STARS.round);
      stars.add(star);
    }
    group.add(stars);
    group.add(model.group, shadow, ring, tag);
    /** For the drawing only: how far it has walked and where it was, and its arm after a hit. */
    const seen = {
      x: p.pos.x,
      z: p.pos.z,
      walked: 0,
      walking: 0,
      swing: 0,
      air: false,
      squash: 0,
      lean: 0,
      pop: 0,
      bump: 0,
    };
    return { model, shadow, ring, tag, stars, seen };
  });

  const round = ballSized(MODELS.get("ball").get("ball")!.geometry.clone());
  const ball = keep(new Mesh(round, toyMaterial({ color: PALETTE.cream })));
  const potato = keep(
    new Mesh(ballSized(mergeModel(MODELS.get("potato"))), toyMaterial({ vertexColors: true })),
  );
  // It casts no shadow from the sun: that one falls aside and reads as where the ball is.
  const ballShadow = keep(decal(new CircleGeometry(BALL.radius, 24), PALETTE.wood, 0.45));
  const mark = keep(decal(new RingGeometry(MARK.inner, MARK.outer, 32), PALETTE.brick, 0.9));
  const rim = keep(decal(new RingGeometry(MARK.outer, MARK.rim, 32), PALETTE.wood, 0.95));
  rim.rotation.x = 0; // it lies in the mark, which is already flat
  // A dot in the middle tells it from the ring that flashes round a player.
  const dot = keep(decal(new CircleGeometry(MARK.dot, 16), PALETTE.brick, 0.9));
  dot.rotation.x = 0;
  mark.add(rim, dot);
  const crab = crabModel((...made) => parts.push(...made));
  // A dark edge, so that a pale ball reads on pale sand and against the snow.
  const edge = new MeshBasicMaterial({ color: PALETTE.wood, side: BackSide, transparent: true });
  parts.push(edge);
  for (const thrown of [ball, potato]) {
    const outline = new Mesh(thrown.geometry, edge);
    outline.scale.setScalar(BALL_EDGE);
    thrown.add(outline);
    // Drawn after the names, so that one behind it does not cover it.
    thrown.material.transparent = true;
    thrown.renderOrder = 1;
    outline.renderOrder = 1;
  }
  group.add(ball, potato, ballShadow, mark, crab);

  const at: Vec3 = { x: 0, y: 0, z: 0 };
  let time = 0;

  return {
    update(events, dt) {
      time += dt;
      players.forEach(({ model, shadow, ring, tag, stars, seen }, i) => {
        const { x, y, z } = drawnPlayer(match, i, at);
        const { id, mode, heading, armed, ready } = match.players[i];
        const far = Math.hypot(x - seen.x, z - seen.z);
        // A longer way than anyone walks in a frame is a new serve, not a step.
        const moved = far > 0.001 && far < 1;
        seen.walked += moved ? far : 0;
        seen.walking = Math.max(0, Math.min(1, seen.walking + (moved ? 8 : -8) * dt));
        const hit = events.some((e) => (e.type === "spike" || e.type === "super") && e.id === id);
        seen.swing = hit ? 1 : Math.max(0, seen.swing - dt / SWING);
        const landed = seen.air && mode !== "air";
        seen.air = mode === "air";
        seen.squash = landed ? 1 : Math.max(0, seen.squash - dt / SQUASH);
        const flat = mode === "dive" || mode === "down";
        seen.lean = Math.max(0, Math.min(1, seen.lean + (flat ? dt / TIP : -dt / RISE)));
        const bumped = events.some((e) => e.type === "bump" && e.id === id);
        seen.bump = bumped ? 1 : Math.max(0, seen.bump - dt / SWING);
        const perfect = events.some((e) => e.type === "bump" && e.clean && e.id === id);
        seen.pop = perfect ? 1 : Math.max(0, seen.pop - dt / POP.time);
        ring.visible = seen.pop > 0;
        ring.scale.setScalar(1 + POP.size * seen.pop);
        seen.x = x;
        seen.z = z;
        model.pose(x, y, z, {
          mode,
          lean: seen.lean,
          heading,
          walked: seen.walked,
          walking: seen.walking,
          armed: armed || ready,
          swing: seen.swing,
          bump: seen.bump,
          squash: seen.squash,
          // Apart, so that no two bob together.
          time: time + i * 0.8,
        });
        stars.visible = match.players[i].dizzy;
        stars.position.set(x, flat ? LOW_TAG : STARS.up, z);
        stars.rotation.y = time * STARS.spin;
        shadow.position.set(x, FLOOR.shadow, z);
        ring.position.set(x, FLOOR.ring, z);
        tag.position.set(x, y + (flat ? LOW_TAG : PLAYER.height + TAG.above), z);
      });
      const { x, y, z } = drawnBall(match, at);
      ball.position.set(x, y, z);
      potato.position.copy(ball.position);
      potato.visible = match.kind === "potato";
      ball.visible = !potato.visible;
      if (match.kind !== "potato") {
        ball.material.color.set(BALLS[match.kind]);
      }
      const rock = Math.sin(time * SCUTTLE.speed);
      crab.position.set(match.crab.pos.x, Math.abs(rock) * SCUTTLE.bob, match.crab.pos.z);
      crab.rotation.y = rock * SCUTTLE.turn;
      ballShadow.position.set(x, FLOOR.shadow, z);
      mark.visible = match.phase === "rally";
      if (mark.visible) {
        const to = landing(match.ball);
        mark.position.set(to.x, FLOOR.ring, to.z);
        const color = match.taker ? who.get(match.taker.id)!.color : NOBODYS;
        mark.material.color.set(color);
        dot.material.color.set(color);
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
