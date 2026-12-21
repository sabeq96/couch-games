<script setup lang="ts">
defineProps<{ tilt: number }>();
</script>

<template>
  <div class="relative h-10 w-full rounded-full bg-base-300">
    <div class="absolute inset-y-0 left-1/2 w-0.5 bg-base-content/30"></div>
    <div
      class="absolute top-1 bottom-1 w-8 -translate-x-1/2 rounded-full bg-primary"
      :style="{ left: `${50 + tilt * 45}%` }"
    ></div>
  </div>
</template>
