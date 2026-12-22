import {
  ACESFilmicToneMapping,
  BoxGeometry,
  Color,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { BufferGeometry, Material, Object3D } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { FreeCamera } from "../freeCamera.ts";
import { COURT, S, WALL_COLOR, buildArena, glow, toWorldX, toWorldZ } from "./arena.ts";
import { Sparks, Trail } from "./fx.ts";
import { MODELS } from "./models.ts";
import type { MatchEvent, PongMatch, Side } from "./rules.ts";
import { BALL, BASE_SPEED, FIELD, MAX_SPEED, PADDLE } from "./rules.ts";

const WHITE = "#FFFFFF";
const TRAIL = { min: 10, max: 28 }; // trail length in frames at BASE_SPEED / MAX_SPEED
const BALL_R = (BALL.size / 2) * S;
const PADDLE_TALL = 0.22; // world units; paddles stand up off the floor
// One view per player, side by side, each from behind that player's paddle.
const CAMERA = {
  fov: 40,
  elevation: (34 * Math.PI) / 180, // angle above the court
  // The court fits between these NDC edges; the top leaves room for the score.
  bottom: -0.94,
  top: 0.62,
  side: 0.95,
};
// Per smash level: camera shake and sparks.
const HIT = [
  { shake: 0.025, sparks: 28 },
  { shake: 0.06, sparks: 60 },
  { shake: 0.11, sparks: 120 },
];
const SHAKE = { point: 0.12, decay: 6 }; // world units, 1/s
const BLOOM = { strength: 0.4, radius: 0.3, threshold: 0.6, pointBoost: 0.3 };

/** Indexed by smash level: none, silver, gold. */
export const SMASH_COLORS = [WHITE, "#A9C4E6", "#FFC21A"];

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

// Renders the match as a 3D neon arena into `container`, sized to it. With `free` there is one view,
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
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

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
  const composer = new EffectComposer(renderer);
  // One composer draws both halves in turn, with the pass's camera swapped.
  const renderPass = new RenderPass(scene, views[0].camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // --- Paddles, their lights and the armed outline ---
  // A paddle's long side runs along z.
  const paddleGeometry = model("paddle", "core").rotateY(Math.PI / 2);
  const capGeometry = model("paddle", "cap").rotateY(Math.PI / 2);
  const capMaterial = new MeshStandardMaterial({
    color: MODELS.get("paddle").get("cap")!.color,
    roughness: 0.3,
    metalness: 0.4,
  });
  const auraGeometry = new EdgesGeometry(new BoxGeometry(1, 1, 1));

  const makeSide = (side: Side) => {
    const material = new MeshStandardMaterial({
      color: new Color(colors[side]).multiplyScalar(0.3),
      emissive: colors[side],
      emissiveIntensity: 1.2,
      roughness: 0.3,
      metalness: 0.2,
    });
    const paddle = new Mesh(paddleGeometry, material);
    paddle.add(new Mesh(capGeometry, capMaterial));
    paddle.position.x = paddleX(side);
    const light = new PointLight(colors[side], 2.5, 3.5, 1.2);
    light.position.set(paddleX(side) + (side === "left" ? 0.25 : -0.25), 0.35, 0);
    const auraMaterial = new LineBasicMaterial({ color: glow(WHITE, 1.6), transparent: true });
    const aura = new LineSegments(auraGeometry, auraMaterial);
    aura.scale.set(PADDLE.width * S + 0.08, PADDLE_TALL + 0.08, PADDLE.height * S + 0.08);
    scene.add(paddle, light, aura);
    return { paddle, material, light, aura, auraMaterial, pulse: 0 };
  };
  const sides = { left: makeSide("left"), right: makeSide("right") };

  // --- Ball ---
  const ballMaterial = new MeshBasicMaterial({ color: glow(WHITE, 2) });
  const ball = new Mesh(model("ball", "ball"), ballMaterial);
  const ballLight = new PointLight(WHITE, 2, 2.5, 1.2);
  scene.add(ball, ballLight);

  // A smashed ball is silver or gold; otherwise it takes its last hitter's colour.
  const ballColor = () => {
    const { smash, hitter } = match.ball;
    if (smash) {
      return SMASH_COLORS[smash];
    }
    return hitter ? colors[hitter] : WHITE;
  };
  const trail = new Trail(scene, BALL_R, TRAIL.max);
  const sparks = new Sparks(scene);

  // --- Camera fit: the whole court with its walls stays in each view at any aspect ratio ---
  const corners = [-1, 1].flatMap((sx) =>
    [-1, 1].flatMap((sz) =>
      [0, PADDLE_TALL].map(
        (y) =>
          new Vector3((sx * COURT.width) / 2 + sx * 0.15, y, (sz * COURT.depth) / 2 + sz * 0.1),
      ),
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
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width / views.length, height);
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
  let pointColor = new Color(WHITE);
  const wallPulse = { top: 0, bottom: 0 };
  let lastVy = 0;
  let lastBall = new Vector3();
  let time = 0;
  const wallBase = glow(WALL_COLOR, 1.4);
  const tmp = new Color();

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
        s.light.position.z = s.paddle.position.z;
        s.pulse = Math.max(0, s.pulse - dt * 4);
        const armed = match.armed(side);
        s.material.emissiveIntensity = 1.2 + 2 * s.pulse;
        s.material.emissive.set(armed ? SMASH_COLORS[armed] : colors[side]);
        s.light.color.copy(s.material.emissive);
        s.paddle.scale.x = 1 + 0.6 * s.pulse;
        s.light.intensity = 2.5 + 4 * s.pulse + (armed ? 3 : 0);

        // Gold, then silver, outline while a smash tap is armed.
        s.aura.visible = armed > 0;
        s.auraMaterial.color.copy(glow(SMASH_COLORS[armed], 1.2));
        s.aura.position.copy(s.paddle.position).setY(PADDLE_TALL / 2);
        s.auraMaterial.opacity = 0.6 + 0.4 * Math.sin(time * 30);
      }

      // Ball: in the last hitter's colour, pulsing at the centre while waiting to serve.
      const b = match.ball;
      const waiting = b.vx === 0 && b.vy === 0;
      ball.position.set(toWorldX(b.x), BALL_R, toWorldZ(b.y));
      ball.scale.setScalar(waiting ? 1 + 0.35 * Math.sin(time * 10) : 1);
      // Less push for silver and gold, so they don't wash out to white.
      ballMaterial.color.copy(glow(ballColor(), b.smash ? 1.2 : 2.2));
      ball.scale.multiplyScalar(1 + 0.25 * b.smash);
      ballLight.color.set(ballColor());
      ballLight.position.set(ball.position.x, 0.25, ball.position.z);
      follow();

      // Wall bounce: the wall the ball came off flashes.
      if (!waiting && lastVy !== 0 && Math.sign(b.vy) !== Math.sign(lastVy)) {
        wallPulse[b.y < FIELD.height / 2 ? "top" : "bottom"] = 1;
      }
      lastVy = b.vy;

      for (const event of events) {
        if (event.type === "hit") {
          const at = new Vector3(toWorldX(event.x), BALL_R, toWorldZ(event.y));
          const { shake: kick, sparks: count } = HIT[event.smash];
          const color = event.smash ? SMASH_COLORS[event.smash] : colors[event.side];
          sparks.emit(at, new Color(color), count);
          sides[event.side].pulse = 1;
          shake = Math.max(shake, kick);
        } else {
          pointColor = new Color(colors[event.side]);
          pointGlow = 1;
          shake = SHAKE.point;
          sparks.emit(lastBall, pointColor, 90);
        }
      }
      lastBall = ball.position.clone();
      sparks.update(dt);

      // Walls flash white on a bounce and take the scorer's colour after a point.
      pointGlow = Math.max(0, pointGlow - dt * 1.5);
      for (const wall of ["top", "bottom"] as const) {
        wallPulse[wall] = Math.max(0, wallPulse[wall] - dt * 5);
        tmp.copy(wallBase).lerp(glow(pointColor.getStyle(), 3), pointGlow);
        arena.walls[wall].color.copy(tmp).lerp(glow(WHITE, 3), wallPulse[wall]);
      }
      bloom.strength = BLOOM.strength + BLOOM.pointBoost * pointGlow;

      shake *= Math.exp(-SHAKE.decay * dt);
      const offset = new Vector3(0, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      renderer.setScissorTest(true);
      views.forEach(({ camera, base }, i) => {
        camera.position.copy(base).add(offset);
        free?.move(camera);
        renderPass.camera = camera;
        const w = width / views.length;
        renderer.setViewport(i * w, 0, w, height);
        renderer.setScissor(i * w, 0, w, height);
        composer.render(dt);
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
      sparks.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
