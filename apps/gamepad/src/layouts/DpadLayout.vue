<script setup lang="ts">
import ChunkyKey from "../ChunkyKey.vue";
import { sendInput } from "../session.ts";

const dirs = [
  { dpad: "up", label: "▲", cls: "col-start-2 row-start-1" },
  { dpad: "left", label: "◀", cls: "col-start-1 row-start-2" },
  { dpad: "right", label: "▶", cls: "col-start-3 row-start-2" },
  { dpad: "down", label: "▼", cls: "col-start-2 row-start-3" },
] as const;
const buttons = [
  { button: "b", cls: "flex-2 pr-1.5" },
  { button: "a", cls: "flex-3 pl-1.5" },
] as const;
</script>

<template>
  <div class="pad flex flex-1 flex-col gap-3 select-none landscape:flex-row" @contextmenu.prevent>
    <div
      class="flex flex-3 items-center justify-center rounded-3xl bg-base-300 p-3 shadow-[inset_0_6px_16px_rgb(0_0_0/0.45)] landscape:basis-1/2"
    >
      <div
        class="grid aspect-square w-full max-w-80 grid-cols-3 grid-rows-3 gap-1.5 landscape:max-w-64"
      >
        <ChunkyKey
          v-for="d in dirs"
          :key="d.dpad"
          look="arrow"
          :data-pad="d.dpad"
          :class="d.cls"
          @press="sendInput({ dpad: d.dpad })"
        >
          <span class="text-3xl">{{ d.label }}</span>
        </ChunkyKey>
      </div>
    </div>
    <div class="flex min-h-24 flex-2 landscape:basis-1/2">
      <ChunkyKey
        v-for="b in buttons"
        :key="b.button"
        :look="b.button"
        :data-pad="b.button"
        :class="b.cls"
        @press="sendInput({ button: b.button })"
      >
        <span class="text-6xl font-black uppercase">{{ b.button }}</span>
      </ChunkyKey>
    </div>
  </div>
</template>
