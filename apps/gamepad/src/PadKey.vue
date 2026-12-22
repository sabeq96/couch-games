<script setup lang="ts">
import type { ButtonInput } from "@couch/games";
import ChunkyKey from "./ChunkyKey.vue";
import { sendInput } from "./session.ts";

/** A button on a game's pad: reports its press and its release. */
defineProps<{ button: ButtonInput["button"] }>();
</script>

<template>
  <ChunkyKey
    :look="button"
    :data-pad="button"
    @press="sendInput({ button, down: true })"
    @release="sendInput({ button, down: false })"
  >
    <span class="text-6xl font-black uppercase">{{ button }}</span>
  </ChunkyKey>
</template>
