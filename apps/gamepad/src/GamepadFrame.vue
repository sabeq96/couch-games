<script setup lang="ts">
import InfoButton from "./install/InfoButton.vue";
import { isLeader, quit, state } from "./session.ts";

function confirmQuit() {
  if (confirm("Quit the game?")) {
    quit();
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header class="flex items-center justify-between p-4 landscape:py-1">
      <span class="text-xl font-black"
        ><span v-if="isLeader" title="Leader">👑 </span>{{ state.name }}</span
      >
      <button
        v-if="isLeader && state.room?.inGame"
        class="btn btn-sm btn-error rounded-full font-extrabold shadow-(--toy-shadow)"
        @click="confirmQuit"
      >
        Quit
      </button>
      <InfoButton v-else-if="!state.room?.inGame" class="btn-sm text-lg" />
    </header>
    <slot />
  </div>
</template>
