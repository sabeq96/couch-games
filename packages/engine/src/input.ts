import type { ControllerLayout } from "./contract.ts";

/** What a game reads: named axes (−1…1), held buttons and buttons pressed this frame. Unknown names are `0`/`false`. */
export interface Input {
  axis(name: string): number;
  held(name: string): boolean;
  pressed(name: string): boolean;
}

/** One player's input, written by a layout's `feed` and cleared per frame by `endFrame`. */
export class InputState implements Input {
  readonly #axes = new Map<string, number>();
  readonly #held = new Set<string>();
  readonly #pressed = new Set<string>();
  /** Buttons that are held for the frame they arrive in only. */
  readonly #tapped = new Set<string>();

  axis(name: string): number {
    return this.#axes.get(name) ?? 0;
  }

  held(name: string): boolean {
    return this.#held.has(name) || this.#tapped.has(name);
  }

  pressed(name: string): boolean {
    return this.#pressed.has(name);
  }

  setAxis(name: string, value: number): void {
    this.#axes.set(name, value);
  }

  /** Holds the button until `release`. */
  hold(name: string): void {
    if (!this.#held.has(name)) {
      this.#pressed.add(name);
    }
    this.#held.add(name);
  }

  release(name: string): void {
    this.#held.delete(name);
  }

  /** Presses the button for this frame only. */
  tap(name: string): void {
    this.#pressed.add(name);
    this.#tapped.add(name);
  }

  /** Ends the frame: `pressed` and tapped buttons clear. */
  endFrame(): void {
    this.#pressed.clear();
    this.#tapped.clear();
  }
}

/** Where a key goes: along an axis, or to a button. */
export type KeyMap = Record<string, { axis: string; dir: -1 | 1 } | { button: string }>;

export interface Layout {
  axes: ReadonlyArray<string>;
  buttons: ReadonlyArray<string>;
  /** Turns a device message into input. Messages of the wrong shape are ignored. */
  feed(state: InputState, data: unknown): void;
  /** Keyboard keys per player index. */
  keys: ReadonlyArray<KeyMap>;
}

type Field = string | number | boolean;

/** The primitive `key` holds on a device message; anything else reads as absent. */
function field(data: unknown, key: string): Field | undefined {
  if (typeof data !== "object" || data === null || !(key in data)) {
    return undefined;
  }
  const value: unknown = Object.getOwnPropertyDescriptor(data, key)?.value;
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : undefined;
}

function feedTilt(state: InputState, axis: string, data: unknown): void {
  const tilt = field(data, "tilt");
  if (typeof tilt === "number") {
    state.setAxis(axis, tilt);
  }
}

export const LAYOUTS: Record<ControllerLayout, Layout> = {
  tilt: {
    axes: ["tilt"],
    buttons: [],
    feed: (state, data) => feedTilt(state, "tilt", data),
    keys: [
      { w: { axis: "tilt", dir: -1 }, s: { axis: "tilt", dir: 1 } },
      { ArrowUp: { axis: "tilt", dir: -1 }, ArrowDown: { axis: "tilt", dir: 1 } },
    ],
  },
  dpad: {
    axes: [],
    buttons: ["up", "down", "left", "right", "a", "b"],
    feed(state, data) {
      const dpad = field(data, "dpad");
      const button = field(data, "button");
      if (typeof dpad === "string" && this.buttons.includes(dpad)) {
        state.tap(dpad);
      }
      if (typeof button === "string" && this.buttons.includes(button)) {
        state.tap(button);
      }
    },
    keys: [
      {
        ArrowUp: { button: "up" },
        ArrowDown: { button: "down" },
        ArrowLeft: { button: "left" },
        ArrowRight: { button: "right" },
        Enter: { button: "a" },
        Escape: { button: "b" },
      },
    ],
  },
  kart: {
    axes: ["steer"],
    buttons: ["gas", "brake", "item"],
    feed(state, data) {
      feedTilt(state, "steer", data);
      const button = field(data, "button");
      const down = field(data, "down");
      if (
        typeof button === "string" &&
        this.buttons.includes(button) &&
        typeof down === "boolean"
      ) {
        if (down) {
          state.hold(button);
        } else {
          state.release(button);
        }
      }
    },
    keys: [],
  },
};

const KEY_AXIS_RATE = 4; // per second

/** A device message the keyboard sends in place of a phone. */
export type KeyboardMessage =
  | { tilt: number }
  | { dpad: string }
  | { button: string }
  | { button: string; down: boolean };

/** The device message a phone would send for a button of `layout`. */
function buttonMessage(layout: ControllerLayout, button: string, down: boolean): KeyboardMessage {
  if (layout === "kart") {
    return { button, down };
  }
  return ["up", "down", "left", "right"].includes(button) ? { dpad: button } : { button };
}

/** A single character reads the same with Shift or CapsLock; named keys (`ArrowUp`) stay as they are. */
export function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

/**
 * Keyboard input as device messages. A held axis key moves its axis toward its direction at
 * 4 per second, and back toward 0 once released. `tick` returns what changed since the last
 * `tick`; keys of players beyond `playerIds` are ignored.
 */
export function createKeyboard(layout: ControllerLayout, playerIds: ReadonlyArray<string>) {
  const { keys } = LAYOUTS[layout];
  const down = new Set<string>();
  const presses: Array<{ playerId: string; data: KeyboardMessage }> = [];
  const axes = playerIds.map(() => ({ value: 0, sent: 0 }));

  const entry = (key: string) => {
    for (const [i, map] of keys.entries()) {
      const target = i < playerIds.length ? map[key] : undefined;
      if (target !== undefined) {
        return { playerId: playerIds[i], index: i, target };
      }
    }
    return undefined;
  };

  return {
    keydown(rawKey: string): void {
      const key = normalizeKey(rawKey);
      const hit = entry(key);
      if (hit === undefined || down.has(key)) {
        return;
      }
      down.add(key);
      if ("button" in hit.target) {
        presses.push({
          playerId: hit.playerId,
          data: buttonMessage(layout, hit.target.button, true),
        });
      }
    },
    keyup(key: string): void {
      down.delete(normalizeKey(key));
    },
    tick(dt: number): Array<{ playerId: string; data: KeyboardMessage }> {
      const out = presses.splice(0);
      for (const [i, axis] of axes.entries()) {
        let dir = 0;
        for (const key of down) {
          const target = keys[i]?.[key];
          if (target !== undefined && "axis" in target) {
            dir += target.dir;
          }
        }
        const goal = Math.max(-1, Math.min(1, dir));
        const step = KEY_AXIS_RATE * dt;
        axis.value = Math.max(
          -1,
          Math.min(1, axis.value + Math.max(-step, Math.min(step, goal - axis.value))),
        );
        if (axis.value !== axis.sent) {
          axis.sent = axis.value;
          out.push({ playerId: playerIds[i], data: { tilt: axis.value } });
        }
      }
      return out;
    },
  };
}
