# Services

A service is a game-wide object that scripts and systems look up by class. Use one for what is not a node: a running tally, a HUD, an audio manager, or callbacks into the host application (`onGameOver`, analytics).

## Define and pass one

```ts
import { Script, createWorld } from "@couch/engine";
import type { System } from "@couch/engine";

/** What the page wants to hear about. */
export class Host {
  constructor(readonly onGameOver: (winner: string) => void) {}
}

export class Tally {
  readonly points = new Map<string, number>();

  add(owner: string, n = 1): number {
    const total = (this.points.get(owner) ?? 0) + n;
    this.points.set(owner, total);
    return total;
  }
}

// In a system:
export const scoring: System = (world) => {
  for (const { a } of world.contacts("ball", "goal")) {
    const total = world.service(Tally).add(a.node.name);
    if (total >= 5) {
      world.service(Host).onGameOver(a.node.name);
    }
  }
};

const host = new Host((winner) => console.log(winner, "won")); // your callback
const world = await createWorld({
  scene,
  scripts,
  systems: [scoring],
  services: [new Tally(), host],
});
```

With `mount`, pass the same `services` option.

## Lookup rules

- `world.service(Cls)` returns the first service that is an instance of `Cls` (subclasses count), or throws `no <Cls> service`. Ask for what you need and let a missing service fail loudly.
- Services are plain objects. The engine never calls anything on them.
- Create services per world, not at module level, so a restarted game starts clean.
- Scripts reach them through `this.world.service(Cls)`, usually in `ready()` or `update()`. `build()` has no world.

## Why not module variables

A service can be replaced in a test (`services: [new FakeHost(spy)]`) and two worlds in one page keep separate state.
