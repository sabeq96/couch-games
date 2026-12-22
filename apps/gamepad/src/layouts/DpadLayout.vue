<script setup lang="ts">
import { onMounted, onUnmounted, reactive } from "vue";
import type { Direction } from "@couch/games";
import { directionsAt } from "../dpad.ts";
import { sendInput } from "../session.ts";

type Button = "a" | "b";

const dirs = [
  { dpad: "up", label: "▲", cls: "col-start-2 row-start-1" },
  { dpad: "left", label: "◀", cls: "col-start-1 row-start-2" },
  { dpad: "right", label: "▶", cls: "col-start-3 row-start-2" },
  { dpad: "down", label: "▼", cls: "col-start-2 row-start-3" },
] as const;

const held = reactive(new Set<Direction | Button>());
/** The finger on the D-pad; it may slide from one direction to the next. */
let thumb: number | null = null;

function point(directions: ReadonlyArray<Direction>) {
  // Presses first, so sliding from one direction to the next never lets go of both.
  for (const dpad of directions) {
    if (!held.has(dpad)) {
      held.add(dpad);
      sendInput({ dpad, down: true });
    }
  }
  for (const { dpad } of dirs) {
    if (held.has(dpad) && !directions.includes(dpad)) {
      held.delete(dpad);
      sendInput({ dpad, down: false });
    }
  }
}

function follow(event: PointerEvent) {
  if (event.pointerId === thumb) {
    const r = (event.currentTarget as Element).getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width;
    const y = (event.clientY - r.top) / r.height;
    point(directionsAt(2 * x - 1, 2 * y - 1));
  }
}

/** Keeps events coming when a finger slides off. */
function capture(event: PointerEvent) {
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
}

function thumbDown(event: PointerEvent) {
  if (thumb === null) {
    thumb = event.pointerId;
    capture(event);
    follow(event);
  }
}

function thumbUp(event: PointerEvent) {
  if (event.pointerId === thumb) {
    thumb = null;
    point([]);
  }
}

function press(button: Button, event: PointerEvent) {
  if (!held.has(button)) {
    held.add(button);
    sendInput({ button, down: true });
    capture(event);
  }
}

function release(button: Button) {
  if (held.delete(button)) {
    sendInput({ button, down: false });
  }
}

function releaseAll() {
  thumb = null;
  point([]);
  release("a");
  release("b");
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
</script>

<template>
  <div class="flex flex-1 flex-col justify-center gap-8 p-6 select-none" @contextmenu.prevent>
    <div class="flex items-center justify-between gap-4">
      <div
        class="grid touch-none grid-cols-3 grid-rows-3 gap-2"
        data-pad="dpad"
        @pointerdown.prevent="thumbDown"
        @pointermove="follow"
        @pointerup="thumbUp"
        @pointercancel="thumbUp"
        @lostpointercapture="thumbUp"
        @touchstart.prevent
      >
        <div
          v-for="d in dirs"
          :key="d.dpad"
          class="btn pointer-events-none size-20 text-3xl"
          :class="[d.cls, held.has(d.dpad) ? 'btn-primary' : 'btn-neutral']"
        >
          {{ d.label }}
        </div>
      </div>
      <div class="flex flex-col gap-6">
        <button
          class="btn btn-secondary btn-circle size-24 touch-none text-3xl"
          :class="{ 'brightness-75': held.has('b') }"
          data-pad="b"
          @pointerdown.prevent="press('b', $event)"
          @pointerup="release('b')"
          @pointercancel="release('b')"
          @lostpointercapture="release('b')"
          @touchstart.prevent
        >
          B
        </button>
        <button
          class="btn btn-primary btn-circle size-24 touch-none text-3xl"
          :class="{ 'brightness-75': held.has('a') }"
          data-pad="a"
          @pointerdown.prevent="press('a', $event)"
          @pointerup="release('a')"
          @pointercancel="release('a')"
          @lostpointercapture="release('a')"
          @touchstart.prevent
        >
          A
        </button>
      </div>
    </div>
  </div>
</template>
