<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import InfoButton from "./install/InfoButton.vue";
import { isLeader, quit, state } from "./session.ts";

let wakeLock: WakeLockSentinel | undefined;
let unmounted = false;

// The browser drops the lock when the page is hidden, so ask again when visible.
async function requestWakeLock() {
  try {
    const lock = await navigator.wakeLock?.request("screen");
    if (unmounted) {
      void lock?.release();
    } else {
      wakeLock = lock;
    }
  } catch {
    // Wake lock is a nicety; ignore refusals.
  }
}

function onVisibility() {
  if (document.visibilityState === "visible") {
    void requestWakeLock();
  }
}

onMounted(() => {
  document.addEventListener("visibilitychange", onVisibility);
  void requestWakeLock();
});

onUnmounted(() => {
  unmounted = true;
  document.removeEventListener("visibilitychange", onVisibility);
  void wakeLock?.release().catch(() => {});
});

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
