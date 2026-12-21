<script setup lang="ts">
import { onUnmounted, reactive } from "vue";
import { sendInput } from "../session.ts";
import TiltBar from "../TiltBar.vue";
import { useTilt } from "../useTilt.ts";

type Pedal = "gas" | "brake";

const tilt = useTilt();
const held = reactive({ gas: false, brake: false });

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

onUnmounted(() => {
  release("gas");
  release("brake");
});
</script>

<template>
  <div class="flex flex-1 flex-col gap-6 p-6 select-none">
    <TiltBar :tilt="tilt" />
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
