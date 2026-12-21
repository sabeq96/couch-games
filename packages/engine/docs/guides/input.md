# Input

Input is generic: **sources** send messages, **bindings** turn them into **actions** of an **owner**, and scripts read `world.input(owner)`. The engine knows no devices; it ships one binding (`keys`) and one source (the keyboard, via `mount`'s `keyboard: true`).

```
source "keyboard" ──message──▶ binding keys("hero", …) ──▶ hero's actions ──▶ world.input("hero")
```

## Declare actions and bindings

```ts
import { keys } from "@couch/engine";
import type { InputOptions } from "@couch/engine";

export const input: InputOptions = {
  actions: { move: "axis", jump: "button" },
  bindings: [
    keys("hero", {
      a: { axis: "move", dir: -1 },
      d: { axis: "move", dir: 1 },
      " ": { button: "jump" },
    }),
  ],
};
```

Pass `input` to `mount` or `createWorld`. Every owner has the same actions. Reading an undeclared action throws `unknown action "x"`; reading a button as an axis throws `"x" is a button, not an axis`. Use a fresh `InputOptions` per world: `keys` remembers which keys are down.

## Read it

```ts
const input = world.input("hero"); // an owner that never sent anything reads as 0 / false
input.axis("move"); // −1…1
input.held("jump"); // true while the button is down
input.pressed("jump"); // true for the one frame it went down
```

`pressed` lasts until the end of the next `step` after the message, so a press sent between frames is never missed and never seen twice. A held key that repeats (the browser's auto-repeat) does not press again.

## Axes and buttons

- An **axis** is a number clamped to −1…1. `NaN` and `Infinity` are ignored. With `keys`, an axis is the sum of its held keys' directions: `a` and `d` together give 0.
- A **button** is `hold` / `release` (held until released; `pressed` on the frame it goes down) or `tap` (pressed and held for one frame, for sources that cannot say "released", such as a swipe).

## Keyboard

`keys(owner, map)` maps keys to an axis direction or a button. Letters are case-insensitive (`W` and `w` hit the same entry, so Shift and CapsLock do not matter); named keys keep their `KeyboardEvent.key` spelling (`ArrowUp`, `Enter`, `Escape`, `" "` for space).

With `keyboard: true`, `mount` listens on `window`, sends `{ key, down }` to the source `"keyboard"`, calls `preventDefault` only for keys some `keys` binding uses (so the page still scrolls and zooms otherwise), and sends a release for every key still down when the window loses focus.

Without `mount` (a test, or your own loop), send the same messages yourself:

```ts
world.send("keyboard", { key: "d", down: true });
world.step(1 / 60);
world.send("keyboard", { key: "d", down: false });
```

Or attach the engine's listener to any `EventTarget` with `listenKeyboard(target, send, takes)`; it returns a function that removes the listeners.

## Several owners on one source

Give each owner its own `keys` map. The engine feeds every binding of the source, and each reads only its own keys:

```ts
const input: InputOptions = {
  actions: { move: "axis" },
  bindings: [
    keys("left", { w: { axis: "move", dir: -1 }, s: { axis: "move", dir: 1 } }),
    keys("right", {
      ArrowUp: { axis: "move", dir: -1 },
      ArrowDown: { axis: "move", dir: 1 },
    }),
  ],
};
// world.input("left").axis("move") and world.input("right").axis("move") are independent.
```

## A custom source: a gamepad

A source is just a name you `send` to. Here a gamepad is polled each frame and each pad's state is sent as one message; one binding per owner picks its pad by index.

```ts
import type { Binding } from "@couch/engine";

interface PadMessage {
  index: number;
  x: number; // −1…1
  fire: boolean;
}

function isPadMessage(message: unknown): message is PadMessage {
  return (
    typeof message === "object" &&
    message !== null &&
    "index" in message &&
    typeof message.index === "number" &&
    "x" in message &&
    typeof message.x === "number" &&
    "fire" in message &&
    typeof message.fire === "boolean"
  );
}

/** Pad number `index`, as `owner`'s `move` axis and `fire` button. */
export function pad(owner: string, index: number): Binding {
  let firing = false;
  let lastX = 0;
  return {
    source: "gamepad",
    owner,
    read(message, input) {
      if (!isPadMessage(message) || message.index !== index) {
        return;
      }
      const x = Math.abs(message.x) < 0.15 ? 0 : message.x; // dead zone
      if (x !== lastX) {
        input.setAxis("move", x); // only on change, so an idle pad never overwrites another source
        lastX = x;
      }
      if (message.fire && !firing) {
        input.hold("fire");
      } else if (!message.fire && firing) {
        input.release("fire");
      }
      firing = message.fire;
    },
  };
}

// Poll in your own loop and send the state; `mounted` is what `mount` returned.
export function pollGamepads(send: (source: string, message: unknown) => void): () => void {
  let frame = 0;
  const poll = () => {
    frame = requestAnimationFrame(poll);
    navigator.getGamepads().forEach((gamepad) => {
      if (gamepad !== null) {
        send("gamepad", {
          index: gamepad.index,
          x: gamepad.axes[0] ?? 0,
          fire: gamepad.buttons[0]?.pressed === true,
        });
      }
    });
  };
  frame = requestAnimationFrame(poll);
  return () => cancelAnimationFrame(frame);
}
```

Use it: `bindings: [pad("left", 0), pad("right", 1)]` with `actions: { move: "axis", fire: "button" }`, then `const stop = pollGamepads(mounted.send)`. `mounted.send` drops messages before the game has started and after `stop()`.

Sending state every frame is fine as long as the binding writes only when something changed, as `pad` does with `lastX` and `firing`: a button presses only when it goes from up to down, and an idle pad writes nothing.

## Two sources for one owner

Bindings add up per owner; a later write to an action replaces an earlier one, so give each source its own actions or accept "last writer wins":

```ts
const input: InputOptions = {
  actions: { move: "axis", fire: "button" },
  bindings: [
    keys("hero", {
      a: { axis: "move", dir: -1 },
      d: { axis: "move", dir: 1 },
      " ": { button: "fire" },
    }),
    pad("hero", 0), // both drive hero's `move` and `fire`
  ],
};
```

A binding writes only when its input changes, so an idle gamepad does not cancel a held key. If a binding wrote every frame, the last writer would win every frame.

## Bad messages

A binding must ignore a message it does not understand: return without writing. `keys` does. Writing to an undeclared action throws, which is a bug in the binding, not a bad message.

## Testing input

```ts
const world = await createWorld({ scene, scripts, systems, input });
world.send("keyboard", { key: "d", down: true });
expect(world.input("hero").axis("move")).toBe(1);
world.step(1 / 60);
```
