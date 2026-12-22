<script setup lang="ts">
import PadKey from "../PadKey.vue";
import TiltBar from "../TiltBar.vue";
import { useTilt } from "../useTilt.ts";

const tilt = useTilt();
</script>

<template>
  <div class="pad flex flex-1 flex-col gap-3 select-none" @contextmenu.prevent>
    <TiltBar :tilt="tilt" />
    <PadKey button="x" class="min-h-24 flex-2" />
    <div class="flex min-h-24 flex-3">
      <PadKey button="b" class="flex-2 pr-1.5" />
      <PadKey button="a" class="flex-3 pl-1.5" />
    </div>
  </div>
</template>
