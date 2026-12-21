# Rendering and the shell

`mount` owns drawing. By default it renders `world.root` from the first `PerspectiveCamera` in the scene with a `WebGLRenderer` (antialiasing on, pixel ratio capped at 1.5), sizes the canvas to its container and keeps every perspective camera's aspect ratio in step.

```ts
const game = mount(container, { scene, scripts, systems });
game.stop(); // listeners, frame loop, world, renderer and canvas, all released
```

## Options that shape the frame loop

| Option    | Default  | Meaning                                                                                                                                                                                    |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `maxDt`   | `1 / 30` | Longest `dt` a frame passes to `world.step`. A tab that was in the background resumes without a huge step. The first frame has `dt` 0.                                                     |
| `maxStep` | none     | Longest system substep. A frame's `dt` is split into equal substeps no longer than this, so fast things cannot tunnel through thin colliders. Scripts' `update` still gets the whole `dt`. |

```ts
mount(container, { scene, scripts, systems, maxDt: 1 / 30, maxStep: 1 / 120 });
```

## Start and stop

The game starts once Rapier is ready (a moment after `mount` returns). Before then `game.send(...)` drops messages; so it does after `stop()`. `stop()` before the start means the game never starts. A scene that names an unknown script or param throws from `mount` itself, before anything starts; an error while starting is logged as `The game did not start:`.

## A custom render hook

Pass `render` to take over drawing, e.g. for post-processing or split screen. It is called once with a context and returns three functions:

```ts
import { Vector2 } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { RenderContext, RenderHook } from "@couch/engine";

export function bloom({ renderer, scene, camera }: RenderContext): RenderHook {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera());
  const bloomPass = new UnrealBloomPass(new Vector2(1, 1), 0.6, 0.4, 0.85);
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  return {
    resize(width, height) {
      composer.setSize(width, height);
    },
    render() {
      composer.render();
    },
    dispose() {
      composer.dispose();
    },
  };
}

mount(container, { scene, scripts, systems, render: bloom });
```

`RenderContext` is `{ renderer, scene, world, camera }`:

- `scene` is a Three.js `Scene` that holds `world.root`; draw this.
- `camera()` returns the first perspective camera, and throws `no perspective camera in the scene` if there is none. If you do not call it, a scene without a camera is fine.
- `world` lets a hook read script state (e.g. raise a glow from a script's field).

The hook's functions:

- `resize(width, height)` runs at the start and whenever the container resizes, after the cameras' aspect ratios are updated.
- `render(dt)` runs once per frame, after `world.step`. With a hook, the shell does not call `renderer.render` itself.
- `dispose()` runs on `stop()`, before the renderer is disposed.

For tone mapping, background colour or fog, set them on `renderer` or `scene` in the hook (or on nodes in the scene).

## Your own loop

You do not have to use `mount`. `createWorld` gives a world with no canvas; drive it and draw however you like:

```ts
const world = await createWorld({ scene: json, scripts, systems });
function frame(now: number) {
  requestAnimationFrame(frame);
  world.step(1 / 60);
  renderer.render(world.root, camera);
}
frame(0);
// when done: world.dispose()
```

`world.container` is set only when you pass `container` to the constructor; scripts that build DOM wait for it in `ready()` and skip when it is `undefined`.
