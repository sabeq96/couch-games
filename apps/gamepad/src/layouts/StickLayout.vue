<script setup lang="ts">
import PadKey from "../PadKey.vue";
import ThumbStick from "../ThumbStick.vue";
</script>

<template>
  <div class="pad flex flex-1 touch-none select-none" @contextmenu.prevent>
    <ThumbStick />

    <PadKey button="a" class="basis-1/2 pl-1.5" />
  </div>
</template>
