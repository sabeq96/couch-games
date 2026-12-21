import { describe, expect, it } from "vite-plus/test";
import { listenKeyboard } from "./keyboard.ts";
import type { KeyMessage } from "./input.ts";

function key(type: "keydown" | "keyup", k: string): Event {
  return Object.assign(new Event(type, { cancelable: true }), { key: k });
}

function setup(takes: (key: string) => boolean = () => false) {
  const target = new EventTarget();
  const sent: Array<KeyMessage> = [];
  const stop = listenKeyboard(target, (m) => sent.push(m), takes);
  return { target, sent, stop };
}

describe("listenKeyboard", () => {
  it("sends keydown and keyup as messages", () => {
    const { target, sent } = setup();
    target.dispatchEvent(key("keydown", "W"));
    target.dispatchEvent(key("keyup", "W"));
    expect(sent).toEqual([
      { key: "W", down: true },
      { key: "W", down: false },
    ]);
  });

  it("prevents the default only for keys it takes, compared normalised", () => {
    const { target } = setup((k) => k === "w");
    const taken = key("keydown", "W");
    const other = key("keydown", "x");
    target.dispatchEvent(taken);
    target.dispatchEvent(other);
    expect(taken.defaultPrevented).toBe(true);
    expect(other.defaultPrevented).toBe(false);
  });

  it("releases every key still down on blur, once", () => {
    const { target, sent } = setup();
    target.dispatchEvent(key("keydown", "a"));
    target.dispatchEvent(key("keydown", "ArrowUp"));
    sent.length = 0;
    target.dispatchEvent(new Event("blur"));
    expect(sent).toEqual([
      { key: "a", down: false },
      { key: "ArrowUp", down: false },
    ]);
    target.dispatchEvent(new Event("blur"));
    expect(sent).toHaveLength(2);
  });

  it("sends nothing after the remover runs", () => {
    const { target, sent, stop } = setup();
    stop();
    target.dispatchEvent(key("keydown", "a"));
    target.dispatchEvent(new Event("blur"));
    expect(sent).toEqual([]);
  });

  it("ignores events without a string key", () => {
    const { target, sent } = setup();
    target.dispatchEvent(new Event("keydown"));
    expect(sent).toEqual([]);
  });
});
