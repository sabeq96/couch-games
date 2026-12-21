import { onMounted, onUnmounted, ref } from "vue";
import type { Ref } from "vue";
import { sendInput } from "./session.ts";
import { gammaToTilt, throttle } from "./tilt.ts";

/** Phone tilt (-1…1) from device orientation, sent to the host at most every 34 ms while mounted. */
export function useTilt(): Ref<number> {
  const tilt = ref(0);
  const send = throttle((value: number) => sendInput({ tilt: value }), 34);

  function onOrientation(event: DeviceOrientationEvent) {
    tilt.value = gammaToTilt(event.gamma);
    send(tilt.value);
  }

  onMounted(() => window.addEventListener("deviceorientation", onOrientation));
  onUnmounted(() => {
    window.removeEventListener("deviceorientation", onOrientation);
    send.cancel();
  });
  return tilt;
}
