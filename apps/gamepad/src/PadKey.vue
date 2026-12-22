<script setup lang="ts">
import { ref } from "vue";
import type { ButtonInput } from "@couch/games";
import { sendInput } from "./session.ts";
import { useLetGo } from "./useLetGo.ts";

const props = defineProps<{ button: ButtonInput["button"] }>();

// Follows the first finger on it, so two thumbs never steal from each other.
let pointer: number | null = null;
const phase = ref<"idle" | "pressed">("idle");

function press(event: PointerEvent) {
  if (pointer !== null) {
    return;
  }
  pointer = event.pointerId;
  phase.value = "pressed";
  sendInput({ button: props.button, down: true });
  // Keeps events coming when the thumb slides off the key.
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
}

function release() {
  if (pointer === null) {
    return;
  }
  pointer = null;
  phase.value = "idle";
  sendInput({ button: props.button, down: false });
}

function end(event: PointerEvent) {
  if (event.pointerId === pointer) {
    release();
  }
}

useLetGo(release);
</script>

<template>
  <div
    class="flex touch-none"
    :data-pad="button"
    :data-phase="phase"
    @pointerdown.prevent="press"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
    @touchstart.prevent
  >
    <div
      class="face pointer-events-none flex flex-1 items-center justify-center rounded-3xl"
      :class="[button, phase]"
    >
      <span class="text-6xl font-black uppercase">{{ button }}</span>
    </div>
  </div>
</template>

<style scoped>
/* A chunky key: the dark edge below it shrinks as it is pushed in. */
.face {
  --edge: color-mix(in oklab, var(--key) 55%, black);
  background: color-mix(in oklab, var(--key) 75%, black);
  color: var(--on-key);
  box-shadow:
    0 8px 0 var(--edge),
    inset 0 3px 0 rgb(255 255 255 / 0.25);
  translate: 0 -8px;
  margin-top: 8px;
}
.face.pressed {
  background: var(--key);
  translate: 0 -2px;
  box-shadow:
    0 2px 0 var(--edge),
    inset 0 6px 14px rgb(0 0 0 / 0.35);
}
/* A and B keep their colours from the menu's D-pad. */
.a {
  --key: var(--color-primary);
  --on-key: var(--color-primary-content);
}
.b {
  --key: var(--color-secondary);
  --on-key: var(--color-secondary-content);
}
.x {
  --key: var(--color-accent);
  --on-key: color-mix(in oklab, var(--color-accent) 12%, white); /* its own is too dark here */
}
</style>
