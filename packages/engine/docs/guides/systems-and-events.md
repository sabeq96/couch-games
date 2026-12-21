# Systems and events

A system is `(world, dt) => void`. Use one for a rule that involves several nodes; use a script's `update` for what one node does by itself.

## A system

```ts
import type { System } from "@couch/engine";

export const drift: System = (world, dt) => {
  for (const orb of world.all(Orb)) {
    orb.node.position.addScaledVector(orb.velocity, dt);
  }
};
```

Pass systems in order: `systems: [readInput, drift, bounces, scoring]`.

## Frame order

`world.step(dt)`:

1. Systems run in list order, in substeps of at most `maxStep` (`dt` is split equally; with no `maxStep` there is one substep). A fast object cannot skip through a thin wall if `maxStep` is small enough.
2. Every script's `update(dt)` runs once, in tree order, with the whole frame's `dt`.
3. Events are dropped; each owner's `pressed` buttons clear.

Systems see a substep's `dt`. Scripts see the whole frame's.

## Events

```ts
import { Script } from "@couch/engine";
import type { GameEvent, System } from "@couch/engine";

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

Timing:

| Emitted by                                   | Seen by                              |
| -------------------------------------------- | ------------------------------------ |
| a system                                     | scripts' `update` in the same step   |
| a script (`ready`, `update`) or outside code | systems and scripts in the next step |

Events are dropped at the end of the step that showed them. A system does not see another system's events from the same step, so do not make one system depend on a sibling's event: share state, or do both in one system.

## Rules

- **Systems decide, effects listen.** A system does not call an effect script; it emits.
- **Events are data**: plain objects with a `type`. Keep a union and a type guard per game.
- **State lives on scripts**, not in module variables; two worlds in one page then do not clash.
- **Use `world.random()`** for gameplay randomness, so a test can fix it with `random: () => 0.5`. Cosmetic effects may use `Math.random` so they never disturb the sequence.

## Testing

```ts
const world = await createWorld({ scene, scripts: { Orb, GoalFlash }, systems: [drift, scoring] });
world.step(1 / 60);
expect(world.first(GoalFlash).lastSide).toBe("left");
```
