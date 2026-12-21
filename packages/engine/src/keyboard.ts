import { normalizeKey } from "./input.ts";
import type { KeyMessage } from "./input.ts";

/**
 * Sends `target`'s key events as messages. `takes` says which normalised keys the game uses; only
 * those lose their browser default (scrolling, say). Keys still down at `blur` are sent as released.
 * Returns a function that removes the listeners.
 */
export function listenKeyboard(
  target: EventTarget,
  send: (message: KeyMessage) => void,
  takes: (key: string) => boolean,
): () => void {
  const down = new Set<string>();
  const onKey = (event: Event) => {
    if (!("key" in event) || typeof event.key !== "string") {
      return;
    }
    const isDown = event.type === "keydown";
    if (isDown) {
      down.add(event.key);
    } else {
      down.delete(event.key);
    }
    if (takes(normalizeKey(event.key))) {
      event.preventDefault();
    }
    send({ key: event.key, down: isDown });
  };
  const onBlur = () => {
    for (const key of down) {
      send({ key, down: false });
    }
    down.clear();
  };
  target.addEventListener("keydown", onKey);
  target.addEventListener("keyup", onKey);
  target.addEventListener("blur", onBlur);
  return () => {
    target.removeEventListener("keydown", onKey);
    target.removeEventListener("keyup", onKey);
    target.removeEventListener("blur", onBlur);
  };
}
