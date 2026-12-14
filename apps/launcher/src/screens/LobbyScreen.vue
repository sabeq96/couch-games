<script setup lang="ts">
import { computed } from "vue";
import { games } from "@couch/games";
import JoinInfo from "../components/JoinInfo.vue";
import type { Session } from "../session.ts";

const props = defineProps<{ session: Session; code: string }>();

const game = computed(() => games.find((g) => g.id === props.session.state.gameId));
const connected = computed(() => props.session.room.players.filter((p) => p.connId !== null));
const missing = computed(() => Math.max(0, (game.value?.minPlayers ?? 0) - connected.value.length));
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-8 p-10">
    <h1 class="text-7xl font-bold">{{ game?.name }}</h1>
    <JoinInfo :code="code" :players="session.room.players" :leader="session.room.leader" large />
    <p class="text-4xl">
      <template v-if="missing > 0"
        >Need {{ missing }} more {{ missing === 1 ? "player" : "players" }}</template
      >
      <template v-else>Leader: press A to start</template>
    </p>
    <div class="flex gap-6">
      <button class="btn btn-ghost btn-xl" @click="session.backToGames()">Back</button>
      <button
        class="btn btn-primary btn-xl"
        :disabled="!session.canStart()"
        @click="session.start()"
      >
        Start
      </button>
    </div>
  </div>
</template>
