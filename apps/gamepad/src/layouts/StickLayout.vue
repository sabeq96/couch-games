<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { sendInput } from "../session.ts";
import { clampToRadius, stickSender, stickVector } from "../stick.ts";
import type { Point } from "../stick.ts";

const RADIUS = 64; // px of thumb travel from the centre to the rim
// The game's charge: full power, then dizzy if held on.
const CHARGE = { fullMs: 1000, limitMs: 1500 };

const sender = stickSender((stick) => sendInput({ stick }));
// Each half follows the first finger on it, so two thumbs never steal from each other.
let stickPointer: number | null = null;
let dashPointer: number | null = null;
let origin: Point = { x: 0, y: 0 }; // where the thumb landed, in client px

const base = ref<Point | null>(null); // same place, in px within the left half
const knob = ref<Point>({ x: 0, y: 0 });
const dash = ref<"idle" | "charging" | "full" | "dizzy">("idle");
const label = { idle: "Dash", charging: "Charging", full: "Let go!", dizzy: "Dizzy!" };
const hint = {
  idle: "Hold to charge, release to roll",
  charging: "Release to roll",
  full: "Release to roll",
  dizzy: "Held too long",
};
let timers: Array<ReturnType<typeof setTimeout>> = [];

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

function dashDown(event: PointerEvent) {
  if (dashPointer !== null) {
    return;
  }
  dashPointer = event.pointerId;
  dash.value = "charging";
  timers = [
    setTimeout(() => (dash.value = "full"), CHARGE.fullMs),
    setTimeout(() => (dash.value = "dizzy"), CHARGE.limitMs),
  ];
  sendInput({ button: "dash", down: true });
  capture(event);
}

function releaseDash() {
  if (dashPointer === null) {
    return;
  }
  dashPointer = null;
  dash.value = "idle";
  timers.forEach(clearTimeout);
  sendInput({ button: "dash", down: false });
}

function releaseAll() {
  releaseStick();
  releaseDash();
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

function endDash(event: PointerEvent) {
  if (event.pointerId === dashPointer) {
    releaseDash();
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
      <p
        v-if="!base"
        class="pointer-events-none absolute inset-x-0 top-[calc(50%+5rem)] text-center text-sm opacity-50"
      >
        Drag to walk
      </p>
    </div>

    <div
      class="relative basis-1/2 touch-none"
      data-pad="dash"
      :data-phase="dash"
      @pointerdown.prevent="dashDown"
      @pointerup="endDash"
      @pointercancel="endDash"
      @lostpointercapture="endDash"
      @touchstart.prevent
    >
      <div
        class="face pointer-events-none absolute inset-y-0 right-0 left-1.5 flex flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl"
        :class="dash"
      >
        <div v-if="dash !== 'idle'" class="fill absolute inset-0"></div>
        <!-- Time left before dizzy. -->
        <div v-if="dash === 'full'" class="limit absolute inset-x-0 top-0 h-3 bg-error"></div>
        <span class="relative text-[min(3rem,7vw)] font-black tracking-wide uppercase">{{
          label[dash]
        }}</span>
        <span class="relative px-3 text-center text-sm font-semibold opacity-80">
          {{ hint[dash] }}
        </span>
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
.face:not(.idle) {
  translate: 0 -2px;
  box-shadow:
    0 2px 0 var(--edge),
    inset 0 6px 14px rgb(0 0 0 / 0.35);
}

.fill {
  background: var(--color-primary);
  transform-origin: bottom;
  animation: charge 1s linear both; /* CHARGE.fullMs */
}

.face.full {
  --edge: color-mix(in oklab, var(--color-warning) 55%, black);
  color: var(--color-warning-content);
}
.full .fill {
  background: repeating-linear-gradient(
    45deg,
    var(--color-warning) 0 18px,
    color-mix(in oklab, var(--color-warning) 80%, white) 18px 36px
  );
  animation: pulse 0.25s ease-in-out infinite alternate;
}
.limit {
  transform-origin: left;
  animation: drain 0.5s linear both; /* CHARGE.limitMs - CHARGE.fullMs */
}

.face.dizzy {
  --edge: color-mix(in oklab, var(--color-error) 55%, black);
  color: var(--color-error-content);
}
.dizzy .fill {
  background: var(--color-error);
  animation: none;
}
.dizzy span {
  animation: wobble 0.18s ease-in-out infinite alternate;
}

@keyframes charge {
  from {
    scale: 1 0;
  }
}
@keyframes pulse {
  to {
    filter: brightness(1.25);
  }
}
@keyframes drain {
  to {
    scale: 0 1;
  }
}
@keyframes wobble {
  from {
    rotate: -4deg;
  }
  to {
    rotate: 4deg;
  }
}
</style>
