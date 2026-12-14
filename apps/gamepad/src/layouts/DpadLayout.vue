<script setup lang="ts">
import { sendInput } from "../session.ts";

defineProps<{ hint?: string }>();

const dirs = [
  { dpad: "up", label: "▲", cls: "col-start-2 row-start-1" },
  { dpad: "left", label: "◀", cls: "col-start-1 row-start-2" },
  { dpad: "right", label: "▶", cls: "col-start-3 row-start-2" },
  { dpad: "down", label: "▼", cls: "col-start-2 row-start-3" },
] as const;
</script>

<template>
  <div class="flex flex-1 flex-col justify-center gap-8 p-6 select-none">
    <p v-if="hint" class="text-center text-lg opacity-70">{{ hint }}</p>
    <div class="flex items-center justify-between gap-4">
      <div class="grid grid-cols-3 grid-rows-3 gap-2">
        <button
          v-for="d in dirs"
          :key="d.dpad"
          class="btn btn-neutral size-20 touch-none text-3xl"
          :class="d.cls"
          @pointerdown.prevent="sendInput({ dpad: d.dpad })"
        >
          {{ d.label }}
        </button>
      </div>
      <div class="flex flex-col gap-6">
        <button
          class="btn btn-secondary btn-circle size-24 touch-none text-3xl"
          @pointerdown.prevent="sendInput({ button: 'b' })"
        >
          B
        </button>
        <button
          class="btn btn-primary btn-circle size-24 touch-none text-3xl"
          @pointerdown.prevent="sendInput({ button: 'a' })"
        >
          A
        </button>
      </div>
    </div>
  </div>
</template>
