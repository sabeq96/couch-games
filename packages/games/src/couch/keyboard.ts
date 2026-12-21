import { normalizeKey } from "@couch/engine";
import type { ControllerLayout } from "./contract.ts";
import { LAYOUTS } from "./layouts.ts";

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
