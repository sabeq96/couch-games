import {
  BackSide,
  Color,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { BufferGeometry, Material, Object3D } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { PALETTE } from "@couch/theme";
import type { FreeCamera } from "../freeCamera.ts";
import { setupRenderer, toyMaterial } from "../look.ts";
import { S, STAGE, buildArena, toWorldX, toWorldZ } from "./arena.ts";
import { Discs, Sparks, Trail } from "./fx.ts";
import { MODELS } from "./models.ts";
import type { MatchEvent, PongMatch, Side } from "./rules.ts";
import { BALL, BASE_SPEED, FIELD, MAX_SPEED, PADDLE } from "./rules.ts";

const TRAIL = { min: 6, max: 18 }; // trail length in frames at BASE_SPEED / MAX_SPEED
// Drawn bigger than it plays, so it reads from the sofa.
const BALL_SHOW = 1.5;
const BALL_R = (BALL.size / 2) * S * BALL_SHOW;
const OUTLINE = 1.25; // the dark shell that keeps the ball clear of the board, times its size
const PADDLE_TALL = 0.22; // world units; paddles stand up off the floor
// One view per player, side by side, each from behind that player's paddle.
const CAMERA = {
  fov: 32,
  elevation: (34 * Math.PI) / 180, // angle above the court
  // The board fits between these NDC edges; the top leaves room for the score.
  bottom: -0.94,
  top: 0.62,
  side: 0.97,
};
// Per smash level: camera shake, sparks and the size of the ring.
const HIT = [
  { shake: 0.025, sparks: 10, ring: 0.45 },
  { shake: 0.06, sparks: 20, ring: 0.7 },
  { shake: 0.11, sparks: 36, ring: 1.1 },
];
const SHAKE = { point: 0.12, decay: 6 }; // world units, 1/s

/** Indexed by smash level: none, silver, gold. */
export const SMASH_COLORS = [PALETTE.rim, "#bcd3f0", PALETTE.gold];

/** A copy of a part, because it is disposed with the scene. */
const model = (asset: "ball" | "paddle", part: string) =>
  MODELS.get(asset).get(part)!.geometry.clone();

export interface PongRenderer {
  update(events: Array<MatchEvent>, dt: number): void;
  dispose(): void;
}

const paddleX = (side: Side) =>
  toWorldX(
    side === "left"
      ? PADDLE.inset + PADDLE.width / 2
      : FIELD.width - PADDLE.inset - PADDLE.width / 2,
  );

function drawable(
  o: Object3D,
): o is Object3D & { geometry: BufferGeometry; material: Material | Array<Material> } {
  return "geometry" in o && "material" in o;
}

// Renders the match as a toy table tennis set into `container`, sized to it. With `free` there is one view,
// from wherever that camera is, instead of one per player.
export function createPongRenderer(
  container: HTMLElement,
  match: PongMatch,
  colors: Record<Side, string>,
  free?: FreeCamera,
): PongRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.append(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  setupRenderer(renderer);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const scene = new Scene();
  const arena = buildArena(scene, colors);
  const ends: Array<Side> = free ? ["left"] : ["left", "right"];
  const views = ends.map((side) => ({
    camera: new PerspectiveCamera(CAMERA.fov, 1, 0.1, 200),
    // From the court's centre back toward this player's end.
    direction: new Vector3(
      (side === "left" ? -1 : 1) * Math.cos(CAMERA.elevation),
      Math.sin(CAMERA.elevation),
      0,
    ),
    base: new Vector3(),
  }));

  // --- Paddles and the pad under an armed one ---
  // A paddle's long side runs along z.
  const paddleGeometry = model("paddle", "core").rotateY(Math.PI / 2);
  const capGeometry = model("paddle", "cap").rotateY(Math.PI / 2);
  const capColor = MODELS.get("paddle").get("cap")!.color;
  const padGeometry = new RoundedBoxGeometry(
    PADDLE.width * S + 0.26,
    0.02,
    PADDLE.height * S + 0.24,
    3,
    0.009,
  );

  const makeSide = (side: Side) => {
    const material = toyMaterial({ color: colors[side] });
    const capMaterial = toyMaterial({ color: capColor });
    const paddle = new Mesh(paddleGeometry, material);
    const cap = new Mesh(capGeometry, capMaterial);
    paddle.add(cap);
    paddle.position.x = paddleX(side);
    paddle.castShadow = cap.castShadow = true;
    const pad = new Mesh(padGeometry, toyMaterial());
    pad.position.set(paddleX(side), 0.008, 0);
    scene.add(paddle, pad);
    return { paddle, capMaterial, pad, pulse: 0 };
  };
  const sides = { left: makeSide("left"), right: makeSide("right") };

  // --- Ball ---
  const ballColour = MODELS.get("ball").get("ball")!.color; // before anyone has hit it
  const ballMaterial = toyMaterial({ color: ballColour, roughness: 0.4 });
  const ball = new Mesh(model("ball", "ball"), ballMaterial);
  ball.castShadow = true;
  const shell = new Mesh(
    ball.geometry,
    new MeshBasicMaterial({ color: PALETTE.wood, side: BackSide }),
  );
  shell.scale.setScalar(OUTLINE);
  ball.add(shell);
  scene.add(ball);

  // A smashed ball is silver or gold; otherwise it takes its last hitter's colour.
  const ballColor = () => {
    const { smash, hitter } = match.ball;
    if (smash) {
      return SMASH_COLORS[smash];
    }
    return hitter ? colors[hitter] : ballColour;
  };
  const trail = new Trail(scene, BALL_R, TRAIL.max);
  const sparks = new Sparks(scene);
  const discs = new Discs(scene);

  // --- Camera fit: the whole court with its walls stays in each view at any aspect ratio ---
  const corners = [-1, 1].flatMap((sx) =>
    [-1, 1].flatMap((sz) =>
      [0, PADDLE_TALL].map((y) => new Vector3((sx * STAGE.width) / 2, y, (sz * STAGE.depth) / 2)),
    ),
  );
  let width = 1; // of the whole canvas
  let height = 1;
  const fit = ({ camera, direction, base }: (typeof views)[number]) => {
    const w = width / views.length;
    let distance = 10;
    let shift = 0; // vertical view offset in NDC
    const p = new Vector3();
    camera.aspect = w / height;
    for (let i = 0; i < 8; i++) {
      camera.position.copy(direction).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.setViewOffset(w, height, 0, (shift * height) / 2, w, height);
      camera.updateMatrixWorld();
      let x = 0;
      let top = -Infinity;
      let bottom = Infinity;
      for (const c of corners) {
        p.copy(c).project(camera);
        x = Math.max(x, Math.abs(p.x));
        top = Math.max(top, p.y);
        bottom = Math.min(bottom, p.y);
      }
      const ratio = Math.max(x / CAMERA.side, (top - bottom) / (CAMERA.top - CAMERA.bottom));
      distance *= ratio;
      shift += (CAMERA.top + CAMERA.bottom) / 2 - (top + bottom) / 2;
    }
    base.copy(camera.position);
  };

  const resize = () => {
    width = Math.max(2, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    views.forEach(fit);
    if (free) {
      views[0].camera.clearViewOffset();
    }
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  // --- Per-frame state ---
  let shake = 0;
  let pointGlow = 0; // 1 right after a point, fading
  const pointColor = new Color();
  const wallPulse = { top: 0, bottom: 0 };
  let lastVy = 0;
  let lastBall = new Vector3();
  let time = 0;
  const cream = new Color(PALETTE.cream);

  const follow = () => {
    const b = match.ball;
    if (b.vx === 0 && b.vy === 0) {
      trail.points.length = 0; // waiting to serve
    } else {
      const point = new Vector3(toWorldX(b.x), BALL_R, toWorldZ(b.y));
      const last = trail.points.at(-1);
      if (last && last.distanceTo(point) > 1) {
        trail.points.length = 0; // jumped (new ball)
      }
      trail.color.set(ballColor());
      trail.points.push(point);
      const speed = Math.hypot(b.vx, b.vy);
      const t = Math.max(0, Math.min(1, (speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)));
      const length = Math.round(TRAIL.min + (TRAIL.max - TRAIL.min) * t);
      trail.points.splice(0, Math.max(0, trail.points.length - length));
    }
    trail.render();
  };

  return {
    update(events, dt) {
      time += dt;
      for (const side of ["left", "right"] as const) {
        const s = sides[side];
        s.paddle.position.z = toWorldZ(match.paddleY[side]);
        s.pulse = Math.max(0, s.pulse - dt * 4);
        const armed = match.armed(side);
        // A squash when it hits.
        s.paddle.scale.set(1 + 0.5 * s.pulse, 1 - 0.2 * s.pulse, 1);
        // While a smash tap is armed: a silver or gold pad under it, and its cap turns too.
        s.capMaterial.color.set(armed ? SMASH_COLORS[armed] : capColor);
        s.pad.visible = armed > 0;
        s.pad.material.color.set(SMASH_COLORS[armed]);
        s.pad.position.z = s.paddle.position.z;
        s.pad.scale.set(calm ? 1 : 1 + 0.08 * Math.sin(time * 30), 1, 1);
      }

      // Ball: in the last hitter's colour, pulsing at the centre while waiting to serve.
      const b = match.ball;
      const waiting = b.vx === 0 && b.vy === 0;
      ball.position.set(toWorldX(b.x), BALL_R, toWorldZ(b.y));
      ball.scale.setScalar(BALL_SHOW * (waiting && !calm ? 1 + 0.35 * Math.sin(time * 10) : 1));
      ball.scale.multiplyScalar(1 + 0.25 * b.smash);
      ballMaterial.color.set(ballColor());
      follow();

      // Wall bounce: the wall the ball came off hops, with a puff where it touched.
      if (!waiting && lastVy !== 0 && Math.sign(b.vy) !== Math.sign(lastVy)) {
        wallPulse[b.y < FIELD.height / 2 ? "top" : "bottom"] = 1;
        discs.emit(ball.position, cream, 0.4, 0.3);
      }
      lastVy = b.vy;

      for (const event of events) {
        if (event.type === "hit") {
          const at = new Vector3(toWorldX(event.x), BALL_R, toWorldZ(event.y));
          const { shake: kick, sparks: count, ring } = HIT[event.smash];
          const color = new Color(event.smash ? SMASH_COLORS[event.smash] : colors[event.side]);
          sparks.emit(at, color, count);
          discs.emit(at, color, ring, 0.35, true);
          sides[event.side].pulse = 1;
          shake = Math.max(shake, kick);
        } else {
          pointColor.set(colors[event.side]);
          pointGlow = 1;
          shake = SHAKE.point;
          // Where the ball left the board, in the scorer's colour.
          discs.emit(lastBall, pointColor, 1.6, 0.8);
          discs.emit(lastBall, cream, 2.2, 0.9, true);
          sparks.emit(lastBall, pointColor, 40);
        }
      }
      lastBall = ball.position.clone();
      sparks.update(dt);
      discs.update(dt);

      // Walls light up on a bounce and take the scorer's colour after a point.
      pointGlow = Math.max(0, pointGlow - dt * 1.5);
      for (const side of ["top", "bottom"] as const) {
        wallPulse[side] = Math.max(0, wallPulse[side] - dt * 5);
        const { group, paints } = arena.walls[side];
        group.scale.y = 1 + 0.6 * wallPulse[side];
        for (const { material, base } of paints) {
          material.color.copy(base).lerp(pointColor, Math.min(1, pointGlow * 1.5));
          material.emissiveIntensity = 0.45 * wallPulse[side];
        }
      }

      shake *= Math.exp(-SHAKE.decay * dt);
      const jolt = calm ? 0 : shake;
      const offset = new Vector3(0, (Math.random() - 0.5) * jolt, (Math.random() - 0.5) * jolt);
      renderer.setScissorTest(true);
      views.forEach(({ camera, base }, i) => {
        camera.position.copy(base).add(offset);
        free?.move(camera);
        const w = width / views.length;
        renderer.setViewport(i * w, 0, w, height);
        renderer.setScissor(i * w, 0, w, height);
        renderer.render(scene, camera);
      });
    },
    dispose() {
      observer.disconnect();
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
      discs.dispose();
      arena.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
