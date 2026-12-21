# @couch/engine

A small node / script / system engine on Three.js. A game is a scene file (a Three.js object tree in Three.js's JSON), the scripts its nodes carry, and the systems that run its rules. `defineSceneGame` turns those into the launcher's `GameDefinition`.

## Concepts

- **Node**: any Three.js `Object3D` (group, mesh, light, camera…). The scene file holds it as Three.js writes it. A node with no script is a plain object.
- **Script**: a class attached to a node; a node lists any number of scripts in `userData.scripts` (`[{ type, params }]`), and a script finds a sibling with `this.get(Cls)`. It has params (declared defaults, set per node in the scene) and four lifecycle methods, all optional: `build()`, `ready()`, `update(dt)`, `destroy()`.
- **System**: a plain function `(world, dt) => void` for a rule that spans nodes (movement, bounces, scoring).
- **Scene**: Three.js JSON (`SceneJson`, what `Object3D.toJSON()` returns). `readScene` makes the tree, `writeScene` serialises it again without runtime objects, `formatScene` gives the file text.
- **Runtime objects**: whatever scripts add (in `build()`, `ready()`, or by `spawn`) gets `userData.runtime = true` and is never saved.
- **World**: a scene in play. Systems and scripts use it to query scripts, read input and players, emit events, spawn and remove nodes, query contacts and end the game.
- **Events**: plain objects `{ type, ... }` emitted by systems, read by scripts that make effects (sparks, shake, HUD).
- **Colliders**: the built-in `Collider` script gives a node a Rapier shape (cuboid, ball, capsule, cylinder, cone, convex hull or trimesh) in a named group; `world.contacts(a, b)` lists touching pairs. Rapier only detects: there are no bodies and no stepping.
- **Game shell**: `defineSceneGame` owns the canvas, renderer, resize, frame loop (with a capped `dt`), input routing and teardown.

The only built-in script is `Collider`. Its name is reserved: a game script with that name throws. Meshes, lights and cameras are plain Three.js objects in the scene.

## Frame order

Each frame (`world.step(dt)`):

1. Systems run, in the order the game lists them, in substeps of at most `maxStep` (`dt` split equally).
2. Every script's `update(dt)` runs once, in tree order, with the whole frame's `dt`.
3. Events are dropped.

A system's event is seen by scripts in the same frame. A script's event is seen by systems and scripts in the next frame.

## How to

### Add a game

```ts
// packages/games/src/hockey/index.ts
import { defineSceneGame } from "@couch/engine";
import scene from "./scene.json";

export const hockey = defineSceneGame({
  id: "hockey",
  name: "Hockey",
  minPlayers: 2,
  maxPlayers: 2,
  controller: "tilt",
  scene,
  scripts: { Puck, Stick },
  systems: [moveSticks, movePuck, bounces, scoring],
  maxDt: 1 / 30, // s; a stalled tab resumes without a huge step
  maxStep: 1 / 120, // s; a fast puck can't skip through a stick
});
```

Add it to `games` in `packages/games/src/index.ts`. A scene naming an unknown script or param throws (`Unknown script "X" on node "Path/To/Node"`, `Unknown param "p" for script "X" on node "…"`) when the module loads, so a test that imports the game catches it.

For custom drawing (post-processing, split screen) pass `render: ({ renderer, scene, world, camera }) => ({ resize, render, dispose })`. Without it the shell draws `world.root` from the first `PerspectiveCamera` in the scene.

### Add a script with params

```ts
type PuckParams = { radius: number; color: string; side: "left" | "right" };

export class Puck extends Script<PuckParams> {
  static params = {
    radius: 0.2,
    color: "#ffffff",
    side: { choice: ["left", "right"], value: "left" },
  };
  velocity = new Vector3();

  build() {
    const { radius, color } = this.params;
    this.node.add(new Mesh(new SphereGeometry(radius), new MeshStandardMaterial({ color })));
  }
}
```

Param types come from the default: number, string, boolean, colour (a string starting `#`), or a choice. Declare the params type with `type`, not `interface`: an interface doesn't fit `Record<string, ParamValue>`, so the class can't go in a registry. Register the script by name in the game's `scripts`; that name is what the scene stores.

### Add a system

```ts
export const movePuck: System = (world, dt) => {
  for (const puck of world.all(Puck)) {
    puck.node.position.addScaledVector(puck.velocity, dt);
  }
};
```

### React to a contact

Add a `Collider` to the node (or a child node) of each thing. `createWorld` is async: it starts Rapier first. In a system:

```ts
export const bounces: System = (world) => {
  world.root.updateMatrixWorld(); // contacts read matrixWorld
  for (const { a, normal, depth } of world.contacts("puck", "stick")) {
    const puck = a.owner(Puck); // the Puck script on this node or the nearest ancestor
    if (puck === undefined) {
      continue;
    }
    puck.node.position.x += normal.x * depth;
    puck.node.position.z += normal.z * depth;
    const along = puck.velocity.x * normal.x + puck.velocity.z * normal.z;
    if (along < 0) {
      puck.velocity.x -= 2 * along * normal.x; // reflect off the stick
      puck.velocity.z -= 2 * along * normal.z;
    }
  }
};
```

`normal` is a unit vector from `b` to `a`; `depth` is how far to move `a` out (0 when just touching). A collider follows its node's world position, rotation and scale, and is rebuilt when its params change (a paddle that grows changes `hz`). Its wireframe is a runtime child, hidden in play.

### Emit and read events

```ts
interface Goal extends GameEvent {
  type: "goal";
  side: "left" | "right";
}
const isGoal = (e: GameEvent): e is Goal => e.type === "goal";

// A system emits it.
export const scoring: System = (world) => {
  const goal: Goal = { type: "goal", side: "left" };
  world.emit(goal);
};

// An effect script reacts to it.
export class GoalFlash extends Script {
  update() {
    for (const goal of this.world.events().filter(isGoal)) {
      console.log(`goal on the ${goal.side}`); // start a flash, a sound, a banner…
    }
  }
}
```

### Spawn and remove nodes

```ts
const bonus = world.spawn("Puck", { color: "#ffcc00" }); // build() then ready(); returns the script
world.remove(bonus.node); // destroy() on it and its children, then detached
```

### Test a game headlessly

No canvas or WebGL is needed: build the world and step it.

```ts
const world = await createWorld({
  scene,
  scripts: { Puck, Stick },
  systems,
  players,
  random: () => 0.5,
});
world.setInput("p1", { tilt: 1 });
world.step(1 / 60);
expect(world.first(Puck).node.position.x).toBeGreaterThan(0);
```

Tests may set exact state on script instances after `createWorld` (a puck's position and velocity) before stepping.

### Use the editor

Run `npm run dev` at the repo root and open the editor on port 5175. Pick a game, place and tune nodes, Save writes `packages/games/src/<game>/scene.json`. Play runs the edited scene with keyboard players. The editor is dev-only and never deployed.

## The rules

- **Visuals in `build()`, behaviour in `ready()` / `update()`.** `build()` also runs in the editor, with no world: no timers, input or players there.
- **Player-dependent looks in `ready()`** (a paddle in its player's colour); `build()` stays neutral.
- **Rules across nodes live in systems**, not in one script reaching into others.
- **Never look nodes up by name.** Use `world.all(Cls)` / `world.first(Cls)`, `collider.owner(Cls)` and params.
- **Effects listen to events**; the system that caused them doesn't call into them.
- **Colliders detect, systems respond.** No physics: nothing pushes apart on its own.
- **The scene stores only what differs from defaults.** Change a default in code and every node using it follows.

## Worked example: Pong

Pong lives in `packages/games/src/pong/`: `scene.json`, `scripts/`, `systems/`, a short `index.ts`, plus `rules.ts` (field sizes and speeds, the `MatchEvent` union), `powerups.ts` (power-up tuning), `look.ts` (shared colours and sizes for the visuals) and `bloom.ts` (its render hook).

### Scene tree

```
Pong                 Match        score, effects, serve and power-up timers
├─ Left paddle       Paddle       side: left; Collider group: paddle
├─ Right paddle      Paddle       side: right; Collider group: paddle
├─ Ball              Ball         Collider group: ball
├─ Bonus ball        Ball         bonus: true (multiball; waits inactive); Collider group: ball
├─ Power-up          PowerUp      Collider ball, group: powerup
├─ Left shield       Shield       side: left; Collider group: shield
├─ Right shield      Shield       side: right; Collider group: shield
├─ Arena             Arena        floor, grids, lines, walls, goal lines
├─ Ambient light     AmbientLight
├─ Key light         DirectionalLight
├─ Camera            CourtCamera
├─ Ball trail        Trail
├─ Bonus ball trail  Trail        bonus: true
├─ Sparks            Sparks
└─ HUD               Hud
```

### Scripts

- `Match`: the match state (score, effects, timers, winner). No visuals.
- `Paddle`, `Ball`, `PowerUp`, `Shield`: their state (positions in field units over the node's x/z) and their look. Meshes and lights in `build()` in a neutral grey; player colours in `ready()`; per-frame glow, pulse and visibility in `update()`.
- `Arena`: the court. A wall flashes when the main ball's vertical direction flips on its half; walls take the scorer's colour on `point`; it exposes `pointGlow`, which the bloom follows.
- `CourtCamera`: Pong's own camera. `fit(width, height)` keeps the court in view at any aspect ratio; it shakes on `hit`, `shieldSave` and `point`.
- `Trail`, `Sparks`: effects driven by the balls and by events.
- `Hud`: the HTML overlay (names, score, power-up badges, banners), created in `ready()` under `world.container`, removed in `destroy()`.

Effects use `Math.random`, not `world.random()`, so they never change the match's random sequence.

### Systems, in order

`paddles` (tilt to paddle), `serve`, `ballMotion` (speed, walls), `bounces` (paddles and shields; emits `hit`, `shieldSave`), `powerups` (spawn, pickup; emits `pickup`), `scoring` (emits `point`), `ending` (calls `world.end` a second after the winning point).

### One system

```ts
// systems/serve.ts
export const serve: System = (world, dt) => {
  const match = world.first(Match);
  if (match.winner || match.serveTimer <= 0) {
    return;
  }
  match.serveTimer -= dt;
  if (match.serveTimer > 0) {
    return;
  }
  const ball = mainBall(world);
  const dir = world.random() < 0.5 ? -1 : 1;
  const angle = (world.random() * 2 - 1) * MAX_SERVE_ANGLE;
  ball.vx = dir * Math.cos(angle) * BASE_SPEED;
  ball.vy = Math.sin(angle) * BASE_SPEED;
  match.sinceServe = 0;
};
```

### One script

```ts
// scripts/Shield.ts
export class Shield extends Script<ShieldParams> {
  static params = { side: { choice: ["left", "right"], value: "left" } };
  #material = new MeshBasicMaterial({ color: glow(NO_COLOR, 1.6), transparent: true /* … */ });
  #mesh = new Mesh(new BoxGeometry(SHIELD.width * S, 0.24, SHIELD.height * S), this.#material);
  #time = 0;

  build() {
    this.#mesh.position.y = 0.12;
    this.node.add(this.#mesh); // neutral: the editor shows it like this
  }

  ready() {
    this.#material.color.copy(glow(sideColor(this.world, this.params.side), 1.6));
  }

  update(dt: number) {
    this.#time += dt;
    this.#mesh.visible = this.world.first(Match).effects[this.params.side].shield !== undefined;
    this.#material.opacity = 0.55 + 0.2 * Math.sin(this.#time * 14);
  }
}
```

### Render hook

`bloom.ts` sets tone mapping, background and fog, and draws through `EffectComposer` → `UnrealBloomPass` → `OutputPass` from `world.first(CourtCamera).camera`. Its `resize` calls `CourtCamera.fit`; its `render` raises the bloom with `world.first(Arena).pointGlow`.

### Tests

`game.test.ts` builds the scene headlessly with `createWorld` and steps it. Visual scripts run there too, so they must not need a page: anything drawn on a canvas or added to the DOM waits for `world.container` in `ready()`.
