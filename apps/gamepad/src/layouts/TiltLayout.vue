<script setup lang="ts">
import { sendInput } from "../session.ts";
import TiltBar from "../TiltBar.vue";
import { useTilt } from "../useTilt.ts";

const tilt = useTilt();
</script>

<template>
  <div class="flex flex-1 flex-col items-center gap-6 p-6 select-none">
    <TiltBar class="max-w-sm" :tilt="tilt" />
    <button
      class="btn btn-accent h-auto w-full flex-1 touch-none text-5xl select-none active:brightness-75"
      @pointerdown.prevent="sendInput({ button: 'smash' })"
    >
      Smash
    </button>
  </div>
</template>
