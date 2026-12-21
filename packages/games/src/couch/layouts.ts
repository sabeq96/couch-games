import type { Actions, ActionWriter, Binding, InputOptions, KeyMap } from "@couch/engine";
import type { ControllerLayout, Player } from "./contract.ts";

export interface CouchLayout {
  actions: Actions;
  /** Turns a phone message into actions. Messages of the wrong shape are ignored. */
  read(message: unknown, input: ActionWriter): void;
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

function readTilt(input: ActionWriter, axis: string, data: unknown): void {
  const tilt = field(data, "tilt");
  if (typeof tilt === "number") {
    input.setAxis(axis, tilt);
  }
}

const DPAD: Actions = {
  up: "button",
  down: "button",
  left: "button",
  right: "button",
  a: "button",
  b: "button",
};
const KART: Actions = { steer: "axis", gas: "button", brake: "button", item: "button" };

export const LAYOUTS: Record<ControllerLayout, CouchLayout> = {
  tilt: {
    actions: { tilt: "axis" },
    read: (message, input) => readTilt(input, "tilt", message),
    keys: [
      { w: { axis: "tilt", dir: -1 }, s: { axis: "tilt", dir: 1 } },
      { ArrowUp: { axis: "tilt", dir: -1 }, ArrowDown: { axis: "tilt", dir: 1 } },
    ],
  },
  dpad: {
    actions: DPAD,
    read(message, input) {
      const dpad = field(message, "dpad");
      const button = field(message, "button");
      if (typeof dpad === "string" && Object.hasOwn(DPAD, dpad)) {
        input.tap(dpad);
      }
      if (typeof button === "string" && Object.hasOwn(DPAD, button)) {
        input.tap(button);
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
    actions: KART,
    read(message, input) {
      readTilt(input, "steer", message);
      const button = field(message, "button");
      const down = field(message, "down");
      if (
        typeof button === "string" &&
        button !== "steer" &&
        Object.hasOwn(KART, button) &&
        typeof down === "boolean"
      ) {
        if (down) {
          input.hold(button);
        } else {
          input.release(button);
        }
      }
    },
    keys: [],
  },
};

/** The source name of a player's phone. */
export function phoneSource(playerId: string): string {
  return `phone:${playerId}`;
}

/** One binding per player, from their phone to the owner `owner` names. */
export function couchInput(
  layout: ControllerLayout,
  players: ReadonlyArray<Player>,
  owner: (player: Player, position: number) => string,
): InputOptions {
  const { actions } = LAYOUTS[layout];
  const bindings: Array<Binding> = players.map((player, i) => ({
    source: phoneSource(player.id),
    owner: owner(player, i),
    read: (message, input) => LAYOUTS[layout].read(message, input),
  }));
  return { actions, bindings };
}
