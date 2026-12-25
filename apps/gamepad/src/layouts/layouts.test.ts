import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createRenderer, nextTick } from "vue";
import type { Component } from "vue";
import { sendInput } from "../session.ts";
import DpadLayout from "./DpadLayout.vue";
import StickAbxLayout from "./StickAbxLayout.vue";
import StickAimBxLayout from "./StickAimBxLayout.vue";
import StickAimLayout from "./StickAimLayout.vue";
import StickLayout from "./StickLayout.vue";

vi.mock("../session.ts", () => ({ sendInput: vi.fn() }));

/** Just enough of an element to mount the layout without a browser. */
interface Fake {
  props: Map<string, unknown>;
  children: Array<Fake>;
  parent: Fake | null;
}
const fake = (): Fake => ({ props: new Map(), children: [], parent: null });

const renderer = createRenderer<Fake, Fake>({
  createElement: fake,
  createText: fake,
  createComment: fake,
  setText: () => {},
  setElementText: () => {},
  patchProp: (el, key, _before, value) => {
    el.props.set(key, value);
  },
  insert: (el, parent) => {
    el.parent = parent;
    parent.children.push(el);
  },
  remove: (el) => {
    el.parent?.children.splice(el.parent.children.indexOf(el), 1);
  },
  parentNode: (el) => el.parent,
  nextSibling: () => null,
});

const all = (el: Fake): Array<Fake> => [el, ...el.children.flatMap(all)];

/** What the layout reads of a pointer event. */
interface Touch {
  pointerId: number;
  clientX: number;
  clientY: number;
  preventDefault: () => void;
  currentTarget: {
    setPointerCapture: () => void;
    getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
  };
}
const isHandler = (value: unknown): value is (event: Touch) => void => typeof value === "function";

/** Puts finger `pointerId` down on a half, or moves it there; the middle of the half is at 0. */
function touch(root: Fake, pad: string, type: string, pointerId: number, x: number) {
  const half = all(root).find((el) => el.props.get("data-pad") === pad)!;
  const handler = half.props.get(type);
  expect(isHandler(handler)).toBe(true);
  if (isHandler(handler)) {
    handler({
      pointerId,
      clientX: x,
      clientY: 0,
      preventDefault: () => {},
      currentTarget: {
        setPointerCapture: () => {},
        getBoundingClientRect: () => ({ left: -200, top: -150, width: 400, height: 300 }),
      },
    });
  }
}

let root: Fake;
let page: EventTarget & { visibilityState: string };
let screen: EventTarget;
let unmount: () => void;

/** How A looks. */
const shown = () =>
  all(root)
    .find((el) => el.props.get("data-pad") === "a")!
    .props.get("data-phase");

function mount(layout: Component) {
  root = fake();
  const app = renderer.createApp(layout);
  app.mount(root);
  unmount = () => app.unmount();
}

function holdStickAndA() {
  mount(StickLayout);
  touch(root, "stick", "onPointerdown", 1, 64);
  touch(root, "a", "onPointerdown", 2, 0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendInput).mockClear();
  screen = new EventTarget();
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("window", screen);
  vi.stubGlobal("document", page);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const HELD = [[{ stick: { x: 1, y: 0 } }], [{ button: "a", down: true }]];
const RELEASED = [[{ stick: { x: 0, y: 0 } }], [{ button: "a", down: false }]];

const leaving: Array<[string, () => void]> = [
  ["loses focus", () => screen.dispatchEvent(new Event("blur"))],
  [
    "is hidden",
    () => {
      page.visibilityState = "hidden";
      page.dispatchEvent(new Event("visibilitychange"));
    },
  ],
  ["goes away", () => unmount()],
];

it.each(leaving)("lets go of stick and A once when the page %s", (_name, leave) => {
  holdStickAndA();
  const { calls } = vi.mocked(sendInput).mock;
  expect(calls).toEqual(HELD);
  leave();
  vi.advanceTimersByTime(2000);
  expect(calls).toEqual([...HELD, ...RELEASED]);
});

it("shows A only as idle or pressed, however long it is held", async () => {
  holdStickAndA();
  await nextTick();
  expect(shown()).toBe("pressed");
  vi.advanceTimersByTime(5000);
  expect(shown()).toBe("pressed");
  screen.dispatchEvent(new Event("blur"));
  await nextTick();
  expect(shown()).toBe("idle");
});

it("keeps both held when the page only becomes visible", () => {
  holdStickAndA();
  page.dispatchEvent(new Event("visibilitychange"));
  expect(vi.mocked(sendInput).mock.calls).toEqual(HELD);
});

it.each(leaving)("stick-abx lets go of all held buttons once when the page %s", (_name, leave) => {
  mount(StickAbxLayout);
  touch(root, "a", "onPointerdown", 1, 0);
  touch(root, "b", "onPointerdown", 2, 0);
  const { calls } = vi.mocked(sendInput).mock;
  calls.length = 0;
  leave();
  expect(calls).toHaveLength(2);
  expect(calls).toEqual(
    expect.arrayContaining([[{ button: "a", down: false }], [{ button: "b", down: false }]]),
  );
});

it("dpad sends each press once and never a release, as the menu expects", () => {
  mount(DpadLayout);
  const { calls } = vi.mocked(sendInput).mock;
  for (const key of ["up", "down", "left", "right", "a", "b"]) {
    calls.length = 0;
    touch(root, key, "onPointerdown", 1, 0);
    touch(root, key, "onPointerup", 1, 0);
    expect(calls).toEqual([[key.length === 1 ? { button: key } : { dpad: key }]]);
  }
});

it("the stick points from the middle of its half to the thumb, from the first touch on", () => {
  mount(StickLayout);
  const { calls } = vi.mocked(sendInput).mock;
  touch(root, "stick", "onPointerdown", 1, -150);
  expect(calls).toEqual([[{ stick: { x: -1, y: 0 } }]]);
  vi.advanceTimersByTime(100);
  touch(root, "stick", "onPointermove", 1, 64);
  expect(calls.at(-1)).toEqual([{ stick: { x: 1, y: 0 } }]);
  vi.advanceTimersByTime(100);
  touch(root, "stick", "onPointermove", 1, 0);
  expect(calls.at(-1)).toEqual([{ stick: { x: 0, y: 0 } }]);
});

it("stick-abx sends the stick and the press and release of X, B and A", () => {
  mount(StickAbxLayout);
  const { calls } = vi.mocked(sendInput).mock;
  touch(root, "stick", "onPointerdown", 1, 64);
  touch(root, "stick", "onPointerup", 1, 64);
  vi.advanceTimersByTime(2000);
  expect(calls).toEqual([[{ stick: { x: 1, y: 0 } }], [{ stick: { x: 0, y: 0 } }]]);
  for (const [i, button] of ["x", "b", "a"].entries()) {
    calls.length = 0;
    touch(root, button, "onPointerdown", i + 2, 0);
    touch(root, button, "onPointerdown", 9, 0); // a second finger changes nothing
    touch(root, button, "onPointerup", 9, 0);
    touch(root, button, "onPointerup", i + 2, 0);
    expect(calls).toEqual([[{ button, down: true }], [{ button, down: false }]]);
  }
});

it("stick-aim sends the last aim before the release of A", () => {
  mount(StickAimLayout);
  const { calls } = vi.mocked(sendInput).mock;
  touch(root, "a", "onPointerdown", 1, 0);
  touch(root, "a", "onPointermove", 1, 64);
  touch(root, "a", "onPointermove", 1, -64);
  touch(root, "a", "onPointermove", 9, 64); // a second finger changes nothing
  touch(root, "a", "onPointerup", 1, -64);
  vi.advanceTimersByTime(2000);
  expect(calls[0]).toEqual([{ button: "a", down: true }]);
  expect(calls.slice(-2)).toEqual([[{ aim: { x: -1, y: 0 } }], [{ button: "a", down: false }]]);
});

it("stick-aim sends no aim for a tap", () => {
  mount(StickAimLayout);
  touch(root, "a", "onPointerdown", 1, 0);
  touch(root, "a", "onPointerup", 1, 0);
  vi.advanceTimersByTime(2000);
  expect(vi.mocked(sendInput).mock.calls).toEqual([
    [{ button: "a", down: true }],
    [{ button: "a", down: false }],
  ]);
});

it.each(leaving)("stick-aim lets go of stick, A and B once when the page %s", (_name, leave) => {
  mount(StickAimLayout);
  touch(root, "stick", "onPointerdown", 1, 64);
  touch(root, "a", "onPointerdown", 2, 0);
  touch(root, "a", "onPointermove", 2, 64);
  touch(root, "b", "onPointerdown", 3, 0);
  const { calls } = vi.mocked(sendInput).mock;
  leave();
  vi.advanceTimersByTime(2000);
  const sent = calls.map(([data]) => data);
  expect(sent.filter((d) => "stick" in d).at(-1)).toEqual({ stick: { x: 0, y: 0 } });
  const releases = sent.filter((d) => "down" in d && !d.down);
  expect(releases).toHaveLength(2);
  expect(releases).toEqual(
    expect.arrayContaining([
      { button: "a", down: false },
      { button: "b", down: false },
    ]),
  );
});

it("stick-aim-bx sends the last aim before the release of A, and X and B", () => {
  mount(StickAimBxLayout);
  const { calls } = vi.mocked(sendInput).mock;
  touch(root, "a", "onPointerdown", 1, 0);
  touch(root, "a", "onPointermove", 1, 64);
  touch(root, "a", "onPointerup", 1, 64);
  vi.advanceTimersByTime(2000);
  expect(calls[0]).toEqual([{ button: "a", down: true }]);
  expect(calls.slice(-2)).toEqual([[{ aim: { x: 1, y: 0 } }], [{ button: "a", down: false }]]);
  for (const [i, button] of ["x", "b"].entries()) {
    calls.length = 0;
    touch(root, button, "onPointerdown", i + 2, 0);
    touch(root, button, "onPointerup", i + 2, 0);
    expect(calls).toEqual([[{ button, down: true }], [{ button, down: false }]]);
  }
});
