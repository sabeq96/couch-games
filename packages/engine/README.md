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
- **Input**: a player's `world.input(id)` gives named `axis(name)` (−1…1), `held(name)` and `pressed(name)`. The game's controller layout (`tilt`, `dpad`, `kart`) turns device messages into those names; games never read raw messages.
- **Colliders**: the built-in `Collider` script gives a node a Rapier shape (cuboid, ball, capsule, cylinder, cone, convex hull or trimesh) in a named group; `world.contacts(a, b)` lists touching pairs. Rapier only detects: there are no bodies and no stepping.
- **Game shell**: `defineSceneGame` owns the canvas, renderer, resize, frame loop (with a capped `dt`), input routing and teardown.

The only built-in script is `Collider`. Its name is reserved: a game script with that name throws. Meshes, lights and cameras are plain Three.js objects in the scene.

## Scenes and runtime objects

Place what is static in the editor (meshes, lights, cameras, groups, scripts and their params) and let scripts generate what is dynamic (sparks, trails, glow lights). The scene file is Three.js's own JSON, so anything Three.js's `ObjectLoader` reads is allowed.

- A node lists its scripts in `userData.scripts`, in the order they are built: `{ "type": "Collider", "params": { "group": "paddle" } }`. `params` holds only values that differ from the defaults. A script finds a sibling on the same node with `this.get(Cls)` (`undefined` if there is none).
- Whatever a script adds in `build()` or `ready()`, and whatever `world.spawn` makes, is flagged `userData.runtime = true`. `writeScene` skips flagged objects, so saving after Play or after `build()` never writes them. A script that wants an object saved must be in the scene file, not made by code.
- A script must not look up other nodes by name (see the rules); a script that needs one of its own children by name (Pong: `meshNamed(this.node, "Shield mesh")`) throws a clear error when it is missing.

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

Add it to `games` in `packages/games/src/index.ts` so the launcher lists it, and to `sceneGames` in the same file so the editor can edit and play it. A scene naming an unknown script or param doesn't fail when the game is defined: `play` / `create` throw (`Unknown script "X" on node "Path/To/Node"`, `Unknown param "p" for script "X" on node "…"`) when the game starts, and the editor shows the message in a red banner. A test that calls `game.create(ctx)` catches it. A scene that isn't Three.js JSON throws at definition.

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

Add a `Collider` to the node (or a child node) of each thing. The shell starts Rapier before it builds the world (`initPhysics()`); `createWorld`, for headless tests, does the same and is async. In a system:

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

`normal` is a unit vector from `b` to `a`; `depth` is how far to move `a` out (0 when just touching). `contacts(g, g)` lists each pair once and never pairs a collider with itself. A collider follows its node's world position, rotation and scale, and its Rapier shape is rebuilt when its params or the node's scale change (a paddle that grows changes `hz`). Its wireframe is a runtime child, hidden in play. Contacts are queried shape against shape; there are no bodies, no velocities and no stepping, so nothing pushes apart or moves unless a system moves it.

#### `Collider` params

| Param            | Default   | Meaning                                                                                                       |
| ---------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| `shape`          | `cuboid`  | `cuboid`, `ball`, `capsule`, `cylinder`, `cone`, `convexHull` or `trimesh`.                                   |
| `hx`, `hy`, `hz` | `0.5`     | Cuboid half-extents along x, y, z.                                                                            |
| `radius`         | `0.5`     | Ball radius; capsule, cylinder and cone radius across x/z (scaled by the larger of the node's x and z scale). |
| `halfHeight`     | `0.5`     | Capsule, cylinder and cone half-height along y (capsule: the straight part).                                  |
| `group`          | `default` | The name `world.contacts` selects by.                                                                         |
| `ox`, `oy`, `oz` | `0`       | Offset of the shape from the node's origin, in the node's local units.                                        |

`convexHull` and `trimesh` take their points from the node's own geometry, so the node must be a mesh (otherwise `contacts` throws `collider "…" needs a mesh`). The node's world scale applies to every size.

### Read player input

```ts
export const movePaddles: System = (world, dt) => {
  for (const player of world.players) {
    const input = world.input(player.id);
    const paddle = world.all(Paddle)[player.index];
    paddle.node.position.z += input.axis("tilt") * 4 * dt;
    if (input.pressed("fire")) {
      // …only on the frame the button went down
    }
  }
};
```

`axis`, `held` and `pressed` return `0` / `false` for a name the layout doesn't have or a player who sent nothing. `pressed` is true for one frame; `held` lasts until release. The game's `controller` picks the layout:

| Layout | Axes    | Buttons                  | Device message                                 | Keyboard, player 1             | Keyboard, player 2      |
| ------ | ------- | ------------------------ | ---------------------------------------------- | ------------------------------ | ----------------------- |
| `tilt` | `tilt`  | none                     | `{ tilt: number }`                             | `W` / `S` (up −1, down +1)     | `ArrowUp` / `ArrowDown` |
| `dpad` | none    | `up down left right a b` | `{ dpad: "up" }` or `{ button: "a" }` (a tap)  | arrows, `Enter` = a, `Esc` = b | none                    |
| `kart` | `steer` | `gas`, `brake`, `item`   | `{ tilt }`, `{ button, down: boolean }` (held) | none yet                       | none                    |

Messages of the wrong shape or with an unknown name are ignored. The editor's Play mode and the engine's `createKeyboard(layout, playerIds)` turn keys into the same device messages: a held axis key moves its axis at 4 per second toward ±1 and back to 0 on release; letter keys read the same with Shift or CapsLock (`normalizeKey`). A layout with no keys (kart) has no keyboard players, so the editor disables Play for it.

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
  lastSide: "left" | "right" | undefined;

  update() {
    for (const goal of this.world.events().filter(isGoal)) {
      this.lastSide = goal.side; // start a flash, a sound, a banner…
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
  layout: "tilt",
  random: () => 0.5,
});
world.setInput("p1", { tilt: 1 }); // a device message, as the layout reads it
world.step(1 / 60);
expect(world.first(Puck).node.position.x).toBeGreaterThan(0);
```

Tests may set exact state on script instances after `createWorld` (a puck's position and velocity) before stepping.

### Use the editor

Run `npm run dev` at the repo root and open the editor on port 5175. Pick a game, then:

- **Add** menu: a group, a mesh (box, sphere, cylinder, cone, capsule, torus, plane, circle, ring), a light (ambient, hemisphere, directional, point, spot) or a perspective camera. The inspector edits the object's transform, its type's own properties, its material and geometry, and its scripts (add, remove, params).
- **Shared materials and geometries stay shared.** Editing one that several objects use changes all of them, the inspector says "shared by N objects", and the saved file keeps one copy. There is no make-unique button; a script can clone at runtime (`mesh.material = mesh.material.clone()`), and the clone is not saved.
- **Save** (Ctrl+S) writes `packages/games/src/<game>/scene.json`; Ctrl+Z / Ctrl+Shift+Z undo and redo; unsaved changes survive a reload as a draft. If the scene shown names an unknown script or param (a saved file after a rename in code), or a script's `build()` throws, the viewport shows a red banner with the message instead of a blank page. A draft that no longer fits the scripts is dropped, with a toast, and the saved file is shown instead.
- **Play** runs the edited scene (saved or not) with keyboard players, in place of the edit view; keys are those of the layout table above.

The editor is dev-only and never deployed.

#### Known limits

- No physics simulation: colliders only detect.
- Geometry editing in the inspector covers the geometry types in the Add menu; other geometries show but are not editable.
- Pong's rounded paddles are made in `ready()`; the editor shows them as plain boxes (`RoundedBoxGeometry` has no JSON loader).
- Kart is not on the engine yet and has no keyboard map, so it can't be edited or played here.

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
├─ Left paddle       Paddle       side: left; Collider group: paddle (child: Paddle mesh)
├─ Right paddle      Paddle       side: right; Collider group: paddle
├─ Ball              Ball         Collider group: ball
├─ Bonus ball        Ball         bonus: true (multiball; waits inactive); Collider group: ball
├─ Power-up          PowerUp      Collider ball, group: powerup
├─ Left shield       Shield       side: left; Collider group: shield
├─ Right shield      Shield       side: right; Collider group: shield
├─ Arena             Arena        floor, grids, lines, walls, goal lines
├─ Ambient light     (a plain Three.js AmbientLight)
├─ Key light         (a plain Three.js DirectionalLight)
├─ Camera            CourtCamera
├─ Ball trail        Trail
├─ Bonus ball trail  Trail        bonus: true
├─ Sparks            Sparks
└─ HUD               Hud
```

### Scripts

- `Match`: the match state (score, effects, timers, winner). No visuals.
- `Paddle`, `Ball`, `PowerUp`, `Shield`: their state (positions in field units over the node's x/z) and their look. The scene holds their meshes (`Paddle mesh`, `Shield mesh`…) in a neutral grey; `build()` finds them and adds lights; player colours go on in `ready()`; per-frame glow, pulse and visibility in `update()`. Their colliders are plain `Collider` scripts in the scene.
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
  #mesh!: Mesh;
  #material!: MeshBasicMaterial;
  #time = 0;

  build() {
    this.#mesh = meshNamed(this.node, "Shield mesh"); // placed in the scene, neutral grey
    this.#material = basicMaterial(this.#mesh);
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
