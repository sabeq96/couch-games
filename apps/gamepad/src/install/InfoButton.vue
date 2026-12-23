<script setup lang="ts">
import { install } from "./install.ts";
</script>

<template>
  <button
    v-if="install.platform"
    type="button"
    class="btn btn-circle border-none bg-base-300 text-2xl font-black shadow-(--toy-shadow) active:translate-y-1 active:shadow-none"
    aria-label="How to install"
    @click="install.open = true"
  >
    i
  </button>
</template>
