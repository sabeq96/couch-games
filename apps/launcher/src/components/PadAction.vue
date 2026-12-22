<script setup lang="ts">
import PadButton from "./PadButton.vue";

// An on-screen action labelled with the gamepad button that triggers it; also clickable.
defineProps<{ button: "a" | "b"; disabled?: boolean }>();
defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    class="flex items-center gap-4 rounded-full pr-5 text-4xl font-extrabold transition-opacity enabled:hover:opacity-80 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-base-content disabled:opacity-30"
    :disabled="disabled"
    @click="$emit('click')"
  >
    <PadButton :button="button" />
    <slot />
  </button>
</template>
