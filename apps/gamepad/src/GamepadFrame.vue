<script setup lang="ts">
import { isLeader, quit, state } from "./session.ts";

function confirmQuit() {
  if (confirm("Quit the game?")) {
    quit();
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="flex items-center justify-between p-4">
      <span class="text-xl font-bold">{{ state.name }}</span>
      <button
        v-if="isLeader && state.lobby?.inGame"
        class="btn btn-sm btn-error"
        @click="confirmQuit"
      >
        Quit
      </button>
    </header>
    <slot />
  </div>
</template>
