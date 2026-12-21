<script setup lang="ts">
import TiltBar from "../TiltBar.vue";
import { useTilt } from "../useTilt.ts";

const tilt = useTilt();
</script>

<template>
  <div class="flex flex-1 flex-col items-center justify-center gap-8 p-6">
    <TiltBar class="max-w-sm" :tilt="tilt" />
  </div>
</template>
