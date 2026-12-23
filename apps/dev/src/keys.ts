// The keyboard as a controller: WASD is the stick, Space is B, X is X. A is the pad on the screen.
import type { ButtonInput, StickInput } from "@couch/games";

const STICK = {
  KeyW: [0, -1],
  KeyA: [-1, 0],
  KeyS: [0, 1],
  KeyD: [1, 0],
} satisfies Record<string, readonly [x: number, y: number]>;
const BUTTONS = { Space: "b", KeyX: "x" } satisfies Record<string, ButtonInput["button"]>;

const isStick = (code: string): code is keyof typeof STICK => code in STICK;
const isButton = (code: string): code is keyof typeof BUTTONS => code in BUTTONS;

/** Takes `KeyboardEvent.code`s and sends what a phone would. */
export function createKeys(send: (data: StickInput | ButtonInput) => void) {
  const held = new Set<string>();

  const stick = () => {
    let x = 0;
    let y = 0;
    for (const code of held) {
      if (isStick(code)) {
        x += STICK[code][0];
        y += STICK[code][1];
      }
    }
    const length = Math.max(1, Math.hypot(x, y));
    send({ stick: { x: x / length, y: y / length } });
  };

  const change = (code: string, down: boolean): boolean => {
    if (!isStick(code) && !isButton(code)) {
      return false;
    }
    if (held.has(code) !== down) {
      if (down) {
        held.add(code);
      } else {
        held.delete(code);
      }
      if (isStick(code)) {
        stick();
      } else {
        send({ button: BUTTONS[code], down });
      }
    }
    return true;
  };

  return {
    /** True if the key is one of the controller's. */
    down: (code: string) => change(code, true),
    up: (code: string) => change(code, false),
    releaseAll() {
      const codes = [...held];
      const moved = codes.some(isStick);
      held.clear();
      if (moved) {
        stick();
      }
      for (const code of codes.filter(isButton)) {
        send({ button: BUTTONS[code], down: false });
      }
    },
  };
}
