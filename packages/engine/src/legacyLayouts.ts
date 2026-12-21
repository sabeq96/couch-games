// Temporary: the revision-2 layouts and keyboard, moved out of input.ts. Task 2 deletes this file.
import type { ControllerLayout } from "./contract.ts";
import { normalizeKey } from "./input.ts";
import type { Actions, InputState, KeyMap } from "./input.ts";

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

/** The actions a layout declares, as `InputState` wants them. */
export function actionsOf(layout: Layout): Actions {
  return {
    ...Object.fromEntries(layout.axes.map((name) => [name, "axis" as const])),
    ...Object.fromEntries(layout.buttons.map((name) => [name, "button" as const])),
  };
}
