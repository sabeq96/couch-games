<script setup lang="ts">
import { ref, watchEffect } from "vue";
import QRCode from "qrcode";
import { playerColor } from "@couch/games";
import type { RoomPlayer } from "../room.ts";

const props = defineProps<{
  code: string;
  players: Array<RoomPlayer>;
  leader: RoomPlayer | null;
  seats?: number; // players past this many sit out the highlighted game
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
  <div class="flex min-h-0 flex-1 flex-col items-center gap-4">
    <p class="text-center text-xl font-extrabold text-balance">
      Join the same <span class="whitespace-nowrap">Wi-Fi</span>, then scan with your phone's camera
    </p>
    <img
      v-if="qr"
      :src="qr"
      alt="Scan to join"
      class="aspect-square w-[min(20rem,35vh)] shrink-0 rounded-box bg-white p-2 shadow-(--toy-shadow)"
    />
    <p class="text-7xl font-black 2xl:text-8xl tracking-widest text-primary tabular-nums">
      {{ code || "----" }}
    </p>
    <!-- Players wrap into rows and the list scrolls last, so the screen never grows past its height. -->
    <ul
      class="mt-2 flex min-h-0 w-full flex-wrap content-start justify-center gap-3 overflow-y-auto pb-1.5"
    >
      <li
        v-for="(player, index) in players"
        :key="player.id"
        class="flex items-center gap-2 rounded-full border-4 bg-base-200 px-4 py-1.5 text-2xl font-extrabold shadow-(--toy-shadow)"
        :style="{ borderColor: playerColor(player.slot) }"
        :class="{ 'opacity-40': player.connId === null || (seats !== undefined && index >= seats) }"
      >
        <span
          class="h-4 w-4 shrink-0 rounded-full"
          :style="{ backgroundColor: playerColor(player.slot) }"
        ></span>
        <span v-if="player === leader" title="Leader">👑</span>
        <span>{{ player.name }}</span>
        <span v-if="player.connId === null" class="text-base">(disconnected)</span>
      </li>
      <li v-if="players.length === 0" class="w-full text-center text-xl opacity-60">
        No players yet
      </li>
    </ul>
  </div>
</template>
