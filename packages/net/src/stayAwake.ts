/**
 * Keeps the screen on while the page is open: a device that sleeps loses its connection. The browser drops the lock when the page is
 * hidden and may refuse it, for one until the first touch or on a low battery, so it is asked for again.
 */
export function stayAwake(): void {
  let lock: WakeLockSentinel | undefined;
  let asking = false;

  async function ask() {
    if (asking || lock?.released === false || document.visibilityState !== "visible") {
      return;
    }
    asking = true;
    try {
      lock = await navigator.wakeLock?.request("screen");
    } catch {
      // Refused; the next touch asks again.
    }
    asking = false;
  }

  document.addEventListener("visibilitychange", () => void ask());
  window.addEventListener("pointerup", () => void ask());
  void ask();
}
