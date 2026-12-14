<script setup lang="ts">
import { computed } from "vue";
import type { Session } from "../session.ts";

const props = defineProps<{ session: Session }>();

const scores = computed(() =>
  (props.session.state.result?.scores ?? []).map((s) => ({
    ...s,
    name: props.session.room.players.find((p) => p.id === s.playerId)?.name ?? "Player",
  })),
);
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-10 p-10">
    <h1 class="text-8xl font-bold">{{ scores[0]?.name }} wins!</h1>
    <ol class="w-full max-w-xl space-y-3">
      <li
        v-for="score in scores"
        :key="score.playerId"
        class="flex justify-between rounded-box bg-base-100 px-6 py-3 text-4xl"
      >
        <span>{{ score.name }}</span>
        <span class="font-mono">{{ score.score }}</span>
      </li>
    </ol>
    <div class="flex gap-6">
      <button
        class="btn btn-primary btn-xl"
        :class="{ 'ring-4 ring-offset-2 ring-primary': session.state.focus === 0 }"
        @click="session.playAgain()"
      >
        Play again
      </button>
      <button
        class="btn btn-xl"
        :class="{ 'ring-4 ring-offset-2 ring-primary': session.state.focus === 1 }"
        @click="session.backToGames()"
      >
        Back to games
      </button>
    </div>
  </div>
</template>
