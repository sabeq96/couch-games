import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { aimSender, clampToRadius, stickSender, stickVector } from "./stick.ts";

const origin = { x: 100, y: 200 };
const at = (dx: number, dy: number) => stickVector(origin, { x: 100 + dx, y: 200 + dy }, 50);

describe("stickVector", () => {
  it("is zero at the centre and inside the dead zone", () => {
    expect(at(0, 0)).toEqual({ x: 0, y: 0 });
    expect(at(5, 0)).toEqual({ x: 0, y: 0 });
    expect(at(-3, 4)).toEqual({ x: 0, y: 0 });
  });

  it("starts from zero at the edge of the dead zone", () => {
    expect(at(6.5, 0).x).toBeCloseTo(0.5 / 44);
    expect(at(28, 0).x).toBeCloseTo(0.5);
  });

  it("has length 1 at the radius, x right and y down", () => {
    expect(at(50, 0)).toEqual({ x: 1, y: 0 });
    expect(at(0, 50)).toEqual({ x: 0, y: 1 });
  });

  it("clamps past the radius and keeps the direction", () => {
    const v = at(-300, -400);
    expect(v.x).toBeCloseTo(-0.6);
    expect(v.y).toBeCloseTo(-0.8);
  });
});

describe("clampToRadius", () => {
  it("returns the offset, stopped at the rim", () => {
    expect(clampToRadius(origin, { x: 103, y: 204 }, 50)).toEqual({ x: 3, y: 4 });
    expect(clampToRadius(origin, { x: 400, y: 600 }, 50)).toEqual({ x: 30, y: 40 });
  });
});

describe("stickSender", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends at most every 33 ms, with the latest position", () => {
    const send = vi.fn();
    const stick = stickSender(send);
    stick.move({ x: 0.1, y: 0 });
    stick.move({ x: 0.2, y: 0 });
    stick.move({ x: 0.3, y: 0 });
    vi.advanceTimersByTime(32);
    expect(send.mock.calls).toEqual([[{ x: 0.1, y: 0 }]]);
    vi.advanceTimersByTime(1);
    expect(send.mock.calls).toEqual([[{ x: 0.1, y: 0 }], [{ x: 0.3, y: 0 }]]);
  });

  it("sends the final zero at once and nothing after it", () => {
    const send = vi.fn();
    const stick = stickSender(send);
    stick.move({ x: 1, y: 0 });
    stick.move({ x: 0, y: 1 });
    stick.release();
    vi.advanceTimersByTime(100);
    expect(send.mock.calls).toEqual([[{ x: 1, y: 0 }], [{ x: 0, y: 0 }]]);
  });

  it("sends nothing for a release without a move, or a second release", () => {
    const send = vi.fn();
    const stick = stickSender(send);
    stick.release();
    expect(send).not.toHaveBeenCalled();
    stick.move({ x: 1, y: 0 });
    stick.release();
    stick.release();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("never sends an older position after a newer one when the timer is late", () => {
    const send = vi.fn();
    const stick = stickSender(send);
    stick.move({ x: 0.1, y: 0 });
    stick.move({ x: 0.2, y: 0 });
    vi.setSystemTime(Date.now() + 50); // the clock moves on, the timer has not fired yet
    stick.move({ x: 0.3, y: 0 });
    vi.advanceTimersByTime(100);
    expect(send.mock.calls.at(-1)).toEqual([{ x: 0.3, y: 0 }]);
    expect(send).not.toHaveBeenCalledWith({ x: 0.2, y: 0 });
  });
});

describe("aimSender", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends the newest aim on release, even inside the throttle, and nothing after it", () => {
    const send = vi.fn();
    const aim = aimSender(send);
    aim.move({ x: 1, y: 0 });
    aim.move({ x: 0, y: 1 });
    aim.release();
    aim.release();
    vi.advanceTimersByTime(100);
    expect(send.mock.calls).toEqual([[{ x: 1, y: 0 }], [{ x: 0, y: 1 }]]);
  });

  it("sends nothing if never moved", () => {
    const send = vi.fn();
    aimSender(send).release();
    vi.advanceTimersByTime(100);
    expect(send).not.toHaveBeenCalled();
  });
});
