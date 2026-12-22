import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createRenderer, nextTick } from "vue";
import { sendInput } from "../session.ts";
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
    getBoundingClientRect: () => { left: number; top: number };
  };
}
const isHandler = (value: unknown): value is (event: Touch) => void => typeof value === "function";

/** Puts finger `pointerId` down on a half, or moves it there. */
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
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
      },
    });
  }
}

let root: Fake;
let page: EventTarget & { visibilityState: string };
let screen: EventTarget;
let unmount: () => void;

/** How Dash looks. */
const shown = () =>
  all(root)
    .find((el) => el.props.has("data-phase"))!
    .props.get("data-phase");

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendInput).mockClear();
  screen = new EventTarget();
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("window", screen);
  vi.stubGlobal("document", page);
  root = fake();
  const app = renderer.createApp(StickLayout);
  app.mount(root);
  unmount = () => app.unmount();
  touch(root, "stick", "onPointerdown", 1, 0);
  touch(root, "stick", "onPointermove", 1, 64);
  touch(root, "dash", "onPointerdown", 2, 0);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const HELD = [[{ stick: { x: 1, y: 0 } }], [{ button: "dash", down: true }]];
const RELEASED = [[{ stick: { x: 0, y: 0 } }], [{ button: "dash", down: false }]];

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
])("lets go of stick and Dash once when the page %s", (_name, leave) => {
  const { calls } = vi.mocked(sendInput).mock;
  expect(calls).toEqual(HELD);
  leave();
  vi.advanceTimersByTime(2000);
  expect(calls).toEqual([...HELD, ...RELEASED]);
});

it("shows Dash only as idle or pressed, however long it is held", async () => {
  expect(shown()).toBe("pressed");
  // The wrestler may start charging long after the press, so the phone cannot tell how far he is.
  vi.advanceTimersByTime(5000);
  expect(shown()).toBe("pressed");
  screen.dispatchEvent(new Event("blur"));
  await nextTick();
  expect(shown()).toBe("idle");
});

it("keeps both held when the page only becomes visible", () => {
  page.dispatchEvent(new Event("visibilitychange"));
  expect(vi.mocked(sendInput).mock.calls).toEqual(HELD);
});
