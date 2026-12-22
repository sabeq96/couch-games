<script setup lang="ts">
import { ref } from "vue";
import PadKey from "../PadKey.vue";
import { sendInput } from "../session.ts";
import { clampToRadius, stickSender, stickVector } from "../stick.ts";
import type { Point } from "../stick.ts";
import { useLetGo } from "../useLetGo.ts";

const RADIUS = 64; // px of thumb travel from the centre to the rim

const sender = stickSender((stick) => sendInput({ stick }));
// Follows the first finger on it, so two thumbs never steal from each other.
let stickPointer: number | null = null;
let origin: Point = { x: 0, y: 0 }; // where the thumb landed, in client px

const base = ref<Point | null>(null); // same place, in px within the left half
const knob = ref<Point>({ x: 0, y: 0 });

function stickDown(event: PointerEvent) {
  if (stickPointer !== null) {
    return;
  }
  stickPointer = event.pointerId;
  const rect = (event.currentTarget as Element).getBoundingClientRect();
  origin = { x: event.clientX, y: event.clientY };
  base.value = { x: origin.x - rect.left, y: origin.y - rect.top };
  knob.value = { x: 0, y: 0 };
  // Keeps events coming when the thumb slides off its half.
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
}

function stickMove(event: PointerEvent) {
  if (event.pointerId !== stickPointer) {
    return;
  }
  const point = { x: event.clientX, y: event.clientY };
  knob.value = clampToRadius(origin, point, RADIUS);
  sender.move(stickVector(origin, point, RADIUS));
}

function releaseStick() {
  stickPointer = null;
  base.value = null;
  knob.value = { x: 0, y: 0 };
  sender.release();
}

function endStick(event: PointerEvent) {
  if (event.pointerId === stickPointer) {
    releaseStick();
  }
}

useLetGo(releaseStick);
</script>

<template>
  <div class="pad flex flex-1 touch-none select-none" @contextmenu.prevent>
    <div
      class="relative basis-1/2 touch-none overflow-hidden"
      data-pad="stick"
      @pointerdown.prevent="stickDown"
      @pointermove="stickMove"
      @pointerup="endStick"
      @pointercancel="endStick"
      @lostpointercapture="endStick"
      @touchstart.prevent
    >
      <div
        class="pointer-events-none absolute inset-y-0 right-1.5 left-0 rounded-3xl bg-base-300 shadow-[inset_0_6px_16px_rgb(0_0_0/0.45)]"
      ></div>
      <div
        class="pointer-events-none absolute size-32 -translate-1/2 rounded-full border-4 bg-base-100 shadow-[inset_0_4px_12px_rgb(0_0_0/0.6)]"
        :class="base ? 'border-primary' : 'border-base-content/15 opacity-60'"
        :style="base ? { left: `${base.x}px`, top: `${base.y}px` } : { left: '50%', top: '50%' }"
      >
        <span class="absolute inset-x-0 top-1 text-center text-xs opacity-40">▲</span>
        <span class="absolute inset-x-0 bottom-1 text-center text-xs opacity-40">▼</span>
        <span class="absolute inset-y-0 left-1.5 flex items-center text-xs opacity-40">◀</span>
        <span class="absolute inset-y-0 right-1.5 flex items-center text-xs opacity-40">▶</span>
        <div
          data-knob
          class="absolute top-1/2 left-1/2 size-16 rounded-full bg-linear-to-b from-primary to-primary/60 shadow-[0_6px_10px_rgb(0_0_0/0.5),inset_0_2px_0_rgb(255_255_255/0.35)]"
          :style="{ translate: `calc(-50% + ${knob.x}px) calc(-50% + ${knob.y}px)` }"
        ></div>
      </div>
    </div>

    <PadKey button="a" class="basis-1/2 pl-1.5" />
  </div>
</template>
