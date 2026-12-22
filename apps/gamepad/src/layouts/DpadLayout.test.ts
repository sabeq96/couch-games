import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createRenderer } from "vue";
import { sendInput } from "../session.ts";
import DpadLayout from "./DpadLayout.vue";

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

/** Puts finger `pointerId` down on a part of the pad, or moves it there. */
function touch(root: Fake, pad: string, type: string, pointerId: number, x = 100, y = 100) {
  const part = all(root).find((el) => el.props.get("data-pad") === pad)!;
  const handler = part.props.get(type);
  expect(isHandler(handler)).toBe(true);
  if (isHandler(handler)) {
    handler({
      pointerId,
      clientX: x,
      clientY: y,
      preventDefault: () => {},
      currentTarget: {
        setPointerCapture: () => {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
      },
    });
  }
}

let root: Fake;
let page: EventTarget & { visibilityState: string };
let screen: EventTarget;
let unmount: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendInput).mockClear();
  screen = new EventTarget();
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("window", screen);
  vi.stubGlobal("document", page);
  root = fake();
  const app = renderer.createApp(DpadLayout);
  app.mount(root);
  unmount = () => app.unmount();
  touch(root, "dpad", "onPointerdown", 1, 100, 20);
  touch(root, "a", "onPointerdown", 2);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const HELD = [[{ dpad: "up", down: true }], [{ button: "a", down: true }]];
const RELEASED = [[{ dpad: "up", down: false }], [{ button: "a", down: false }]];

it.each([
  ["loses focus", () => screen.dispatchEvent(new Event("blur"))],
  [
    "is hidden",
    () => {
      page.visibilityState = "hidden";
      page.dispatchEvent(new Event("visibilitychange"));
    },
  ],
  ["goes away", () => unmount()],
])("lets go of the D-pad and A once when the page %s", (_name, leave) => {
  const { calls } = vi.mocked(sendInput).mock;
  expect(calls).toEqual(HELD);
  leave();
  vi.advanceTimersByTime(2000);
  expect(calls).toEqual([...HELD, ...RELEASED]);
});

it("slides from one direction to the next through the diagonal, never letting go of both", () => {
  const { calls } = vi.mocked(sendInput).mock;
  calls.length = 0;
  touch(root, "dpad", "onPointermove", 1, 180, 20);
  touch(root, "dpad", "onPointermove", 1, 180, 100);
  touch(root, "dpad", "onPointermove", 9, 20, 100); // another finger
  touch(root, "dpad", "onPointerup", 1);
  expect(calls).toEqual([
    [{ dpad: "right", down: true }],
    [{ dpad: "up", down: false }],
    [{ dpad: "right", down: false }],
  ]);
});

it("keeps both held when the page only becomes visible", () => {
  page.dispatchEvent(new Event("visibilitychange"));
  expect(vi.mocked(sendInput).mock.calls).toEqual(HELD);
});
