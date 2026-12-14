<script setup lang="ts">
import { ref, watchEffect } from "vue";
import QRCode from "qrcode";
import type { RoomPlayer } from "../room.ts";

const props = defineProps<{
  code: string;
  players: Array<RoomPlayer>;
  leader: RoomPlayer | null;
  large?: boolean;
}>();

const qr = ref("");

watchEffect(async () => {
  if (!props.code) {
    qr.value = "";
    return;
  }
  const url = new URL(
    `gamepad/?code=${props.code}`,
    location.origin + import.meta.env.BASE_URL,
  ).toString();
  qr.value = await QRCode.toDataURL(url, { margin: 1, width: 512 });
});
</script>

<template>
  <div class="flex flex-col items-center gap-4">
    <img
      v-if="qr"
      :src="qr"
      alt="Scan to join"
      class="rounded-box bg-white p-2"
      :class="large ? 'w-80' : 'w-56'"
    />
    <p class="text-lg opacity-70">Scan, or open the gamepad and enter</p>
    <p class="font-mono font-bold tracking-widest" :class="large ? 'text-8xl' : 'text-6xl'">
      {{ code || "----" }}
    </p>
    <ul class="mt-2 w-full space-y-2">
      <li
        v-for="player in players"
        :key="player.id"
        class="flex items-center gap-2 rounded-box bg-base-300 px-4 py-2 text-2xl"
        :class="{ 'opacity-40': player.connId === null }"
      >
        <span v-if="player === leader" title="Leader">👑</span>
        <span>{{ player.name }}</span>
        <span v-if="player.connId === null" class="text-base">(disconnected)</span>
      </li>
      <li v-if="players.length === 0" class="text-center text-xl opacity-60">No players yet</li>
    </ul>
  </div>
</template>
