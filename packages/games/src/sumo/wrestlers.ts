import {
  Bone,
  Color,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Float32BufferAttribute,
  GreaterDepth,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Shape,
  ShapeGeometry,
  Skeleton,
  SkinnedMesh,
  Vector2,
  Vector3,
} from "three";
import type { IUniform, Scene, BufferGeometry, MeshStandardMaterial } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE } from "@couch/theme";
import { NO_COLOR } from "../colors.ts";
import { toyMaterial } from "../look.ts";
import { drawnAt, newDrawn } from "./drawn.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { addRimLight } from "./rimLight.ts";
import { SUMO } from "./sumo.ts";
import type { Vec2, Wrestler } from "./sumo.ts";
import {
  BODY,
  BONES,
  RIG,
  boneInverses,
  buildStuds,
  buildWrestlerBody,
  extremes,
} from "./wrestlerModel.ts";
import type { BoneName, Extreme } from "./wrestlerModel.ts";
import {
  bendLimb,
  blendPose,
  newPose,
  newPoseInput,
  poseFor,
  rollBy,
  smooth,
  splitRoll,
  stepSpring,
  walkPhase,
} from "./wrestlerPose.ts";
import type { Pose, PoseKind, Spring } from "./wrestlerPose.ts";

export interface Wrestlers {
  /** Moves every wrestler to match the match; call once per frame with all its events. */
  update(events: Array<SumoEvent>, dt: number): void;
  /** Just above the topknot, in the world. The vector is updated in place. */
  head(id: string): Vector3;
  dispose(): void;
}

const SKIN = ["#eab08c", "#c98760", "#f3c6a5", "#aa7150", "#dc9c74", "#8e5a40"];

/** Seconds to change into each pose. */
const BLEND: Record<PoseKind, number> = {
  walk: 0.2,
  charge: 0.16,
  roll: 0.12,
  recover: 0.3,
  dizzy: 0.25,
  out: 0.15,
  skid: 0.08,
};
/** Seconds to curl up and to come undone. */
const TUCK = 0.12;
const UNTUCK = 0.35;
/** How springy the flesh is: rate (rad/s), damping, share of a speed change it lags, most (m). */
const BELLY = { rate: 17, damping: 0.16, lag: 0.3, max: 0.13 };
const STRANDS = { rate: 11, damping: 0.18, lag: 1.1, max: 1 };
/** Squash of the whole body; `hit` = speed (1/s) at full force. */
const SQUASH = { rate: 21, damping: 0.3, hit: 9, drum: 7.7, launch: 4.5, land: 3, max: 0.38 };
const GROW = { rate: 13, damping: 0.42 };
/** Where the soles are when he stands (m). */
const SOLE = -0.01;
const RING = { y: 0.03, inner: 0.98, outer: 1.12, tail: 0.65, reach: 1.5 };
const STARS = { count: 4, orbit: 0.45, rate: 4.5 };
/** Shows flushed skin and glowing edges at full charge; flickers this fast (rad/s) before dizziness. */
const GLOW = { color: "#ffb347", warn: 34 };

const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(0, 0, 1);
const SIDES = [-1, 1];
const FLAT = new Quaternion();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** Flat shapes with a dark edge, so they show on snow as well; the instance colours the rest. */
function markGeometry(
  shapes: Array<[g: BufferGeometry, y: number, shade: number]>,
): BufferGeometry {
  const parts = shapes.map(([g, y, shade]) => {
    g.translate(0, y, 0);
    const n = g.getAttribute("position").count;
    g.setAttribute("color", new Float32BufferAttribute(new Float32Array(n * 3).fill(shade), 3));
    return g.index ? g.toNonIndexed() : g;
  });
  const out = mergeGeometries(parts.map((g) => g.deleteAttribute("uv")));
  shapes.forEach(([g]) => g.dispose());
  parts.forEach((g) => g.dispose());
  return out;
}

const flatRing = (inner: number, outer: number) =>
  new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2);

function ringGeometry(): BufferGeometry {
  return markGeometry([
    [flatRing(RING.inner - 0.05, RING.outer + 0.05), 0, 0.06],
    [flatRing(RING.inner, RING.outer), 0.008, 1],
  ]);
}

const dart = (tip: number, half: number) =>
  new ShapeGeometry(
    new Shape([new Vector2(0, -half), new Vector2(tip, 0), new Vector2(0, half)]),
  ).rotateX(-Math.PI / 2);

/** Dart along +x of length 1, without its edge. */
function pointerGeometry(): BufferGeometry {
  return markGeometry([
    [dart(1.12, 0.41), 0, 0.06],
    [dart(1, 0.33), 0.008, 1],
  ]);
}

function starGeometry(): BufferGeometry {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.21 : 0.095;
    const a = (i / 10) * 2 * Math.PI + Math.PI / 2;
    shape[i === 0 ? "moveTo" : "lineTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025);
}

interface Dyes {
  skin: Color;
  belt: Color;
  glow: IUniform<number>;
}

function bodyMaterial({ skin, belt, glow }: Dyes): MeshStandardMaterial {
  const m = toyMaterial({ vertexColors: true });
  const rim = { value: 0.5 };
  m.onBeforeCompile = (shader) => {
    addRimLight(shader, rim);
    Object.assign(shader.uniforms, {
      uSkin: { value: skin },
      uBelt: { value: belt },
      uGlow: glow,
      uGlowColor: { value: new Color(GLOW.color) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute float dye;
        uniform vec3 uSkin;
        uniform vec3 uBelt;
        uniform float uGlow;
        varying float vBelt;`,
      )
      .replace(
        "#include <color_vertex>",
        /* glsl */ `#include <color_vertex>
        // He goes red in the face, and everywhere else, as he strains.
        vec3 flushed = uSkin * mix(vec3(1.0), vec3(1.1, 0.68, 0.58), uGlow);
        vBelt = step(1.5, dye);
        vColor.rgb *= mix(mix(vec3(1.0), flushed, step(0.5, dye)), uBelt, vBelt);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uGlow;
        uniform vec3 uGlowColor;
        varying float vBelt;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        // He shines a little by himself, his player colour more: no setting's light can hide it.
        totalEmissiveRadiance += diffuseColor.rgb * mix(0.02, 0.14, vBelt);
        float glowEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        // Not over the belt: his colour has to show.
        totalEmissiveRadiance += uGlowColor * uGlow * (1.0 - 0.8 * vBelt) * (0.04 + 0.9 * glowEdge * glowEdge);`,
      );
  };
  return m;
}

/** One wrestler's nodes and the state of his animation. */
interface Figure {
  root: Group;
  /** Two turns round a scale: squashes him along any direction on the floor. */
  press: Group;
  unpress: Group;
  body: Group;
  bones: Record<BoneName, Bone>;
  mesh: SkinnedMesh<BufferGeometry, MeshStandardMaterial>;
  studs: Mesh;
  color: Color;
  dyes: Dyes;
  head: Vector3;

  kind: PoseKind;
  /** Seconds since `kind` began, and the pose he had then. */
  blend: number;
  from: Pose;
  pose: Pose;
  /** Differs per wrestler, so they do not breathe as one. */
  clock: number;
  phase: number;
  stride: number;
  last: Vec2;
  /** Velocity in his own space and height of his hips, last frame. */
  forward: number;
  side: number;
  hipY: number;
  rise: number;
  /** 1 = a ball. */
  tuck: number;
  turn: Quaternion;
  /** What is left of a finished roll: a turn about his side axis after `rest`. */
  roll: number;
  rest: Quaternion;
  undone: number;
  /** Lift that keeps him on the floor while he turns over. */
  lift: number;
  /** Drawn length of his pointer. */
  pointer: number;
  squash: Spring;
  drop: Spring;
  bellyX: Spring;
  bellyY: Spring;
  bellyZ: Spring;
  strandX: Spring;
  strandZ: Spring;
  size: Spring;
  studSize: number;
  stars: number;
}

const newBones = (): Figure["bones"] => ({
  hips: new Bone(),
  belly: new Bone(),
  chest: new Bone(),
  head: new Bone(),
  strands: new Bone(),
  ball: new Bone(),
  armL: new Bone(),
  foreL: new Bone(),
  armR: new Bone(),
  foreR: new Bone(),
  thighL: new Bone(),
  shinL: new Bone(),
  footL: new Bone(),
  thighR: new Bone(),
  shinR: new Bone(),
  footR: new Bone(),
});

const spring = (): Spring => ({ x: 0, v: 0 });

function newFigure(
  geometry: BufferGeometry,
  studs: Mesh,
  inverses: Array<Matrix4>,
  index: number,
  color: string,
): Figure {
  const bones = newBones();
  const root = new Group();
  const press = new Group();
  const unpress = new Group();
  const body = new Group();
  const frame = new Group(); // back from the middle of the ball to the floor
  body.position.copy(RIG.middle);
  frame.position.copy(RIG.middle).negate();
  root.add(press.add(unpress.add(body.add(frame))));

  const { hips, belly, chest, head, strands, ball, ...limbs } = bones;
  frame.add(hips, ball, ...Object.values(limbs));
  hips.add(belly, chest, strands);
  chest.add(head);
  ball.position.copy(RIG.middle);
  strands.position.subVectors(RIG.strands, RIG.hips);

  const dyes = {
    skin: new Color(SKIN[index % SKIN.length]),
    belt: new Color(color),
    glow: { value: 0 },
  };
  const mesh = new SkinnedMesh(geometry, bodyMaterial(dyes));
  mesh.bind(
    new Skeleton(
      BONES.map((name) => bones[name]),
      inverses,
    ),
    new Matrix4(),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // its bounds would be those of the unposed parts
  chest.add(studs);
  studs.position.copy(RIG.chest).negate();

  return {
    root,
    press,
    unpress,
    body,
    bones,
    mesh,
    studs,
    color: new Color(color),
    dyes,
    head: new Vector3(),
    kind: "walk",
    blend: 1,
    from: newPose(),
    pose: newPose(),
    clock: index * 1.7,
    phase: 0,
    stride: 0,
    last: { x: 0, y: 0 },
    forward: 0,
    side: 0,
    hipY: 0,
    rise: 0,
    tuck: 0,
    turn: new Quaternion(),
    roll: 0,
    rest: new Quaternion(),
    undone: 1,
    lift: 0,
    pointer: RING.tail,
    squash: spring(),
    drop: spring(),
    bellyX: spring(),
    bellyY: spring(),
    bellyZ: spring(),
    strandX: spring(),
    strandZ: spring(),
    size: { x: 1, v: 0 },
    studSize: 0,
    stars: 0,
  };
}

/** Back to standing at his new place, with nothing left of the last round. */
function reset(f: Figure, w: Wrestler): void {
  f.kind = "walk";
  f.blend = 1;
  Object.assign(f.pose, newPose());
  f.phase = f.stride = f.forward = f.side = f.hipY = f.rise = 0;
  f.last.x = w.pos.x;
  f.last.y = w.pos.y;
  f.tuck = f.roll = f.studSize = f.stars = 0;
  f.undone = 1;
  f.lift = 0;
  f.pointer = RING.tail;
  f.rest.identity();
  f.dyes.glow.value = 0;
  for (const s of [f.squash, f.drop, f.bellyX, f.bellyY, f.bellyZ, f.strandX, f.strandZ, f.size]) {
    s.x = s.v = 0;
  }
  f.size.x = 1;
}

// Scratch, so nothing is allocated per frame.
const input = newPoseInput();
/** How the wrestler in hand is drawn. */
const at = newDrawn();
const yaw = new Quaternion();
const q = new Quaternion();
const matrix = new Matrix4();
const chestMatrix = new Matrix4();
const from = new Vector3();
const to = new Vector3();
const joint = new Vector3();
const end = new Vector3();
const pole = new Vector3();
const scale = new Vector3();
const [ax, ay, az] = [new Vector3(), new Vector3(), new Vector3()];
const tint = new Color();

/** Puts a limb half at `a`, hanging toward `b`, its front (thumb, toes) forward or else up. */
function hang(bone: Bone, a: Vector3, b: Vector3): void {
  ay.subVectors(a, b).normalize();
  ax.set(0.3, 1, 0);
  ax.addScaledVector(ay, -ax.dot(ay)).normalize();
  az.crossVectors(ax, ay);
  bone.position.copy(a);
  bone.quaternion.setFromRotationMatrix(matrix.makeBasis(ax, ay, az));
}

/** Squashes him along the floor direction (dx, dy); a negative `speed` stretches. */
function hit(f: Figure, dx: number, dy: number, speed: number): void {
  if (dx !== 0 || dy !== 0) {
    f.press.rotation.y = -Math.atan2(dy, dx);
    f.unpress.rotation.y = -f.press.rotation.y;
    f.squash.v = speed;
  }
}

/** Height of his lowest point in the world, as last drawn. */
function lowestPoint(f: Figure, points: Array<Extreme>): number {
  const b = f.bones.ball.matrixWorld.elements;
  let low = b[13] - RIG.ball * Math.hypot(b[1], b[5], b[9]);
  for (const { bone, at } of points) {
    const e = f.mesh.skeleton.bones[bone].matrixWorld.elements;
    low = Math.min(low, e[1] * at.x + e[5] * at.y + e[9] * at.z + e[13]);
  }
  return low;
}

/** Turns the pose into bones. */
function applyPose(f: Figure): void {
  const { bones, pose: p } = f;
  const { hips, belly, chest, head, strands, ball } = bones;

  hips.position.copy(RIG.hips);
  hips.position.x += p.hipX;
  hips.position.y += p.hipY;
  hips.position.z += p.hipZ;
  hips.rotation.set(p.tilt, p.twist, -p.lean, "YZX");
  chest.position.subVectors(RIG.chest, RIG.hips);
  chest.rotation.set(p.chestTilt, p.chestTwist, -p.curl, "YZX");
  head.position.subVectors(RIG.head, RIG.chest);
  head.position.x += p.headX;
  head.position.y += p.headY;
  head.rotation.set(p.headTilt, 0, -p.nod, "YZX");

  belly.position.subVectors(RIG.belly, RIG.hips);
  belly.position.x += clamp(f.bellyX.x, BELLY.max);
  belly.position.y += clamp(f.bellyY.x, BELLY.max);
  belly.position.z += clamp(f.bellyZ.x, BELLY.max);
  belly.scale.setScalar(p.puff);
  // They hang straight down, however he leans.
  strands.rotation.set(
    clamp(f.strandZ.x, STRANDS.max) - p.tilt,
    0,
    Math.max(-0.15, clamp(f.strandX.x, STRANDS.max) + p.lean),
  );

  // Hidden inside him until he curls up.
  const curled = smooth(f.tuck);
  ball.scale.setScalar(0.1 + 0.9 * curled);
  // A little smaller, so he stays inside.
  hips.scale.setScalar(1 - 0.1 * curled);
  strands.scale.setScalar(1 - 0.9 * curled);

  hips.updateMatrix();
  chest.updateMatrix();
  chestMatrix.multiplyMatrices(hips.matrix, chest.matrix);
  for (const s of SIDES) {
    const right = s === 1;
    from.subVectors(RIG.shoulder, RIG.chest);
    from.z *= s;
    from.applyMatrix4(chestMatrix);
    to.set(right ? p.handRX : p.handLX, right ? p.handRY : p.handLY, right ? p.handRZ : p.handLZ);
    pole.set(-0.5, -0.25, s);
    bendLimb(from, to, RIG.arm, RIG.fore, pole, joint, end);
    hang(right ? bones.armR : bones.armL, from, joint);
    hang(right ? bones.foreR : bones.foreL, joint, end);

    from.subVectors(RIG.hip, RIG.hips);
    from.z *= s;
    from.applyMatrix4(hips.matrix);
    to.set(right ? p.footRX : p.footLX, right ? p.footRY : p.footLY, right ? p.footRZ : p.footLZ);
    to.y += RIG.ankle;
    pole.set(1, 0, s * 0.8);
    bendLimb(from, to, RIG.thigh, RIG.shin, pole, joint, end);
    hang(right ? bones.thighR : bones.thighL, from, joint);
    hang(right ? bones.shinR : bones.shinL, joint, end);
    const foot = right ? bones.footR : bones.footL;
    foot.position.copy(end);
    foot.rotation.set(0, -s * 0.35, -(right ? p.toeR : p.toeL), "YZX");
  }
}

/** Draws the match's wrestlers in `scene`; `colors` maps player ids to their colours. */
export function createWrestlers(
  scene: Scene,
  match: SumoMatch,
  colors: Record<string, string>,
): Wrestlers {
  const count = match.wrestlers.length;
  const group = new Group();
  scene.add(group);
  const bodyGeometry = buildWrestlerBody();
  const outline = extremes(bodyGeometry);
  const studGeometry = buildStuds();
  const studMaterial = toyMaterial({ color: PALETTE.rim });
  const inverses = boneInverses();
  const figures = new Map<string, Figure>();
  match.wrestlers.forEach((w, i) => {
    const studs = new Mesh(studGeometry, studMaterial);
    studs.castShadow = true;
    const f = newFigure(bodyGeometry, studs, inverses, i, colors[w.id] ?? NO_COLOR);
    group.add(f.root, f.mesh);
    figures.set(w.id, f);
  });

  // Not tone mapped: the player colours are the most saturated things on screen.
  const markMaterial = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const starMaterial = new MeshBasicMaterial({ color: PALETTE.gold, toneMapped: false });
  const instanced = (g: BufferGeometry, m: MeshBasicMaterial, n: number) => {
    const mesh = new InstancedMesh(g, m, n);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const rings = instanced(ringGeometry(), markMaterial, count);
  const pointers = instanced(pointerGeometry(), markMaterial, count);
  // Facing up the TV, his own body covers the pointer: there it shines through.
  const ghostMaterial = new MeshBasicMaterial({
    toneMapped: false,
    transparent: true,
    opacity: 0.5,
    depthFunc: GreaterDepth,
    depthWrite: false,
  });
  // Above the ring and the pointer itself, so only what stands on the floor covers it.
  const ghosts = instanced(markGeometry([[dart(1, 0.33), 0.06, 1]]), ghostMaterial, count);
  const stars = instanced(starGeometry(), starMaterial, count * STARS.count);
  const marks = [rings, pointers, ghosts, stars];
  [...figures.values()].forEach((f, i) => {
    rings.setColorAt(i, f.color);
    pointers.setColorAt(i, f.color);
  });

  ghosts.instanceMatrix = pointers.instanceMatrix;
  ghosts.instanceColor = pointers.instanceColor;

  /** Whose shockwave the coming hits belong to, and whom it has thrown so far. */
  let blaster: string | null = null;
  const thrown = new Set<string>();

  const squashBoth = (e: Extract<SumoEvent, { type: "hit" }>) => {
    // A shockwave reports one hit per victim right after its pickup; it does not hit its maker.
    const wave = e.by === blaster && !thrown.has(e.to);
    if (wave) {
      thrown.add(e.to);
    } else {
      blaster = null;
    }
    // Along the line between them: a shockwave's hits are placed on the victims themselves.
    const by = match.wrestlers.find((x) => x.id === e.by)!;
    const to = match.wrestlers.find((x) => x.id === e.to)!;
    const dx = to.pos.x - by.pos.x;
    const dy = to.pos.y - by.pos.y;
    const speed = SQUASH.hit * (0.3 + 0.7 * e.force);
    hit(figures.get(e.to)!, dx, dy, speed);
    if (!wave) {
      hit(figures.get(e.by)!, dx, dy, speed);
    }
  };

  const onEvent = (e: SumoEvent) => {
    if (e.type === "hit") {
      squashBoth(e);
      return;
    }
    blaster = e.type === "pickup" && e.kind === "shockwave" ? e.id : null;
    thrown.clear();
    if (e.type === "round") {
      for (const w of match.wrestlers) {
        reset(figures.get(w.id)!, w);
      }
    } else if (e.type === "launch") {
      const w = match.wrestlers.find((x) => x.id === e.id)!;
      const speed = -SQUASH.launch * (0.4 + 0.6 * e.power);
      hit(figures.get(e.id)!, Math.cos(w.heading), Math.sin(w.heading), speed);
    } else if (e.type === "drum") {
      const w = match.wrestlers.find((x) => x.id === e.id)!;
      hit(figures.get(e.id)!, w.pos.x - e.pos.x, w.pos.y - e.pos.y, SQUASH.drum);
    }
  };

  const move = (w: Wrestler, f: Figure, dt: number) => {
    f.clock += dt;
    // His steps and rolls follow the way he is drawn, not the raw one.
    const dx = at.x - f.last.x;
    const dz = at.y - f.last.y;
    f.last.x = at.x;
    f.last.y = at.y;
    const cos = Math.cos(at.heading);
    const sin = Math.sin(at.heading);
    const speed = Math.hypot(w.vel.x, w.vel.y);

    // What he does, and how far he is into it.
    const kind: PoseKind = w.mode === "walk" && w.knocked > 0 ? "skid" : w.mode;
    if (kind !== f.kind) {
      f.kind = kind;
      f.blend = 0;
      Object.assign(f.from, f.pose);
    }
    f.blend = Math.min(1, f.blend + dt / BLEND[kind]);
    if (kind === "walk") {
      f.phase = walkPhase(f.phase, (dx * cos + dz * sin) / (BODY * f.size.x));
    }
    const stride = kind === "walk" ? Math.min(1, speed / SUMO.walk.speed) : 0;
    f.stride += (stride - f.stride) * ease(dt, 0.08);

    // Weight: flesh and strands lag every change of speed.
    const forward = w.vel.x * cos + w.vel.y * sin;
    const side = w.vel.y * cos - w.vel.x * sin;
    const df = forward - f.forward;
    const ds = side - f.side;
    f.forward = forward;
    f.side = side;
    f.bellyX.v -= clamp(df, 8) * BELLY.lag;
    f.bellyZ.v -= clamp(ds, 8) * BELLY.lag;
    f.strandX.v -= clamp(df, 8) * STRANDS.lag;
    f.strandZ.v += clamp(ds, 8) * STRANDS.lag;

    input.modeTime = Math.max(0, w.modeTime - (1 - match.fraction) * SUMO.step);
    input.power = at.power;
    input.phase = f.phase;
    input.stride = f.stride;
    input.clock = f.clock;
    input.slideX = forward / 6;
    input.slideZ = side / 6;
    poseFor(kind, input, f.pose);
    blendPose(f.from, f.pose, smooth(f.blend), f.pose);
    if (dt > 0) {
      const rise = (f.pose.hipY - f.hipY) / dt;
      f.bellyY.v -= clamp(rise - f.rise, 3) * 0.7;
      f.rise = rise;
    }
    f.hipY = f.pose.hipY;

    stepSpring(f.bellyX, BELLY.rate, BELLY.damping, dt);
    stepSpring(f.bellyY, BELLY.rate, BELLY.damping, dt);
    stepSpring(f.bellyZ, BELLY.rate, BELLY.damping, dt);
    stepSpring(f.strandX, STRANDS.rate, STRANDS.damping, dt);
    stepSpring(f.strandZ, STRANDS.rate, STRANDS.damping, dt);
    stepSpring(f.squash, SQUASH.rate, SQUASH.damping, dt);
    stepSpring(f.drop, SQUASH.rate, SQUASH.damping, dt);

    const size = w.giant > 0 ? SUMO.giant.scale : 1;
    f.size.x -= size;
    stepSpring(f.size, GROW.rate, GROW.damping, dt);
    f.size.x += size;

    // The ball rolls true to the floor; afterwards he comes undone rolling on until upright.
    yaw.setFromAxisAngle(UP, -at.heading);
    if (w.mode === "roll") {
      // From how he was last drawn: his heading may already have bounced off something.
      f.tuck = Math.min(1, f.tuck + dt / TUCK);
      f.undone = 0;
      rollBy(f.turn, dx, dz, SUMO.radius * f.size.x);
    } else {
      if (f.undone === 0) {
        f.roll = splitRoll(q.copy(yaw).invert().multiply(f.turn), f.rest);
        f.drop.v = SQUASH.land;
      }
      // The crumb keeps a frame of no time from starting this again.
      f.undone = Math.min(1, f.undone + dt / UNTUCK + 1e-6);
      f.tuck = Math.max(0, f.tuck - dt / UNTUCK);
      const left = 1 - smooth(f.undone);
      f.turn.copy(yaw).multiply(q.copy(FLAT).slerp(f.rest, left));
      f.turn.multiply(q.setFromAxisAngle(SIDE, f.roll * left));
    }
  };

  const place = (w: Wrestler, f: Figure, i: number, dt: number) => {
    const visible = w.height > SUMO.fall.gone;
    f.root.visible = f.mesh.visible = visible;
    f.root.position.set(at.x, at.height, at.y);
    const wide = BODY * f.size.x;
    f.root.scale.setScalar(wide);
    const s = clamp(f.squash.x, SQUASH.max);
    const d = clamp(f.drop.x, SQUASH.max);
    f.press.scale.set((1 - s) * (1 + d / 2), (1 + s / 2) * (1 - d), (1 + s / 2) * (1 + d / 2));
    f.body.quaternion.copy(f.turn).multiply(q.setFromAxisAngle(SIDE, -f.pose.tumble));
    applyPose(f);

    // Straining: glows, and flickers just before he loses it.
    const late = w.mode === "charge" && w.modeTime > SUMO.charge.full;
    const flicker = late ? 0.72 + 0.28 * Math.sin(f.clock * GLOW.warn) : 1;
    const glow = w.mode === "charge" ? at.power * at.power * flicker : 0;
    f.dyes.glow.value += (glow - f.dyes.glow.value) * ease(dt, late ? 0.01 : 0.06);

    f.studSize += ((w.spikes > 0 ? 1 : 0) - f.studSize) * ease(dt, 0.07);
    f.studs.visible = f.studSize > 0.02;
    // They grow out of the skin.
    f.studs.scale.setScalar(0.7 + 0.3 * f.studSize);
    f.studs.position.copy(RIG.chest).multiplyScalar(-f.studs.scale.x);

    f.root.updateMatrixWorld(true);
    // Head over heels he rests on whatever is lowest; once he falls there is no floor to rest on.
    if (w.mode === "out") {
      f.lift *= 1 - ease(dt, 0.1);
    } else {
      f.lift = f.tuck > 0 || f.undone < 1 ? SOLE - lowestPoint(f, outline) : 0;
    }
    f.root.position.y += f.lift;
    f.root.updateMatrixWorld(true);
    f.head.set(0, RIG.top + 0.12, 0).applyMatrix4(f.bones.head.matrixWorld);
    // A name circling a rolling ball would be unreadable: it waits above.
    const above = at.height + 2 * SUMO.radius * f.size.x + 0.2 * wide;
    const tucked = smooth(f.tuck);
    f.head.x += (at.x - f.head.x) * tucked;
    f.head.y += (above - f.head.y) * tucked;
    f.head.z += (at.y - f.head.z) * tucked;

    if (w.mode === "out") {
      rings.setMatrixAt(i, HIDDEN);
      pointers.setMatrixAt(i, HIDDEN);
    } else {
      matrix.compose(from.set(at.x, RING.y, at.y), yaw, scale.setScalar(wide));
      rings.setMatrixAt(i, matrix);
      const reach = (RING.inner + 0.05) * wide;
      from.set(
        at.x + Math.cos(at.heading) * reach,
        RING.y - 0.012, // its tail goes under the ring
        at.y + Math.sin(at.heading) * reach,
      );
      const long = RING.tail + (w.mode === "charge" ? at.power * RING.reach : 0);
      // It grows with the charge itself, and only shrinks back softly.
      f.pointer = Math.max(long, f.pointer + (long - f.pointer) * ease(dt, 0.06));
      pointers.setMatrixAt(i, matrix.compose(from, yaw, scale.set(f.pointer * wide, 1, wide)));
      pointers.setColorAt(i, tint.copy(f.color).multiplyScalar(1 + 0.5 * f.dyes.glow.value));
    }

    f.stars += ((w.mode === "dizzy" ? 1 : 0) - f.stars) * ease(dt, 0.08);
    for (let k = 0; k < STARS.count; k++) {
      const slot = i * STARS.count + k;
      if (f.stars < 0.02) {
        stars.setMatrixAt(slot, HIDDEN);
        continue;
      }
      const a = f.clock * STARS.rate + (k / STARS.count) * 2 * Math.PI;
      from.set(
        f.head.x + Math.cos(a) * STARS.orbit * wide,
        f.head.y + (0.07 * Math.sin(a * 2) - 0.12) * wide,
        f.head.z + Math.sin(a) * STARS.orbit * wide,
      );
      q.setFromAxisAngle(UP, f.clock * 3 + k);
      stars.setMatrixAt(slot, matrix.compose(from, q, scale.setScalar(f.stars * wide)));
    }
  };

  const update = (events: Array<SumoEvent>, dt: number) => {
    events.forEach(onEvent);
    blaster = null; // a shockwave's hits come with its pickup, never in a later frame
    let dizzy = false;
    match.wrestlers.forEach((w, i) => {
      const f = figures.get(w.id)!;
      drawnAt(match, w, at);
      move(w, f, dt);
      place(w, f, i, dt);
      dizzy ||= f.stars >= 0.02;
    });
    stars.visible = dizzy;
    for (const mesh of marks) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    pointers.instanceColor!.needsUpdate = true;
  };

  for (const w of match.wrestlers) {
    reset(figures.get(w.id)!, w);
  }
  update([], 0);

  return {
    update,
    head: (id) => figures.get(id)!.head,
    dispose() {
      scene.remove(group);
      for (const f of figures.values()) {
        f.mesh.material.dispose();
        f.mesh.skeleton.dispose();
      }
      for (const mesh of marks) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const x of [
        bodyGeometry,
        studGeometry,
        studMaterial,
        markMaterial,
        ghostMaterial,
        starMaterial,
      ]) {
        x.dispose();
      }
    },
  };
}
