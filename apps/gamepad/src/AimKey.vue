<script setup lang="ts">
import { ref } from "vue";
import ChunkyKey from "./ChunkyKey.vue";
import { sendInput } from "./session.ts";
import { aimSender, clampToRadius, stickVector } from "./stick.ts";
import type { Point } from "./stick.ts";

/** The A key, which also reports where a held A is dragged. */

const RADIUS = 64; // px of thumb travel for a full aim

const sender = aimSender((aim) => sendInput({ aim }));
let pointer: number | null = null; // the finger the key follows
let origin: Point = { x: 0, y: 0 }; // where it landed, in client px
const knob = ref<Point>({ x: 0, y: 0 });

function press(event: PointerEvent) {
  pointer = event.pointerId;
  origin = { x: event.clientX, y: event.clientY };
  sendInput({ button: "a", down: true });
}

function drag(event: PointerEvent) {
  if (event.pointerId !== pointer) {
    return;
  }
  const point = { x: event.clientX, y: event.clientY };
  knob.value = clampToRadius(origin, point, RADIUS);
  sender.move(stickVector(origin, point, RADIUS));
}

function release() {
  pointer = null;
  knob.value = { x: 0, y: 0 };
  sender.release(); // before the release of A, which acts on it
  sendInput({ button: "a", down: false });
}
</script>

<template>
  <ChunkyKey look="a" data-pad="a" @press="press" @release="release" @pointermove="drag">
    <span
      class="grid size-24 place-items-center rounded-full bg-neutral/20 text-6xl font-black uppercase"
      :style="{ translate: `${knob.x}px ${knob.y}px` }"
      >a</span
    >
  </ChunkyKey>
</template>
