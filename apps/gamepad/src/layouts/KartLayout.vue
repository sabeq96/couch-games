<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from "vue";
import { sendInput } from "../session.ts";
import { gammaToTilt, throttle } from "../tilt.ts";

type Pedal = "gas" | "brake";

const tilt = ref(0);
const held = reactive({ gas: false, brake: false });
const send = throttle((value: number) => sendInput({ tilt: value }), 34);

function onOrientation(event: DeviceOrientationEvent) {
  tilt.value = gammaToTilt(event.gamma);
  send(tilt.value);
}

function press(button: Pedal) {
  held[button] = true;
  sendInput({ button, down: true });
}

function release(button: Pedal) {
  if (held[button]) {
    held[button] = false;
    sendInput({ button, down: false });
  }
}

onMounted(() => window.addEventListener("deviceorientation", onOrientation));

onUnmounted(() => {
  window.removeEventListener("deviceorientation", onOrientation);
  send.cancel();
  release("gas");
  release("brake");
});
</script>

<template>
  <div class="flex flex-1 flex-col gap-6 p-6 select-none">
    <div class="relative h-10 w-full rounded-full bg-base-300">
      <div class="absolute inset-y-0 left-1/2 w-0.5 bg-base-content/30"></div>
      <div
        class="absolute top-1 bottom-1 w-8 -translate-x-1/2 rounded-full bg-primary"
        :style="{ left: `${50 + tilt * 45}%` }"
      ></div>
    </div>
    <button
      class="btn btn-accent h-auto min-h-24 flex-2 touch-none text-4xl select-none active:brightness-75"
      @pointerdown.prevent="sendInput({ button: 'item', down: true })"
    >
      Item
    </button>
    <div class="flex min-h-24 flex-3 gap-4">
      <button
        class="btn btn-secondary h-auto min-h-24 flex-2 touch-none text-3xl select-none"
        :class="{ 'brightness-75': held.brake }"
        @pointerdown.prevent="press('brake')"
        @pointerup="release('brake')"
        @pointercancel="release('brake')"
        @pointerleave="release('brake')"
      >
        Brake
      </button>
      <button
        class="btn btn-primary h-auto min-h-24 flex-3 touch-none text-4xl select-none"
        :class="{ 'brightness-75': held.gas }"
        @pointerdown.prevent="press('gas')"
        @pointerup="release('gas')"
        @pointercancel="release('gas')"
        @pointerleave="release('gas')"
      >
        Gas
      </button>
    </div>
  </div>
</template>
