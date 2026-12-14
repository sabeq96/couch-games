<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { sendInput } from "../session.ts";
import { gammaToTilt, throttle } from "../tilt.ts";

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
</script>

<template>
  <div class="flex flex-1 flex-col items-center justify-center gap-8 p-6">
    <p class="text-3xl font-bold">Tilt your phone to move</p>
    <div class="relative h-10 w-full max-w-sm rounded-full bg-base-300">
      <div class="absolute inset-y-0 left-1/2 w-0.5 bg-base-content/30"></div>
      <div
        class="absolute top-1 bottom-1 w-8 -translate-x-1/2 rounded-full bg-primary"
        :style="{ left: `${50 + tilt * 45}%` }"
      ></div>
    </div>
  </div>
</template>
