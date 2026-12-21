import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { BufferGeometry, Material, Object3D } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { COURT, S, WALL_COLOR, buildArena, glow, toWorldX, toWorldZ } from "./arena.ts";
import { Sparks, Trail } from "./fx.ts";
import type { PowerUpKind } from "./powerups.ts";
import { POWERUP } from "./powerups.ts";
import type { Ball, MatchEvent, PongMatch, Side } from "./rules.ts";
import { BALL, BASE_SPEED, FIELD, MAX_SPEED, PADDLE, SHIELD } from "./rules.ts";

const WHITE = "#FFFFFF";
const TRAIL = { min: 10, max: 28 }; // trail length in frames at BASE_SPEED / MAX_SPEED
const FADE = 2; // s an uncollected power-up takes to fade out at the end of its life
const BALL_R = (BALL.size / 2) * S;
const PADDLE_TALL = 0.22; // world units; paddles stand up off the floor
const CAMERA = {
  fov: 40,
  elevation: (58 * Math.PI) / 180, // angle above the court, looking from the near side
  // The court fits between these NDC edges; the top leaves room for the score.
  bottom: -0.94,
  top: 0.58,
  side: 0.95,
};
const SHAKE = { hit: 0.025, point: 0.12, decay: 6 }; // world units, 1/s
const BLOOM = { strength: 0.95, radius: 0.55, threshold: 0.18, pointBoost: 0.8 };

// Power-ups are white with a symbol, so they never read as a player colour.
export const POWER_COLOR = WHITE;
export const KIND_STYLE: Record<PowerUpKind, { symbol: string; label: string }> = {
  speed: { symbol: "»", label: "SPEED" },
  big: { symbol: "▲", label: "BIG PADDLE" },
  small: { symbol: "▼", label: "SMALL PADDLE" },
  multiball: { symbol: "●●", label: "MULTIBALL" },
  shield: { symbol: "▮", label: "SHIELD" },
};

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

// Renders the match as a 3D neon arena into `container`, sized to it.
export function createPongRenderer(
  container: HTMLElement,
  match: PongMatch,
  colors: Record<Side, string>,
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
  const camera = new PerspectiveCamera(CAMERA.fov, 1, 0.1, 200);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // --- Paddles, their lights, power-up auras and shields ---
  const paddleGeometries = new Map<number, RoundedBoxGeometry>();
  const paddleGeometry = (height: number) => {
    let g = paddleGeometries.get(height);
    if (!g) {
      g = new RoundedBoxGeometry(PADDLE.width * S, PADDLE_TALL, height * S, 3, 0.05);
      paddleGeometries.set(height, g);
    }
    return g;
  };
  const auraGeometry = new EdgesGeometry(new BoxGeometry(1, 1, 1));
  const shieldGeometry = new BoxGeometry(SHIELD.width * S, 0.24, SHIELD.height * S);

  const makeSide = (side: Side) => {
    const material = new MeshStandardMaterial({
      color: new Color(colors[side]).multiplyScalar(0.3),
      emissive: colors[side],
      emissiveIntensity: 2.2,
      roughness: 0.3,
      metalness: 0.2,
    });
    const paddle = new Mesh(paddleGeometry(PADDLE.height), material);
    paddle.position.set(paddleX(side), PADDLE_TALL / 2, 0);
    const light = new PointLight(colors[side], 2.5, 3.5, 1.2);
    light.position.set(paddleX(side) + (side === "left" ? 0.25 : -0.25), 0.35, 0);
    const auraMaterial = new LineBasicMaterial({ color: glow(WHITE, 1.6), transparent: true });
    const aura = new LineSegments(auraGeometry, auraMaterial);
    const shieldMaterial = new MeshBasicMaterial({
      color: glow(colors[side], 1.6),
      transparent: true,
      opacity: 0.7,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const shield = new Mesh(shieldGeometry, shieldMaterial);
    shield.position.set(toWorldX(SHIELD.x[side]), 0.12, 0);
    scene.add(paddle, light, aura, shield);
    return { paddle, material, light, aura, auraMaterial, shield, shieldMaterial, pulse: 0 };
  };
  const sides = { left: makeSide("left"), right: makeSide("right") };

  // --- Balls ---
  const ballMaterial = new MeshBasicMaterial({ color: glow(WHITE, 2) });
  const ball = new Mesh(new SphereGeometry(BALL_R, 24, 16), ballMaterial);
  const ballLight = new PointLight(WHITE, 2, 2.5, 1.2);
  const bonusMaterial = new MeshBasicMaterial({ color: glow(WHITE, 2) });
  const bonus = new Mesh(new TorusGeometry(BALL_R * 0.8, BALL_R * 0.35, 10, 24), bonusMaterial);
  const bonusLight = new PointLight(WHITE, 0, 2, 1.2);
  scene.add(ball, ballLight, bonus, bonusLight);

  const ballColor = (b: Ball) => (b.hitter ? colors[b.hitter] : WHITE);
  const mainTrail = new Trail(scene, BALL_R, TRAIL.max);
  const bonusTrail = new Trail(scene, BALL_R, TRAIL.max);
  const sparks = new Sparks(scene);

  // --- Power-up: a dark puck with a glowing rim and its symbol floating above ---
  const power = new Group();
  const radius = POWERUP.radius * S;
  const puckMaterial = new MeshBasicMaterial({ color: "#14141F", transparent: true });
  const puck = new Mesh(new CylinderGeometry(radius, radius, 0.05, 48), puckMaterial);
  puck.position.y = 0.03;
  const rimMaterial = new MeshBasicMaterial({ color: glow(POWER_COLOR, 1.2), transparent: true });
  const rim = new Mesh(new TorusGeometry(radius, 0.012, 8, 64), rimMaterial);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.06;
  const symbols = new Map<PowerUpKind, CanvasTexture>();
  const symbolMaterial = new SpriteMaterial({ transparent: true, depthWrite: false });
  const symbol = new Sprite(symbolMaterial);
  symbol.scale.setScalar(radius * 2.2);
  // Lights stay in the scene at zero intensity when unused: adding or removing one recompiles shaders.
  const powerLight = new PointLight(WHITE, 0, 1.6, 1.2);
  power.add(puck, rim, symbol);
  scene.add(power, powerLight);

  // --- Camera fit: the whole court with its walls stays in view at any aspect ratio ---
  const corners = [-1, 1].flatMap((sx) =>
    [-1, 1].flatMap((sz) =>
      [0, PADDLE_TALL].map(
        (y) =>
          new Vector3((sx * COURT.width) / 2 + sx * 0.15, y, (sz * COURT.depth) / 2 + sz * 0.1),
      ),
    ),
  );
  const direction = new Vector3(0, Math.sin(CAMERA.elevation), Math.cos(CAMERA.elevation));
  const cameraBase = new Vector3();
  let width = 1;
  let height = 1;
  const fit = () => {
    let distance = 10;
    let shift = 0; // vertical view offset in NDC
    const p = new Vector3();
    for (let i = 0; i < 8; i++) {
      camera.position.copy(direction).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      camera.setViewOffset(width, height, 0, (shift * height) / 2, width, height);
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
    cameraBase.copy(camera.position);
  };

  const resize = () => {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    camera.aspect = width / height;
    fit();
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

  const follow = (trail: Trail, b: Ball | null) => {
    if (!b || (b.vx === 0 && b.vy === 0)) {
      trail.points.length = 0; // waiting to serve, or gone
    } else {
      const point = new Vector3(toWorldX(b.x), BALL_R, toWorldZ(b.y));
      const last = trail.points.at(-1);
      if (last && last.distanceTo(point) > 1) {
        trail.points.length = 0; // jumped (new ball)
      }
      trail.color.set(ballColor(b));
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
        const h = match.paddleHeight(side);
        s.paddle.geometry = paddleGeometry(h);
        s.paddle.position.z = toWorldZ(match.paddleY[side]);
        s.light.position.z = s.paddle.position.z;
        s.pulse = Math.max(0, s.pulse - dt * 4);
        s.material.emissiveIntensity = 2.2 + 3 * s.pulse;
        s.paddle.scale.x = 1 + 0.6 * s.pulse;
        s.light.intensity = 2.5 + 4 * s.pulse;

        // White outline while a power-up changes this paddle or its hits.
        const own = match.effects[side];
        const boosted =
          own.big !== undefined ||
          own.speed !== undefined ||
          match.effects[side === "left" ? "right" : "left"].small !== undefined;
        s.aura.visible = boosted;
        s.aura.position.copy(s.paddle.position);
        s.aura.scale.set(PADDLE.width * S + 0.08, PADDLE_TALL + 0.08, h * S + 0.08);
        s.auraMaterial.opacity = 0.6 + 0.4 * Math.sin(time * 8);
        s.shield.visible = own.shield !== undefined;
        s.shieldMaterial.opacity = 0.55 + 0.2 * Math.sin(time * 14);
      }

      // Ball: in the last hitter's colour, pulsing at the centre while waiting to serve.
      const b = match.ball;
      const waiting = b.vx === 0 && b.vy === 0;
      ball.position.set(toWorldX(b.x), BALL_R, toWorldZ(b.y));
      ball.scale.setScalar(waiting ? 1 + 0.35 * Math.sin(time * 10) : 1);
      ballMaterial.color.copy(glow(ballColor(b), 2.2));
      ballLight.color.set(ballColor(b));
      ballLight.position.set(ball.position.x, 0.25, ball.position.z);
      follow(mainTrail, b);

      // Wall bounce: the wall the ball came off flashes.
      if (!waiting && lastVy !== 0 && Math.sign(b.vy) !== Math.sign(lastVy)) {
        wallPulse[b.y < FIELD.height / 2 ? "top" : "bottom"] = 1;
      }
      lastVy = b.vy;

      const bb = match.bonus;
      bonus.visible = bb !== null;
      bonusLight.intensity = bb ? 1.2 : 0;
      if (bb) {
        bonus.position.set(toWorldX(bb.x), BALL_R, toWorldZ(bb.y));
        bonus.rotation.set(time * 6, time * 4, 0);
        bonusMaterial.color.copy(glow(ballColor(bb), 2.2));
        bonusLight.color.set(ballColor(bb));
        bonusLight.position.set(bonus.position.x, 0.25, bonus.position.z);
      }
      follow(bonusTrail, bb);

      const p = match.powerUp;
      power.visible = p !== null;
      powerLight.intensity = 0;
      if (p) {
        let texture = symbols.get(p.kind);
        if (!texture) {
          texture = symbolTexture(p.kind);
          symbols.set(p.kind, texture);
        }
        symbolMaterial.map = texture;
        const opacity = Math.min(1, (POWERUP.lifetime - p.age) / FADE);
        puckMaterial.opacity = rimMaterial.opacity = symbolMaterial.opacity = opacity;
        powerLight.intensity = 0.8 * opacity;
        power.position.set(toWorldX(p.x), 0, toWorldZ(p.y));
        powerLight.position.set(power.position.x, 0.3, power.position.z);
        power.scale.setScalar(1 + 0.08 * Math.sin(p.age * 4));
        symbol.position.y = 0.32 + 0.05 * Math.sin(p.age * 3);
        rim.rotation.z = p.age * 2;
      }

      for (const event of events) {
        if (event.type === "hit" || event.type === "shieldSave") {
          // Shield sparks in the shield owner's colour.
          const at = new Vector3(toWorldX(event.x), BALL_R, toWorldZ(event.y));
          sparks.emit(at, new Color(colors[event.side]), 28);
          if (event.type === "hit") {
            sides[event.side].pulse = 1;
          }
          shake = Math.max(shake, SHAKE.hit);
        } else if (event.type === "point") {
          pointColor = new Color(colors[event.side]);
          pointGlow = 1;
          shake = SHAKE.point;
          sparks.emit(lastBall, pointColor, 90);
        } else if (event.type === "pickup") {
          sparks.emit(power.position.clone().setY(0.1), new Color(WHITE), 40);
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
      camera.position
        .copy(cameraBase)
        .add(new Vector3((Math.random() - 0.5) * shake, 0, (Math.random() - 0.5) * shake));

      composer.render(dt);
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
      for (const g of paddleGeometries.values()) {
        g.dispose();
      }
      for (const t of symbols.values()) {
        t.dispose();
      }
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
