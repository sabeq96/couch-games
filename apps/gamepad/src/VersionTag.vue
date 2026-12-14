<script setup lang="ts">
// Build version in the corner, to check the TV and phones run the latest deploy.
const version = __APP_VERSION__;
</script>

<template>
  <span class="pointer-events-none fixed right-2 bottom-1 z-50 font-mono text-xs opacity-40">
    v{{ version }}
  </span>
</template>
