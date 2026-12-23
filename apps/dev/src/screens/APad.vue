<script setup lang="ts">
import { onUnmounted, ref } from "vue";
import { clampToRadius, stickVector } from "@couch/pad";
import type { Point } from "@couch/pad";
import type { AimInput, ButtonInput } from "@couch/games";

/** The A button: only a press that starts on it counts, and dragging from there aims. */

const RADIUS = 64; // px of travel for a full aim, as on the phone

const emit = defineEmits<{ input: [data: ButtonInput | AimInput] }>();

let pointer: number | null = null;
let origin: Point = { x: 0, y: 0 };
const knob = ref<Point>({ x: 0, y: 0 });
const held = ref(false);

function press(event: PointerEvent) {
  if (event.button !== 0 || pointer !== null) {
    return;
  }
  pointer = event.pointerId;
  origin = { x: event.clientX, y: event.clientY };
  (event.currentTarget as HTMLElement).setPointerCapture(pointer);
  held.value = true;
  emit("input", { button: "a", down: true });
}

function drag(event: PointerEvent) {
  if (event.pointerId !== pointer) {
    return;
  }
  const point = { x: event.clientX, y: event.clientY };
  knob.value = clampToRadius(origin, point, RADIUS);
  emit("input", { aim: stickVector(origin, point, RADIUS) });
}

function release() {
  if (pointer === null) {
    return;
  }
  pointer = null;
  held.value = false;
  knob.value = { x: 0, y: 0 };
  emit("input", { button: "a", down: false });
}

addEventListener("blur", release);
onUnmounted(() => removeEventListener("blur", release));
</script>

<template>
  <div
    class="pad"
    :class="{ held }"
    role="button"
    aria-label="A"
    @pointerdown.prevent="press"
    @pointermove="drag"
    @pointerup="release"
    @pointercancel="release"
    @lostpointercapture="release"
    @contextmenu.prevent
  >
    <span :style="{ translate: `${knob.x}px ${knob.y}px` }">A</span>
  </div>
</template>

<style scoped>
.pad {
  display: grid;
  place-items: center;
  width: 140px;
  height: 140px;
  border-radius: 24px;
  background: var(--brick);
  box-shadow: var(--toy-shadow);
  touch-action: none;
  user-select: none;
  cursor: pointer;
}
.pad.held {
  filter: brightness(1.2);
}
span {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.25);
  font: 900 40px/1 var(--toy-font);
}
</style>
