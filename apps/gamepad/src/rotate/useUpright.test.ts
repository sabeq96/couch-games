import { afterEach, expect, it, vi } from "vite-plus/test";
import { effectScope } from "vue";
import { useUpright } from "./useUpright.ts";

afterEach(() => vi.unstubAllGlobals());

it("follows the phone as it turns, and stops listening when done", () => {
  const query = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("window", { matchMedia: () => query });
  const turn = (matches: boolean) => {
    query.matches = matches;
    query.dispatchEvent(new Event("change"));
  };

  const scope = effectScope();
  const upright = scope.run(() => useUpright())!;
  expect(upright.value).toBe(true);
  turn(false);
  expect(upright.value).toBe(false);
  scope.stop();
  turn(true);
  expect(upright.value).toBe(false);
});
