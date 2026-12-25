import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import type { HostMessage } from "@couch/net";

/** A connection to the launcher, which the test plays. */
class Link {
  hear: (msg: HostMessage) => void = vi.fn();
  drop: () => void = vi.fn();
  send = vi.fn();
  input = vi.fn();
  close = vi.fn();
  onMessage(cb: (msg: HostMessage) => void) {
    this.hear = cb;
  }
  onClose(cb: () => void) {
    this.drop = cb;
  }
}

const joinHost = vi.fn<(code: string) => Promise<Link>>();
vi.mock("@couch/net", () => ({ joinHost }));

let page: EventTarget & { visibilityState: string };
let links: Array<Link>;

const see = (visibilityState: string) => {
  page.visibilityState = visibilityState;
  page.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  links = [];
  joinHost.mockReset().mockImplementation(async () => {
    const link = new Link();
    links.push(link);
    return link;
  });
  page = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    createElement: () => ({}), // Vue makes one as it loads
  });
  vi.stubGlobal("document", page);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function joined() {
  const session = await import("./session.ts");
  await session.join("ABCD", "Ann");
  links[0].hear({ type: "welcome", playerId: "p1" });
  expect(session.state.status).toBe("joined");
  return session;
}

it("joins again by itself, under the same name, when the connection drops", async () => {
  const { state } = await joined();
  links[0].drop();
  await vi.advanceTimersByTimeAsync(0);
  expect(joinHost.mock.calls).toEqual([["ABCD"], ["ABCD"]]);
  expect(links[1].send).toHaveBeenCalledWith({ type: "join", name: "Ann" });
  expect(state.status).toBe("joined");
});

it("waits with joining again until someone looks at the phone", async () => {
  await joined();
  see("hidden");
  links[0].drop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(joinHost).toHaveBeenCalledOnce();
  see("visible");
  await vi.advanceTimersByTimeAsync(0);
  expect(joinHost).toHaveBeenCalledTimes(2);
});

it("tries a few times, then goes back to the form", async () => {
  const { state } = await joined();
  joinHost.mockRejectedValue(new Error("Host not found"));
  links[0].drop();
  await vi.advanceTimersByTimeAsync(3000);
  expect(state.status).toBe("connecting");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(state.status).toBe("join");
  expect(state.toast).toBeNull(); // shown, and gone by now
  expect(joinHost).toHaveBeenCalledTimes(1 + 5);
});

it("asks on waking whether it is still in, and joins again without an answer", async () => {
  await joined();
  see("hidden");
  see("visible");
  expect(links[0].send).toHaveBeenCalledTimes(2);
  links[0].hear({ type: "welcome", playerId: "p1" });
  await vi.advanceTimersByTimeAsync(10_000);
  expect(joinHost).toHaveBeenCalledOnce();
  see("hidden");
  see("visible");
  await vi.advanceTimersByTimeAsync(3000);
  expect(links[0].close).toHaveBeenCalled();
  expect(joinHost).toHaveBeenCalledTimes(2);
});

it("does not fight for the name when another phone took it", async () => {
  const { state } = await joined();
  links[0].hear({ type: "error", message: "Your name joined on another phone" });
  links[0].drop();
  see("hidden");
  see("visible");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(state.status).toBe("join");
  expect(joinHost).toHaveBeenCalledOnce();
});
