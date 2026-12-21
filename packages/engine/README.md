# @couch/engine

A small node / script / system engine on Three.js. A game is a scene file (a tree of nodes), the scripts its nodes carry, and the systems that run its rules. `defineSceneGame` turns those into the launcher's `GameDefinition`.

## Concepts

- **Node**: a Three.js `Object3D`. Name, position, rotation, scale and children come from the scene file. A node with no script is a plain group.
- **Script**: a class attached to one node (at most one per node). It has params (declared defaults, set per node in the scene) and four lifecycle methods, all optional: `build()`, `ready()`, `update(dt)`, `destroy()`.
- **System**: a plain function `(world, dt) => void` for a rule that spans nodes (movement, bounces, scoring).
- **Scene**: the JSON file (`SceneFile`) listing the node tree, each node's script and the params that differ from defaults.
- **World**: a scene in play. Systems and scripts use it to query scripts, read input and players, emit events, spawn and remove nodes, check overlaps and end the game.
- **Events**: plain objects `{ type, ... }` emitted by systems, read by scripts that make effects (sparks, shake, HUD).
- **Colliders**: the built-in `Collider` script marks a flat box or circle in a named group; `world.overlaps(a, b)` lists touching pairs.
- **Game shell**: `defineSceneGame` owns the canvas, renderer, resize, frame loop (with a capped `dt`), input routing and teardown.

Built-in scripts, usable in any scene: `Shape` (box, sphere, cylinder, plane), `Light` (ambient, directional, point), `Camera` (what the game renders from) and `Collider`. Their names are reserved: a game script with one of these names throws.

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

Add it to `games` in `packages/games/src/index.ts`. A scene naming an unknown script or param throws `SceneError` when the module loads, so a test that imports the game catches it.

For custom drawing (post-processing, split screen) pass `render: ({ renderer, scene, world, camera }) => ({ resize, render, dispose })`. Without it the shell draws `world.root` from the first `Camera` script's camera.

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

### React to an overlap

Give each thing a child node carrying a `Collider` (a paddle's hitbox is a child of the paddle). Then, in a system:

```ts
export const bounces: System = (world) => {
  for (const { a, normal, depth } of world.overlaps("puck", "stick")) {
    const puck = a.owner(Puck); // the nearest ancestor's Puck script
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

`normal` points from `b` to `a`; `depth` is how far to move `a` out. Colliders lie flat on x/z at the node's world position and scale. **They ignore rotation**: the editor's outline turns with the node, detection does not.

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
const world = createWorld({ scene, scripts: { Puck, Stick }, systems, players, random: () => 0.5 });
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

_To be written when Pong moves onto the engine._
