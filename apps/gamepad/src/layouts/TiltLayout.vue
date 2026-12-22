<script setup lang="ts">
import PadKey from "../PadKey.vue";
import TiltBar from "../TiltBar.vue";
import { useTilt } from "../useTilt.ts";

const tilt = useTilt();
</script>

<template>
  <div class="pad flex flex-1 flex-col gap-3 select-none" @contextmenu.prevent>
    <TiltBar :tilt="tilt" />
    <PadKey button="a" class="flex-1" />
  </div>
</template>
