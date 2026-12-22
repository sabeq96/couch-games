<script setup lang="ts">
import { computed } from "vue";
import PadAction from "../components/PadAction.vue";
import type { Session } from "../session.ts";

const props = defineProps<{ session: Session }>();

const scores = computed(() =>
  (props.session.state.result?.scores ?? []).map((s) => ({
    ...s,
    name: props.session.state.resultNames[s.playerId] ?? "Player",
  })),
);
</script>

<template>
  <div class="flex h-screen flex-col items-center justify-center gap-10 p-10">
    <h1 class="toy-title text-8xl">{{ scores[0]?.name }} wins!</h1>
    <ol class="w-full max-w-xl" :class="scores.length > 4 ? 'space-y-2.5' : 'space-y-4'">
      <li
        v-for="score in scores"
        :key="score.playerId"
        class="toy-block flex justify-between px-6 font-extrabold"
        :class="scores.length > 4 ? 'py-2 text-3xl' : 'py-3 text-4xl'"
      >
        <span>{{ score.name }}</span>
        <span class="font-black text-primary tabular-nums">{{ score.score }}</span>
      </li>
    </ol>
    <div class="flex gap-12">
      <PadAction
        button="a"
        :disabled="!session.canStart(session.state.gameId ?? '')"
        @click="session.playAgain()"
        >Play again</PadAction
      >
      <PadAction button="b" @click="session.backToGames()">Back to games</PadAction>
    </div>
  </div>
</template>
