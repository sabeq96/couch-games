import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { gammaToTilt, throttle } from "./tilt.ts";

describe("gammaToTilt", () => {
  it("maps ±60° to ±1 and clamps", () => {
    expect(gammaToTilt(0)).toBe(0);
    expect(gammaToTilt(30)).toBe(0.5);
    expect(gammaToTilt(-60)).toBe(-1);
    expect(gammaToTilt(80)).toBe(1);
    expect(gammaToTilt(null)).toBe(0);
  });
});

describe("throttle", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("calls immediately, then once with the latest args after the interval", () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 33);
    for (let i = 1; i <= 5; i++) {
      throttled(i);
      vi.advanceTimersByTime(2);
    }
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith(1);
    vi.advanceTimersByTime(33);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith(5);
  });

  it("cancel drops the pending trailing call", () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 33);
    throttled(1);
    throttled(2);
    throttled.cancel();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("never sends older args after newer ones when the timer is late", () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 33);
    throttled(1);
    throttled(2);
    vi.setSystemTime(Date.now() + 50); // the clock moves on, the timer has not fired yet
    throttled(3);
    vi.advanceTimersByTime(100);
    expect(fn.mock.calls).toEqual([[1], [3]]);
  });
});
