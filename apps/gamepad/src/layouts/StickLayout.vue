<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { sendInput } from "../session.ts";
import { clampToRadius, stickSender, stickVector } from "../stick.ts";
import type { Point } from "../stick.ts";

const RADIUS = 64; // px of thumb travel from the centre to the rim

const sender = stickSender((stick) => sendInput({ stick }));
// Each half follows the first finger on it, so two thumbs never steal from each other.
let stickPointer: number | null = null;
let buttonPointer: number | null = null;
let origin: Point = { x: 0, y: 0 }; // where the thumb landed, in client px

const base = ref<Point | null>(null); // same place, in px within the left half
const knob = ref<Point>({ x: 0, y: 0 });
const button = ref<"idle" | "pressed">("idle");

/** Keeps events coming when the thumb slides off its half. */
function capture(event: PointerEvent) {
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
}

function stickDown(event: PointerEvent) {
  if (stickPointer !== null) {
    return;
  }
  stickPointer = event.pointerId;
  const rect = (event.currentTarget as Element).getBoundingClientRect();
  origin = { x: event.clientX, y: event.clientY };
  base.value = { x: origin.x - rect.left, y: origin.y - rect.top };
  knob.value = { x: 0, y: 0 };
  capture(event);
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

function buttonDown(event: PointerEvent) {
  if (buttonPointer !== null) {
    return;
  }
  buttonPointer = event.pointerId;
  button.value = "pressed";
  sendInput({ button: "a", down: true });
  capture(event);
}

function releaseButton() {
  if (buttonPointer === null) {
    return;
  }
  buttonPointer = null;
  button.value = "idle";
  sendInput({ button: "a", down: false });
}

function releaseAll() {
  releaseStick();
  releaseButton();
}

function onVisibility() {
  if (document.visibilityState === "hidden") {
    releaseAll();
  }
}

// A lifted finger never reaches a hidden or unfocused page, so let go for it.
onMounted(() => {
  window.addEventListener("blur", releaseAll);
  document.addEventListener("visibilitychange", onVisibility);
});

onUnmounted(() => {
  window.removeEventListener("blur", releaseAll);
  document.removeEventListener("visibilitychange", onVisibility);
  releaseAll();
});

function endStick(event: PointerEvent) {
  if (event.pointerId === stickPointer) {
    releaseStick();
  }
}

function endButton(event: PointerEvent) {
  if (event.pointerId === buttonPointer) {
    releaseButton();
  }
}
</script>

<template>
  <div class="stick-layout flex flex-1 touch-none select-none" @contextmenu.prevent>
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

    <div
      class="relative basis-1/2 touch-none"
      data-pad="a"
      :data-phase="button"
      @pointerdown.prevent="buttonDown"
      @pointerup="endButton"
      @pointercancel="endButton"
      @lostpointercapture="endButton"
      @touchstart.prevent
    >
      <div
        class="face pointer-events-none absolute inset-y-0 right-0 left-1.5 flex items-center justify-center rounded-3xl"
        :class="button"
      >
        <span class="text-6xl font-black">A</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stick-layout {
  padding: 0 max(0.75rem, env(safe-area-inset-right)) max(1.25rem, env(safe-area-inset-bottom))
    max(0.75rem, env(safe-area-inset-left));
  -webkit-touch-callout: none;
}

/* A chunky key: the dark edge below it shrinks as it is pushed in. */
.face {
  --edge: color-mix(in oklab, var(--color-primary) 55%, black);
  background: color-mix(in oklab, var(--color-primary) 75%, black);
  color: var(--color-primary-content);
  box-shadow:
    0 8px 0 var(--edge),
    inset 0 3px 0 rgb(255 255 255 / 0.25);
  translate: 0 -8px;
  margin-top: 8px;
}
.face.pressed {
  background: var(--color-primary);
  translate: 0 -2px;
  box-shadow:
    0 2px 0 var(--edge),
    inset 0 6px 14px rgb(0 0 0 / 0.35);
}
</style>
