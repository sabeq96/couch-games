<script setup lang="ts">
// The gamepad's A (primary) / B (secondary) button, drawn like the phone's so the screen shows which one to press.
defineProps<{ button: "a" | "b" }>();
</script>

<template>
  <span
    class="inline-flex size-14 shrink-0 items-center justify-center rounded-full text-2xl font-black shadow-[inset_0_-5px_0_rgb(0_0_0/0.28)]"
    :class="
      button === 'a' ? 'bg-primary text-primary-content' : 'bg-secondary text-secondary-content'
    "
  >
    {{ button.toUpperCase() }}
  </span>
</template>
