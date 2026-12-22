import type { DpadInput } from "@couch/games";

const KEYS = new Map<string, DpadInput>(
  Object.entries<DpadInput>({
    ArrowUp: { dpad: "up", down: true },
    ArrowDown: { dpad: "down", down: true },
    ArrowLeft: { dpad: "left", down: true },
    ArrowRight: { dpad: "right", down: true },
    Enter: { button: "a", down: true },
    Escape: { button: "b", down: true },
  }),
);

export function keyboardToDpad(key: string): DpadInput | null {
  return KEYS.get(key) ?? null;
}
