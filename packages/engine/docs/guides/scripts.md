# Scripts

## A script with params

```ts
import { Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from "three";
import { Script } from "@couch/engine";

type OrbParams = { radius: number; color: string; side: "left" | "right" };

export class Orb extends Script<OrbParams> {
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

- The default's type sets the param's type: number, string, boolean, colour (a string starting `#`) or a choice.
- Declare the params type with `type`, not `interface`: an interface does not fit `Record<string, ParamValue>`, so the class cannot go in a registry.
- Register the class by name in `scripts: { Orb }`. That name is what scenes store in `userData.scripts`.
- `this.params` is the defaults with the node's overrides on top.

`build()` adds a mesh to the node; the engine flags it `runtime`, so it is never saved. `build()` may also run with no world (an editor), so it must not touch input or timers.

## Siblings with `get`

A node can carry several scripts. One finds another on the same node with `get`:

```ts
export class Glow extends Script {
  update() {
    const orb = this.get(Orb); // undefined if this node has no Orb
    if (orb !== undefined) {
      orb.node.scale.setScalar(1 + orb.velocity.length() * 0.1);
    }
  }
}
```

Use `world.all(Cls)` for every script of a class and `world.first(Cls)` for the first (it throws if there is none). Never find a node by name.

## Reading input, services and events

`ready()` and `update()` have `this.world`:

```ts
export class Jumper extends Script {
  update() {
    if (this.world.input("hero").pressed("jump")) {
      this.node.position.y += 1;
    }
  }
}
```

## Cleaning up

`destroy()` runs when the node (or an ancestor) is removed, and for every script when the world is disposed. Free what `ready()` made:

```ts
export class Banner extends Script {
  #el: HTMLElement | undefined;

  ready() {
    const el = document.createElement("div");
    el.textContent = "Go!";
    this.world.container?.append(el); // `container` is undefined in `createWorld` tests
    this.#el = el;
  }

  destroy() {
    this.#el?.remove();
  }
}
```

## Spawning and removing

```ts
const bonus = world.spawn("Orb", { color: "#ffcc00" }); // build() then ready(); returns the script
world.remove(bonus.node); // destroy() on it and its children, then detached
```

`spawn(script, params, parent = world.root)` makes a node named after the script, carrying it. The node and what its scripts add are runtime and never saved. It throws `Unknown script "X" on node "X"` or `Unknown param …` like a scene file would. A script removed earlier in a frame gets no `update` that frame.

## Testing a script

```ts
const world = await createWorld({ scene, scripts: { Orb }, systems: [] });
const orb = world.first(Orb);
orb.velocity.set(1, 0, 0); // set exact state on the instance before stepping
world.step(1 / 60);
```
