# @couch/engine

A small node / script / system engine on Three.js. A game is a scene (a Three.js object tree as JSON), the scripts its nodes carry, and the systems that run its rules. Input is generic: sources send messages, bindings turn them into named actions per owner, and scripts read the actions. `mount` runs it all in a page; `createWorld` runs it headless for tests. Colliders (Rapier) detect contacts; nothing is simulated for you.

```ts
import { Script, keys, mount } from "@couch/engine";

class Mover extends Script<{ speed: number }> {
  static params = { speed: 3 };
  update(dt: number) {
    this.node.position.x += this.world.input("hero").axis("move") * this.params.speed * dt;
  }
}

mount(document.getElementById("app")!, {
  scene, // Three.js JSON: a node with userData.scripts = [{ type: "Mover" }]
  scripts: { Mover },
  systems: [],
  input: {
    actions: { move: "axis" },
    bindings: [keys("hero", { a: { axis: "move", dir: -1 }, d: { axis: "move", dir: 1 } })],
  },
  keyboard: true,
});
```

Install `three`, `@dimforge/rapier3d-compat` and the engine package; the full walk-through is in [Getting started](./docs/getting-started.md).

## Docs

- [Getting started](./docs/getting-started.md): zero to a box you move with the keyboard.
- [Concepts](./docs/concepts.md): nodes, scenes, scripts, systems, world, frame order, events, input, services, colliders, the shell.
- Guides: [scripts](./docs/guides/scripts.md), [systems and events](./docs/guides/systems-and-events.md), [input](./docs/guides/input.md), [colliders](./docs/guides/colliders.md), [services](./docs/guides/services.md), [rendering](./docs/guides/rendering.md), [scenes](./docs/guides/scenes.md).
- [API reference](./docs/api.md): every export.

The docs index is [docs/README.md](./docs/README.md).

## In this repo

The engine is the workspace package `packages/engine`. The couch-specific layer lives in `packages/games/src/couch`: the launcher's game format, the phone controller layouts as input bindings (one source per player, `phone:<id>`), the keyboard stand-in for phones, a `Couch` service for players and game-over, and `defineCouchGame`, which wraps `mount`. Pong and the launcher are built on it, with Pong (`packages/games/src/pong`) as the worked example of scene, scripts, systems and a render hook. The editor (`apps/editor`, `npm run dev`, port 5175) edits and plays the scene of any game defined there. The engine itself knows none of this.
