import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { inputReceiver, inputSender } from "./inputs.ts";
import type { Inputs } from "./inputs.ts";

const stick = (x: number) => ({ stick: { x, y: 0 } });
const button = (down: boolean) => ({ button: "a", down });

/** A phone and a host; `lose` says which packets of the quick way never arrive. */
function pair(lose: (nth: number) => boolean = () => false) {
  const got: Array<unknown> = [];
  const receive = inputReceiver((data) => got.push(data));
  const late: Array<Inputs> = []; // the sure way, delivered when a test says so
  let nth = 0;
  const input = inputSender(
    (packet) => {
      if (!lose(nth++)) {
        receive(packet);
      }
    },
    (packet) => late.push(packet),
  );
  return { got, late, receive, input };
}

describe("inputs", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("arrive at once, each one time, in order", () => {
    const { got, late, receive, input } = pair();
    input(stick(0.1), "stick");
    input(button(true));
    input(stick(0.2), "stick");
    input(button(false));
    vi.advanceTimersByTime(1000);
    late.forEach(receive);
    expect(got).toEqual([stick(0.1), button(true), stick(0.2), button(false)]);
  });

  it("make up for a lost packet with the next one", () => {
    const { got, input } = pair((nth) => nth === 0);
    input(button(true));
    expect(got).toEqual([]);
    input(stick(0.5), "stick");
    expect(got).toEqual([button(true), stick(0.5)]);
  });

  it("are repeated soon when nothing follows a lost one", () => {
    const { got, input } = pair((nth) => nth < 2);
    input(button(true));
    vi.advanceTimersByTime(60);
    expect(got).toEqual([button(true)]);
  });

  it("send only the newest of what replaces itself", () => {
    const { got, input } = pair((nth) => nth < 3);
    input(stick(0.1), "stick");
    input(stick(0.2), "stick");
    input(stick(0.3), "stick");
    input(button(true));
    expect(got).toEqual([stick(0.3), button(true)]);
  });

  it("all get there by the sure way when the quick one is dead", () => {
    const { got, late, receive, input } = pair(() => true);
    input(button(true));
    input(stick(0.1), "stick");
    input(button(false));
    input(stick(0.9), "stick");
    vi.advanceTimersByTime(1000);
    late.forEach(receive);
    expect(got).toEqual([button(true), stick(0.1), button(false), stick(0.9)]);
  });

  it("never go back to an older one", () => {
    const { got, late, receive, input } = pair();
    input(button(true));
    input(button(false));
    late.forEach(receive); // both sure copies come after
    expect(got).toEqual([button(true), button(false)]);
  });
});
