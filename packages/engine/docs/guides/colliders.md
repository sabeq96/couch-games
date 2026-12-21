# Colliders and contacts

The built-in `Collider` script gives a node a [Rapier](https://rapier.rs) shape. `world.contacts(groupA, groupB)` lists the touching pairs. Rapier only detects: there are no bodies, no velocities and no stepping, so nothing moves or pushes apart unless a system moves it.

## Add colliders

Put a `Collider` on the node (or a child of it) in the scene:

```ts
ball.userData.scripts = [
  { type: "Collider", params: { shape: "ball", radius: 0.25, group: "ball" } },
];
wall.userData.scripts = [{ type: "Collider", params: { hx: 5, hy: 0.5, hz: 0.25, group: "wall" } }];
```

`mount` starts Rapier before it builds the world. In a test, `createWorld` does it for you (it is async); if you use `new World(...)` yourself, `await initPhysics()` first.

## Params

| Param            | Default   | Meaning                                                                                                       |
| ---------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| `shape`          | `cuboid`  | `cuboid`, `ball`, `capsule`, `cylinder`, `cone`, `convexHull` or `trimesh`.                                   |
| `hx`, `hy`, `hz` | `0.5`     | Cuboid half-extents along x, y, z.                                                                            |
| `radius`         | `0.5`     | Ball radius; capsule, cylinder and cone radius across x/z (scaled by the larger of the node's x and z scale). |
| `halfHeight`     | `0.5`     | Capsule, cylinder and cone half-height along y (capsule: the straight part).                                  |
| `group`          | `default` | The name `world.contacts` selects by.                                                                         |
| `ox`, `oy`, `oz` | `0`       | Offset of the shape from the node's origin, in the node's local units.                                        |

`convexHull` and `trimesh` take their points from the node's own geometry, so the node must be a mesh; otherwise `contacts` throws `collider "…" needs a mesh for shape "…"`. The node's world position, rotation and scale apply; the Rapier shape is rebuilt when its params or the node's world scale change. In an editor, `build()` adds a green wireframe of the shape as a runtime child; play hides it.

## React to a contact

```ts
import type { System } from "@couch/engine";

export const bounces: System = (world) => {
  world.root.updateMatrixWorld(); // contacts read matrixWorld
  for (const { a, normal, depth } of world.contacts("ball", "wall")) {
    const ball = a.owner(Ball); // the Ball script on this node or the nearest ancestor
    if (ball === undefined) {
      continue;
    }
    ball.node.position.x += normal.x * depth;
    ball.node.position.z += normal.z * depth;
    const along = ball.velocity.x * normal.x + ball.velocity.z * normal.z;
    if (along < 0) {
      ball.velocity.x -= 2 * along * normal.x; // reflect off the wall
      ball.velocity.z -= 2 * along * normal.z;
    }
  }
};
```

A `Contact` is `{ a, b, normal, depth }`:

- `a` and `b` are the `Collider` scripts; `a` is in `groupA`, `b` in `groupB`. `a.owner(Cls)` finds the script of `Cls` on a collider's node or the nearest ancestor that has one.
- `normal` is a unit vector from `b` to `a`: the direction to push `a` out.
- `depth` is how far to move `a` out along `normal` (0 when just touching).

`contacts(g, g)` lists each pair once and never pairs a collider with itself. Contacts come in tree order. Touching counts as a contact within a tiny tolerance.

## Remember

- **Call `world.root.updateMatrixWorld()` first** (once per system is enough): positions come from `matrixWorld`, which Three.js only refreshes when asked. Moving a node and querying in the same system needs it.
- **Cost**: a query walks every collider in the tree and shape-tests each `groupA` collider against the colliders in `groupB` only. Keep groups small and query only the pairs you need.
- **The engine does not respond for you.** Push apart, reflect, damage: all in a system.
- **A collider can also be a pure sensor**: query it, never push.
