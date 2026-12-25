import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { stayAwake } from "./stayAwake.ts";

const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

let page: EventTarget & { visibilityState: string };
let screen: EventTarget;
let locks: Array<{ released: boolean }>;
const request = vi.fn();

beforeEach(() => {
  locks = [];
  request.mockReset().mockImplementation(async () => {
    const lock = { released: false };
    locks.push(lock);
    return lock;
  });
  screen = new EventTarget();
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("window", screen);
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { wakeLock: { request } });
});
afterEach(() => vi.unstubAllGlobals());

it("keeps the screen on from the start, and again after the page was hidden", async () => {
  stayAwake();
  await settle();
  expect(request).toHaveBeenCalledOnce();
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  locks[0].released = true; // the browser drops it with the page
  page.visibilityState = "visible";
  page.dispatchEvent(new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(2);
});

it("asks again on a touch when the phone refused or dropped it, and only then", async () => {
  request.mockRejectedValueOnce(new Error("not allowed without a touch"));
  stayAwake();
  await settle();
  screen.dispatchEvent(new Event("pointerup"));
  await settle();
  expect(request).toHaveBeenCalledTimes(2);
  screen.dispatchEvent(new Event("pointerup"));
  await settle();
  expect(request).toHaveBeenCalledTimes(2);
  locks[0].released = true;
  screen.dispatchEvent(new Event("pointerup"));
  await settle();
  expect(request).toHaveBeenCalledTimes(3);
});

it("does nothing on a phone that cannot", async () => {
  vi.stubGlobal("navigator", {});
  stayAwake();
  await settle();
  screen.dispatchEvent(new Event("pointerup"));
});
