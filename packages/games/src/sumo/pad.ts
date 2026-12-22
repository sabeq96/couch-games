import type { Vec2 } from "./sumo.ts";

const DIRECTIONS = new Map<unknown, Vec2>([
  ["up", { x: 0, y: -1 }],
  ["down", { x: 0, y: 1 }],
  ["left", { x: -1, y: 0 }],
  ["right", { x: 1, y: 0 }],
]);

/**
 * What the plain pad means in sumo: the D-pad walks, A is Dash. Returns a function that turns a
 * player's pad input into the match's input, or null if it means nothing here.
 */
export function createPads() {
  const held = new Map<string, Set<Vec2>>();
  return (
    playerId: string,
    data: unknown,
  ): { stick: Vec2 } | { button: "dash"; down: boolean } | null => {
    if (typeof data !== "object" || data === null) {
      return null;
    }
    if (!("down" in data) || typeof data.down !== "boolean") {
      return null;
    }
    if ("button" in data) {
      return data.button === "a" ? { button: "dash", down: data.down } : null;
    }
    const direction = "dpad" in data ? DIRECTIONS.get(data.dpad) : undefined;
    if (!direction) {
      return null;
    }
    const mine = held.get(playerId) ?? new Set();
    held.set(playerId, mine);
    if (data.down) {
      mine.add(direction);
    } else {
      mine.delete(direction);
    }
    const stick = { x: 0, y: 0 };
    for (const { x, y } of mine) {
      stick.x += x;
      stick.y += y;
    }
    return { stick };
  };
}
