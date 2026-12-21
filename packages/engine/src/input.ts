/** What a game reads: named axes (−1…1), held buttons and buttons pressed this frame. */
export interface Input {
  axis(name: string): number;
  held(name: string): boolean;
  pressed(name: string): boolean;
}

export type ActionKind = "axis" | "button";

/** The named actions an owner has, and what kind each is. */
export type Actions = Record<string, ActionKind>;

/** What a binding writes to. */
export interface ActionWriter {
  setAxis(name: string, value: number): void;
  hold(name: string): void;
  release(name: string): void;
  tap(name: string): void;
}

/** Turns messages from one source into actions of one owner. */
export interface Binding {
  source: string;
  owner: string;
  /** Messages of the wrong shape are ignored. */
  read(message: unknown, input: ActionWriter): void;
  /** Set by `keys` only: whether a normalised key is in its map. */
  takes?(key: string): boolean;
}

export interface InputOptions {
  actions: Actions;
  bindings: Array<Binding>;
}

/** One owner's input: written through `ActionWriter`, cleared per frame by `endFrame`. */
export class InputState implements Input, ActionWriter {
  readonly #actions: Actions;
  readonly #axes = new Map<string, number>();
  readonly #held = new Set<string>();
  readonly #pressed = new Set<string>();
  /** Buttons that are held for the frame they arrive in only. */
  readonly #tapped = new Set<string>();

  constructor(actions: Actions) {
    this.#actions = actions;
  }

  axis(name: string): number {
    this.#check(name, "axis");
    return this.#axes.get(name) ?? 0;
  }

  held(name: string): boolean {
    this.#check(name, "button");
    return this.#held.has(name) || this.#tapped.has(name);
  }

  pressed(name: string): boolean {
    this.#check(name, "button");
    return this.#pressed.has(name);
  }

  /** Clamps to −1…1; a value that is not finite is ignored. */
  setAxis(name: string, value: number): void {
    this.#check(name, "axis");
    if (Number.isFinite(value)) {
      this.#axes.set(name, Math.max(-1, Math.min(1, value)));
    }
  }

  /** Holds the button until `release`. */
  hold(name: string): void {
    this.#check(name, "button");
    if (!this.#held.has(name)) {
      this.#pressed.add(name);
    }
    this.#held.add(name);
  }

  release(name: string): void {
    this.#check(name, "button");
    this.#held.delete(name);
  }

  /** Presses the button for this frame only. */
  tap(name: string): void {
    this.#check(name, "button");
    this.#pressed.add(name);
    this.#tapped.add(name);
  }

  /** Ends the frame: `pressed` and tapped buttons clear. */
  endFrame(): void {
    this.#pressed.clear();
    this.#tapped.clear();
  }

  #check(name: string, kind: ActionKind): void {
    const actual = Object.hasOwn(this.#actions, name) ? this.#actions[name] : undefined;
    if (actual === undefined) {
      throw new Error(`unknown action "${name}"`);
    }
    if (actual !== kind) {
      throw new Error(`"${name}" is a ${actual}, not a ${kind}`);
    }
  }
}

/** Where a key goes: along an axis, or to a button. */
export type KeyMap = Record<string, { axis: string; dir: -1 | 1 } | { button: string }>;

/** What the `keys` binding reads. */
export type KeyMessage = { key: string; down: boolean };

/** A single character reads the same with Shift or CapsLock; named keys (`ArrowUp`) stay as they are. */
export function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

function isKeyMessage(message: unknown): message is KeyMessage {
  if (typeof message !== "object" || message === null) {
    return false;
  }
  const key: unknown = Object.getOwnPropertyDescriptor(message, "key")?.value;
  const down: unknown = Object.getOwnPropertyDescriptor(message, "down")?.value;
  return typeof key === "string" && typeof down === "boolean";
}

/**
 * Keyboard keys as one owner's actions. An axis is the clamped sum of the directions of its held
 * keys; a repeated down for a held key is ignored.
 */
export function keys(owner: string, map: KeyMap): Binding {
  const normalized = new Map<string, KeyMap[string]>();
  for (const [key, target] of Object.entries(map)) {
    normalized.set(normalizeKey(key), target);
  }
  const down = new Set<string>();
  return {
    source: "keyboard",
    owner,
    takes: (key) => normalized.has(key),
    read(message, input) {
      if (!isKeyMessage(message)) {
        return;
      }
      const key = normalizeKey(message.key);
      const target = normalized.get(key);
      if (target === undefined) {
        return;
      }
      if (message.down) {
        if (down.has(key)) {
          return;
        }
        down.add(key);
      } else {
        down.delete(key);
      }
      if ("axis" in target) {
        let sum = 0;
        for (const held of down) {
          const t = normalized.get(held);
          if (t !== undefined && "axis" in t && t.axis === target.axis) {
            sum += t.dir;
          }
        }
        input.setAxis(target.axis, sum);
      } else if (message.down) {
        input.hold(target.button);
      } else {
        input.release(target.button);
      }
    },
  };
}
