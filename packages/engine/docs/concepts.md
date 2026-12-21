# Concepts

The engine is a small layer over Three.js: a scene file, scripts on its nodes, systems for rules that span nodes, a generic input model and a shell that runs it all. Nothing here knows what kind of game (or app) you build.

## Node

Any Three.js `Object3D`: group, mesh, light, camera. A node with no script is a plain object.

## Scene

Three.js JSON (`SceneJson`, what `Object3D.toJSON()` returns). `readScene` makes the tree, `writeScene` serialises it again without runtime objects, `formatScene` gives file text. Anything Three.js's `ObjectLoader` reads is allowed. See [scenes](./guides/scenes.md).

A node lists its scripts in `userData.scripts`, in build order:

```json
{ "type": "Collider", "params": { "group": "wall" } }
```

`params` holds only values that differ from the defaults, so changing a default in code changes every node that uses it.

## Script and lifecycle

A class that extends `Script`, attached to one node. A node may carry any number of scripts; one finds a sibling with `this.get(Cls)`.

| Method       | Runs                                                       | Use it for                                              |
| ------------ | ---------------------------------------------------------- | ------------------------------------------------------- |
| `build()`    | Once per node, in tree then list order. Also in an editor. | Visuals made from params. No world: no input, no timers |
| `ready()`    | Play only, once, after every node is built, in tree order  | Behaviour setup, DOM, services, anything using `world`  |
| `update(dt)` | Play only, every frame, after the systems                  | Per-node behaviour, animation                           |
| `destroy()`  | When the node is removed or the world is disposed          | Free what `ready()` made                                |

`this.world` throws outside play. See [scripts](./guides/scripts.md).

## Params

`static params` maps a name to a default. The default's type is the param's type: number, string, boolean, a colour (a string starting `#`) or a choice `{ choice: ["a", "b"], value: "a" }`. A scene may override a param with a value of the same type; anything else throws when the scene is checked.

## Runtime objects

What a script adds in `build()` or `ready()`, and what `world.spawn` makes, gets `userData.runtime = true`. `writeScene` skips runtime objects, so saving never writes them. Put what is static in the scene and let scripts generate what is dynamic.

## System

A plain function `(world, dt) => void` for a rule that spans nodes: movement, bounces, scoring. Systems run in the order you list them. See [systems and events](./guides/systems-and-events.md).

## World

A scene in play. It holds the node tree, systems, input, services and events. Scripts and systems use it to find scripts (`all`, `first`), read input (`input`), emit and read events, spawn and remove nodes, query contacts and look up services. `createWorld` makes one for tests; `mount` makes one and drives it.

## Frame order

Each `world.step(dt)`:

1. Systems run, in the order you list them, in substeps of at most `maxStep` (`dt` split equally).
2. Every script's `update(dt)` runs once, in tree order, with the whole frame's `dt`.
3. Events are dropped, and each owner's `pressed` buttons clear.

A system's event is seen by scripts in the same frame. A script's event is seen by systems and scripts in the next frame.

## Events

Plain objects `{ type, ... }` emitted with `world.emit` and read with `world.events()`. Systems emit when a rule fires; effect scripts (sparks, shake, sound) react. See [systems and events](./guides/systems-and-events.md).

## Input

Five words:

- **Source**: a named origin of messages: `"keyboard"`, `"gamepad"`, anything you choose. You feed it with `world.send(source, message)`.
- **Message**: any value. A binding ignores messages it does not understand.
- **Binding**: `{ source, owner, read(message, writer) }`. Turns one source's messages into actions of one owner. `keys` is the built-in one; you can write your own.
- **Owner**: a name (`"hero"`, `"left"`, `"p3"`) whose actions are separate from every other owner's. The engine does not care what an owner is.
- **Action**: a named axis (−1…1) or button. You declare the actions once, for every owner: `{ move: "axis", fire: "button" }`.

`world.input(owner)` gives `axis(name)`, `held(name)` and `pressed(name)`. Many owners can share a source, and many sources can drive one owner. See [input](./guides/input.md).

## Services

Game-wide objects you pass in `services` and look up by class with `world.service(Cls)`: a running tally, a HUD, host callbacks. See [services](./guides/services.md).

## Colliders and contacts

The built-in `Collider` script gives a node a Rapier shape in a named group. `world.contacts(a, b)` lists touching pairs. Rapier only detects: there are no bodies, no velocities and no stepping. See [colliders](./guides/colliders.md).

## The shell

`mount(container, options)` owns the canvas, renderer, resize, frame loop (with a capped `dt`), keyboard listening and teardown, and returns `{ send, stop }`. It starts once Rapier is ready. You can instead build your own loop around `createWorld`. See [rendering](./guides/rendering.md).

## The rules

- **Visuals in `build()`, behaviour in `ready()` / `update()`.** `build()` may run with no world.
- **Rules across nodes live in systems**, not in one script reaching into others.
- **Never look nodes up by name.** Use `world.all(Cls)`, `world.first(Cls)`, `collider.owner(Cls)`, params.
- **Effects listen to events**; the system that caused them does not call into them.
- **Colliders detect, systems respond.**
- **The scene stores only what differs from defaults.**
- `Collider` is the only built-in script; its name is reserved, and a script with that name throws.
