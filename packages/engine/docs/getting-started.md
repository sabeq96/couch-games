# Getting started

From an empty folder to a box you move with the keyboard. About 60 lines.

## Install

The engine runs on Three.js and Rapier (a physics library used here only to detect contacts). Install both, and add the engine package (`@couch/engine` in this workspace) with your package manager:

```sh
npm install three @dimforge/rapier3d-compat
```

You also need a bundler that serves TypeScript and handles ES modules, such as Vite.

## The page

`index.html` needs a container with a size. The engine fills it with a canvas.

```html
<div id="app" style="width: 100vw; height: 100vh"></div>
<script type="module" src="./main.ts"></script>
```

## The script

A script is a class attached to a node. `Mover` reads an axis called `move` for an owner called `hero` and slides its node along x. `static params` declares what a scene may set per node; the default's type sets the param's type.

```ts
// mover.ts
import { Script } from "@couch/engine";

type MoverParams = { speed: number };

export class Mover extends Script<MoverParams> {
  static params = { speed: 3 };

  update(dt: number) {
    const move = this.world.input("hero").axis("move");
    this.node.position.x += move * this.params.speed * dt;
  }
}
```

## The scene

A scene is Three.js JSON: what `Object3D.toJSON()` returns. Build one in code (or in any tool that writes Three.js JSON). A node lists its scripts in `userData.scripts`; `params` holds only what differs from the defaults.

```ts
// scene.ts
import {
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from "three";
import type { ScriptEntry } from "@couch/engine";

export function makeScene() {
  const scene = new Scene();

  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.name = "Camera";
  camera.position.set(0, 2, 8);

  const light = new DirectionalLight("#ffffff", 2);
  light.name = "Sun";
  light.position.set(3, 5, 4);

  const hero = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: "#4488ff" }));
  hero.name = "Hero";
  const mover: ScriptEntry = { type: "Mover", params: { speed: 4 } };
  hero.userData.scripts = [mover];

  scene.add(camera, light, hero);
  return scene.toJSON();
}
```

The engine draws from the first `PerspectiveCamera` in the scene and sets its aspect ratio to the container's.

## Input and mount

Input has three parts. **Actions** declare what an owner can do (`move` is an axis). **Bindings** turn messages from a **source** into those actions: `keys` maps keyboard keys. `keyboard: true` makes the shell send the window's key events to the source called `"keyboard"`.

```ts
// input.ts
import { keys } from "@couch/engine";
import type { InputOptions } from "@couch/engine";

// A function, so each world gets fresh bindings: `keys` remembers which keys are down.
export function makeInput(): InputOptions {
  return {
    actions: { move: "axis" },
    bindings: [
      keys("hero", {
        a: { axis: "move", dir: -1 },
        ArrowLeft: { axis: "move", dir: -1 },
        d: { axis: "move", dir: 1 },
        ArrowRight: { axis: "move", dir: 1 },
      }),
    ],
  };
}
```

```ts
// main.ts
import { mount } from "@couch/engine";
import { makeInput } from "./input.ts";
import { Mover } from "./mover.ts";
import { makeScene } from "./scene.ts";

const container = document.getElementById("app");
if (container === null) {
  throw new Error("#app is missing");
}

const game = mount(container, {
  scene: makeScene(),
  scripts: { Mover },
  systems: [],
  input: makeInput(),
  keyboard: true,
});

// Later: game.stop() removes the canvas and listeners and calls every script's destroy().
```

Run it and hold `D`: the box slides right at 4 units a second. If the scene names a script you did not pass in `scripts` (say `"Movr"`), `mount` throws `Unknown script "Movr" on node "Hero"` straight away.

## Test it without a browser

`createWorld` builds the same world with no canvas, so a script can be tested headlessly. It is async because it waits for Rapier.

```ts
import { createWorld } from "@couch/engine";
import { makeInput } from "./input.ts";
import { Mover } from "./mover.ts";
import { makeScene } from "./scene.ts";

const world = await createWorld({
  scene: makeScene(),
  scripts: { Mover },
  systems: [],
  input: makeInput(),
});
world.send("keyboard", { key: "d", down: true });
world.step(0.5);
// world.first(Mover).node.position.x is now 2
```

Call `makeInput()` once per world: bindings such as `keys` remember which keys are down.

## Next steps

- [Concepts](./concepts.md): the model in one read.
- Guides: [scripts](./guides/scripts.md), [systems and events](./guides/systems-and-events.md), [input](./guides/input.md), [colliders](./guides/colliders.md), [services](./guides/services.md), [rendering](./guides/rendering.md), [scenes](./guides/scenes.md).
- [API reference](./api.md).
