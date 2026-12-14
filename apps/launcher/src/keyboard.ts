import type { DpadInput } from "@couch/games";

const KEYS = new Map<string, DpadInput>(
  Object.entries<DpadInput>({
    ArrowUp: { dpad: "up" },
    ArrowDown: { dpad: "down" },
    ArrowLeft: { dpad: "left" },
    ArrowRight: { dpad: "right" },
    Enter: { button: "a" },
    Escape: { button: "b" },
  }),
);

export function keyboardToDpad(key: string): DpadInput | null {
  return KEYS.get(key) ?? null;
}
