# Scenes

A scene is Three.js JSON. The engine adds one convention: a node's scripts are listed in `userData.scripts`.

## Author by code

```ts
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from "three";
import { writeScene } from "@couch/engine";

const scene = new Scene();
const wall = new Mesh(new BoxGeometry(10, 1, 0.5), new MeshStandardMaterial());
wall.name = "Wall";
wall.userData.scripts = [{ type: "Collider", params: { hx: 5, hy: 0.5, hz: 0.25, group: "wall" } }];
scene.add(new PerspectiveCamera(), wall);

const json = writeScene(scene); // like scene.toJSON(), minus runtime objects
```

Any tool that writes Three.js JSON works, such as the Three.js editor (add the `scripts` list to a node's `userData` there), as long as the file has an `object`. `scene.toJSON()` works too; `writeScene` also drops runtime nodes.

## Save and load

```ts
import { formatScene, readScene, writeScene } from "@couch/engine";

const text = formatScene(writeScene(root)); // 2-space JSON and a final newline: stable in version control
const root = readScene(JSON.parse(text)); // an Object3D tree; runs no scripts
```

- `readScene(json)` throws `Not a Three.js scene` unless `json` is an object with an `object` field. It uses Three.js's `ObjectLoader`.
- `writeScene(root)` calls `updateMatrixWorld(true)` first, because Three.js saves each node's `matrix`. It skips every object flagged `userData.runtime` together with its subtree.
- `scene.json` imports work with `resolveJsonModule`; pass the imported object as `scene`.

## Runtime flags

Whatever a script adds in `build()` or `ready()`, and whatever `world.spawn` makes, is flagged `userData.runtime = true` and is never saved. Saving after play or after `build()` therefore writes only what was authored. To keep an object, put it in the scene file, not in code. `markRuntime(root, known)` is the engine's flagging step (flag everything not in `known`); you rarely call it.

## Scripts in a scene

```json
{ "type": "Mover", "params": { "speed": 4 } }
```

- `type` is the key in the `scripts` registry you pass to `mount` or `createWorld`.
- `params` holds only values that differ from the defaults. `scriptEntry(type, cls, params)` builds such an entry, dropping values equal to the defaults; `resolveParams(cls, overrides)` goes the other way.
- Scripts build in tree order, then list order. The root carries no scripts.

## Checking a scene

`checkScripts(root, registry)` (which `buildScene`, `World` and `mount` call for you) throws, naming the node by its path, which is the names from the root's child down joined with `/`:

| Problem              | Message                                                                    |
| -------------------- | -------------------------------------------------------------------------- |
| unknown script       | `Unknown script "X" on node "Path/To/Node"`                                |
| unknown param        | `Unknown param "p" for script "X" on node "Path/To/Node"`                  |
| wrong param type     | `Param "p" for script "X" on node "…" must be a number` (or `one of a, b`) |
| not a Three.js scene | `Not a Three.js scene`                                                     |
| clashing name        | `script "Collider" clashes with the built-in script of that name`          |

A scene fails when the game starts (`mount`, `createWorld`, `buildScene`, `spawn`), not when scripts are defined, so a test that calls `createWorld` catches a stale scene.

Give nodes distinct names where scripts will report them: paths are what error messages show. The engine never looks nodes up by name.

## Build without playing

`buildScene(json, registry)` reads the scene, checks it and runs every script's `build()`, flagging what they add as runtime. It makes no world: `this.world` throws in `build()`. This is how an editor shows a scene.
