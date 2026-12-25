<script setup lang="ts">
import { mute, sound, unlockSound } from "../sound.ts";

/** Mutes the TV and back. While the browser keeps the page silent it asks for the click that ends that. */
function press() {
  mute(!sound.locked && !sound.muted);
  void unlockSound();
}
</script>

<template>
  <button
    class="btn btn-lg rounded-full font-extrabold"
    :class="sound.locked ? 'btn-primary' : 'btn-square'"
    :aria-label="sound.locked ? undefined : sound.muted ? 'Unmute' : 'Mute'"
    @pointerdown.stop
    @click="press"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-8"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6.5 9H3v6h3.5l4.5 4z" fill="currentColor" />
      <path v-if="sound.locked || sound.muted" d="M3 3l18 18" />
      <path v-else d="M15 9a4.2 4.2 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12" />
    </svg>
    <template v-if="sound.locked">Click for sound</template>
  </button>
</template>
