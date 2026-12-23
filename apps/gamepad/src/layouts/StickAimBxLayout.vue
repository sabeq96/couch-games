<script setup lang="ts">
import AimKey from "../AimKey.vue";
import PadKey from "../PadKey.vue";
import ThumbStick from "../ThumbStick.vue";
</script>

<template>
  <div class="pad flex flex-1 touch-none select-none" @contextmenu.prevent>
    <ThumbStick />
    <div class="flex basis-1/2 flex-col gap-3 pl-1.5">
      <PadKey button="x" class="flex-2" />
      <PadKey button="b" class="flex-2" />
      <AimKey class="flex-3" />
    </div>
  </div>
</template>
